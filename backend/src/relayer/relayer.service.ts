import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ethers } from 'ethers';
import ForwarderABI from '../abis/MediChainForwarder.json';
import { PrismaService } from '../prisma/prisma.service';
import { RelayerTransaction, RelayerTransactionStatus } from '@prisma/client';
import * as crypto from 'crypto';
import * as os from 'os';
import { KeyManagementService } from './key.management.service';
import { MetricsService } from './metrics.service';

export interface ForwardRequest {
  from: string;
  to: string;
  value: bigint;
  gas: bigint;
  deadline: number;
  data: string;
  signature: string;
  nonce?: bigint;
}

@Injectable()
export class RelayerService implements OnModuleInit {
  private readonly logger = new Logger(RelayerService.name);
  private provider: ethers.JsonRpcProvider;
  private defaultWallet: ethers.Wallet;
  private hospitalWallets: Map<string, ethers.Wallet> = new Map();
  private forwarderContract: ethers.Contract;
  private instanceId: string;

  // Configuration for hospital-specific relayers
  private readonly HOSPITAL_RELAYER_MAPPING = {
    'dab5242f-9117-4471-95d7-974cb30a0ce0': '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d', // Hardhat #1
  };

  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
    private kms: KeyManagementService,
    private metrics: MetricsService,
  ) {
    this.instanceId = `${os.hostname()}-${crypto.randomBytes(4).toString('hex')}`;
  }

  async onModuleInit() {
    const rpcUrl =
      this.configService.get<string>('blockchain.rpcUrl') ||
      'http://localhost:8545';
    const forwarderAddress = this.configService.get<string>(
      'blockchain.forwarderAddress',
    );

    try {
      const relayerPrivateKey = await this.kms.getRelayerPrivateKey();

      if (!relayerPrivateKey || !forwarderAddress) {
        this.logger.error(
          'CRITICAL: Relayer configuration incomplete (check KMS/ForwarderAddress)',
        );
        return;
      }

      this.provider = new ethers.JsonRpcProvider(rpcUrl);
      this.defaultWallet = new ethers.Wallet(relayerPrivateKey, this.provider);

      // Initialize hospital-specific wallets
      for (const [hId, pK] of Object.entries(this.HOSPITAL_RELAYER_MAPPING)) {
        this.hospitalWallets.set(hId, new ethers.Wallet(pK, this.provider));
        this.logger.log(`[AUTH-RELAYER] Initialized relayer for Hospital ${hId}: ${this.hospitalWallets.get(hId)?.address}`);
      }

      this.forwarderContract = new ethers.Contract(
        forwarderAddress,
        ForwarderABI.abi,
        this.defaultWallet,
      );

      await this.syncNonce();
      this.logger.log(
        `[AUTH-RELAYER] Instance ID: ${this.instanceId} started with default address: ${this.defaultWallet.address}`,
      );

      // Background processing heartbeat
      setInterval(() => this.processQueue(), 10000); // Heartbeat processing
      setInterval(() => this.watchdog(), 60000); // Every minute
    } catch (err) {
      this.logger.error('Failed to initialize RelayerService securely', err);
    }
  }

  /**
   * Syncs the locally authoritative nonce from the blockchain.
   * Multi-instance safe via atomic database upsert.
   */
  async syncNonce() {
    try {
      const wallets = [this.defaultWallet, ...this.hospitalWallets.values()];
      for (const wallet of wallets) {
        const onChainNonce = await this.provider.getTransactionCount(
          wallet.address,
          'pending',
        );

        await this.prisma.relayerNonce.upsert({
          where: { address: wallet.address },
          update: { nextNonce: onChainNonce },
          create: { address: wallet.address, nextNonce: onChainNonce },
        });

        this.metrics.recordNonceChange(wallet.address, onChainNonce);
        this.logger.log(
          `[NONCE-SYNC] Authorized address=${wallet.address} nonce=${onChainNonce}`,
        );
      }
    } catch (error) {
      this.logger.error(`[NONCE-SYNC] Failed: ${error.message}`);
    }
  }

  async relayTransaction(request: ForwardRequest) {
    const isValid = await this.verifyForwardRequest(request);
    if (!isValid) throw new Error('Invalid forward request verification');

    // Lookup hospital for this sender
    const user = await this.prisma.user.findUnique({
      where: { walletAddress: request.from.toLowerCase() },
      select: { hospitalId: true },
    });

    const fingerprint = `meta-tx:${request.signature}`;
    // Persist the original signed request payload for exact execution later.
    // We serialize a small wrapper when this is a meta-tx so we don't lose
    // fields like `gas` and `deadline` which are critical for signature
    // verification on-chain.
    const isMeta = !!request.signature;
    let dataForDb = request.data;
    if (isMeta) {
      try {
        const metaWrapper = {
          __meta: true,
          payload: request.data,
          meta: {
            from: request.from,
            to: request.to,
            value: request.value?.toString?.() || String(request.value || 0),
            gas: request.gas?.toString?.() || null,
            deadline: request.deadline || null,
            nonce: request.nonce != null ? Number(request.nonce) : null,
          },
        };
        dataForDb = JSON.stringify(metaWrapper);
      } catch (err) {
        // Fallback to raw data if serialization fails for any reason
        dataForDb = request.data;
      }
    }

    const txEntry = await this.enqueueTransaction(
      request.from,
      request.to,
      dataForDb,
      request.value.toString(),
      fingerprint,
      user?.hospitalId,
      request.nonce != null ? Number(request.nonce) : undefined,
    );

    // Asynchronous trigger: process queue and return quickly to indicate the
    // transaction was accepted into the relayer queue (sync started).
    this.logger.log(`[RELAYER] Queued tx ${txEntry.id} fingerprint=${fingerprint} from=${request.from}`);
    this.processQueue().catch(() => { });
    return { success: true, txId: txEntry.id, status: RelayerTransactionStatus.QUEUED };
  }

  async sendDirectTransaction(to: string, data: string, fingerprint?: string) {
    const finalFingerprint = fingerprint || `direct:${to}:${this.hash(data)}`;
    const txEntry = await this.enqueueTransaction(
      this.defaultWallet.address,
      to,
      data,
      '0',
      finalFingerprint,
    );

    this.processQueue().catch(() => { });
    return txEntry;
  }

  /**
   * Enqueue a forward request and link it to an optional record DB id via a BlockchainSyncTask.
   * Returns quickly after persisting so callers can treat this as "sync started".
   */
  async enqueueForwardRequest(request: ForwardRequest, recordDbId?: string) {
    const isValid = await this.verifyForwardRequest(request);
    this.logger.log(`[META-TX VERIFY] record=${recordDbId} signatureValid=${isValid} from=${request.from}`);
    if (!isValid) throw new Error('Invalid forward request verification');

    const user = await this.prisma.user.findUnique({
      where: { walletAddress: request.from.toLowerCase() },
      select: { hospitalId: true },
    });

    const fingerprint = `meta-tx:${request.signature}`;
    let dataForDb = request.data;
    try {
      const metaWrapper = {
        __meta: true,
        payload: request.data,
        meta: {
          from: request.from,
          to: request.to,
          value: request.value?.toString?.() || String(request.value || 0),
          gas: request.gas?.toString?.() || null,
          deadline: request.deadline || null,
          nonce: request.nonce != null ? Number(request.nonce) : null,
        },
      };
      dataForDb = JSON.stringify(metaWrapper);
    } catch (err) {
      dataForDb = request.data;
    }

    const txEntry = await this.enqueueTransaction(
      request.from,
      request.to,
      dataForDb,
      request.value.toString(),
      fingerprint,
      user?.hospitalId,
      request.nonce != null ? Number(request.nonce) : undefined,
    );

    // Link to a BlockchainSyncTask so relayer confirmations can update the record state
    if (recordDbId) {
      try {
        await this.prisma.blockchainSyncTask.create({
          data: {
            taskType: 'RECORD_REGISTRATION',
            entityId: recordDbId,
            payload: { recordDbId },
            relayerTransactionId: txEntry.id,
            status: 'PENDING',
          },
        });
      } catch (e) {
        this.logger.error(`[RELAYER] Failed to create BlockchainSyncTask for tx=${txEntry.id} record=${recordDbId}: ${e.message}`);
      }
    }

    this.logger.log(`[SYNC QUEUED] record=${recordDbId} txId=${txEntry.id} fingerprint=${fingerprint}`);
    this.processQueue().catch(() => { });

    return { success: true, txId: txEntry.id, status: RelayerTransactionStatus.QUEUED };
  }

  private async enqueueTransaction(
    from: string,
    to: string,
    data: string,
    value: string,
    fingerprint: string,
    hospitalId?: string | null,
    signedNonce?: number,
  ) {
    const existing = await this.prisma.relayerTransaction.findUnique({
      where: { fingerprint },
    });
    if (existing) {
      if (signedNonce != null && existing.nonce == null) {
        return this.prisma.relayerTransaction.update({
          where: { id: existing.id },
          data: { nonce: signedNonce },
        });
      }
      return existing;
    }

    return this.prisma.relayerTransaction.create({
      data: {
        fingerprint,
        from,
        to,
        data,
        value,
        hospitalId,
        nonce: signedNonce,
        status: RelayerTransactionStatus.QUEUED,
      },
    });
  }

  /**
   * Atomic Queue Processor (Multi-Instance Safe)
   * Uses "Claiming" mechanism to ensure one instance handles a transaction.
   */
  private async processQueue() {
    try {
      while (true) {
        // Atomic "Claim" of a queued transaction using Skip Locked
        const claimedTx: RelayerTransaction[] = await this.prisma.$queryRaw`
          UPDATE relayer_transactions
          SET status = 'SENT', "instanceId" = ${this.instanceId}, "updatedAt" = NOW()
          WHERE id = (
            SELECT id
            FROM relayer_transactions
            WHERE status = 'QUEUED'
            ORDER BY "createdAt" ASC
            LIMIT 1
            FOR UPDATE SKIP LOCKED
          )
          RETURNING *
        `;

        if (!claimedTx || claimedTx.length === 0) break;
        this.logger.log(
          '[QUEUE RETRY] ' + JSON.stringify({
            txId: claimedTx[0].id,
            signedNonce: claimedTx[0].nonce ?? null,
            retryCount: 0,
            walletAddress: claimedTx[0].from,
            userId: null,
            txHash: claimedTx[0].txHash || null,
            relayerNonce: null,
          }),
        );
        await this.executeTransaction(claimedTx[0]);
      }
    } catch (error: any) {
      this.logger.error(
        `[QUEUE-PROCESS] Instance=${this.instanceId} Error: ${error.message}`,
      );
    }
  }

  private async executeTransaction(txEntry: RelayerTransaction) {
    this.logger.log(
      `[TX-EXEC] id=${txEntry.id} instance=${this.instanceId} fingerprint=${txEntry.fingerprint}`,
    );

    const wallet = this.getWalletForHospital(txEntry.hospitalId);

    try {
      // 1. Get and increment nonce atomically
      const nonce = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.relayerNonce.update({
          where: { address: wallet.address },
          data: { nextNonce: { increment: 1 } },
        });
        return updated.nextNonce - 1;
      });

      // 2. Prepare Transaction
      let txResponse: ethers.TransactionResponse;
      this.logger.log(
        '[TX SEND] ' + JSON.stringify({
          txId: txEntry.id,
          walletAddress: wallet.address,
          signedNonce: txEntry.nonce ?? null,
          relayerNonce: nonce,
          txHash: null,
          retryCount: 0,
        }),
      );
      if (txEntry.fingerprint.startsWith('meta-tx:')) {
        const signature = txEntry.fingerprint.split(':')[1];

        // Parse the persisted meta wrapper which contains the ORIGINAL signed request fields
        let payloadData = txEntry.data;
        let parsedMeta: any = null;
        try {
          if (payloadData && payloadData.trim().startsWith('{')) {
            const parsed = JSON.parse(payloadData);
            if (parsed && parsed.__meta) {
              parsedMeta = parsed;
              payloadData = parsed.payload;
            }
          }
        } catch (e) {
          this.logger.error(`[META-TX PARSE] Failed to parse meta wrapper: ${e.message}`);
          throw new Error('Invalid meta-tx wrapper in DB: cannot reconstruct signed request');
        }

        // CRITICAL: Use EXACTLY the signed values. DO NOT reconstruct or override.
        if (!parsedMeta || !parsedMeta.meta) {
          throw new Error('Meta-tx missing signed payload in DB: cannot execute');
        }

        const signedMeta = parsedMeta.meta;
        
        // Validate that all required signed fields are present
        if (
          signedMeta.from == null ||
          signedMeta.to == null ||
          signedMeta.value == null ||
          signedMeta.gas == null ||
          signedMeta.deadline == null ||
          signedMeta.nonce == null
        ) {
          this.logger.error('[META-TX VALIDATE] Missing signed fields: ' + JSON.stringify({
            from: signedMeta.from,
            to: signedMeta.to,
            value: signedMeta.value,
            gas: signedMeta.gas,
            deadline: signedMeta.deadline,
            nonce: signedMeta.nonce,
          }));
          throw new Error('Meta-tx missing required signed fields');
        }

        // Reconstruct EXACTLY the signed request (no overrides, no defaults)
        const request: ForwardRequest = {
          from: signedMeta.from,
          to: signedMeta.to,
          value: BigInt(signedMeta.value),
          gas: BigInt(signedMeta.gas),
          deadline: Number(signedMeta.deadline),
          data: payloadData,
          signature: signature,
          nonce: BigInt(signedMeta.nonce),
        };

        // VERIFICATION: Before execution, verify that the exact request matches the signed request
        const signatureValid = await this.verifyForwardRequest(request);
        
        // Log the EXACT payload being executed for audit trail
        this.logger.log('[META-TX PAYLOAD VERIFY] ' + JSON.stringify({
          txId: txEntry.id,
          from: request.from,
          to: request.to,
          value: String(request.value),
          gas: String(request.gas),
          nonce: String(request.nonce),
          deadline: request.deadline,
          signatureValid: !!signatureValid,
          recoveredSigner: signatureValid ? request.from : 'VERIFICATION_FAILED',
        }));

        if (!signatureValid) {
          this.logger.error('[META-TX VERIFY] signature verification failed at execution time: signed request does not match');
          throw new Error('Meta-tx signature verification failed: signed request does not match execution request');
        }

        this.logger.log(`[META-TX EXECUTE] txId=${txEntry.id} from=${request.from} nonce=${request.nonce}`);
        txResponse = await (this.forwarderContract.connect(wallet) as any).execute(request, { nonce });
      } else {
        txResponse = await wallet.sendTransaction({
          to: txEntry.to,
          data: txEntry.data,
          value: txEntry.value,
          nonce,
        });
      }

      await this.prisma.relayerTransaction.update({
        where: { id: txEntry.id },
        data: {
          status: RelayerTransactionStatus.PENDING,
          txHash: txResponse.hash,
          nonce,
        },
      });

      this.logger.log(
        '[NONCE TRACE] ' + JSON.stringify({
          txId: txEntry.id,
          userId: null,
          walletAddress: wallet.address,
          signedNonce: txEntry.nonce ?? null,
          relayerNonce: nonce,
          txHash: txResponse.hash,
          retryCount: 0,
        }),
      );

      this.metrics.recordTransactionSubmission(txEntry.id, true);

      // 3. Confirm in background
      txResponse
        .wait(1)
        .then((receipt) => {
          this.prisma.relayerTransaction
            .update({
              where: { id: txEntry.id },
              data: {
                status:
                  receipt && receipt.status === 1
                    ? RelayerTransactionStatus.CONFIRMED
                    : RelayerTransactionStatus.FAILED,
                error:
                  receipt && receipt.status === 1 ? null : 'On-chain revert',
              },
            })
            .then(async () => {
              try {
                // Log mined/reverted state
                if (receipt && receipt.status === 1) {
                  this.logger.log(`[TX MINED] txId=${txEntry.id} txHash=${txResponse.hash}`);
                } else {
                  this.logger.error(`[TX REVERTED] txId=${txEntry.id} txHash=${txResponse.hash}`);
                }

                // Find any linked blockchain sync tasks and update the corresponding records
                const tasks = await this.prisma.blockchainSyncTask.findMany({
                  where: { relayerTransactionId: txEntry.id },
                });

                for (const task of tasks) {
                  try {
                    if (task.entityId) {
                      if (receipt && receipt.status === 1) {
                        await this.prisma.recordMetadata.update({
                          where: { id: task.entityId },
                          data: {
                            status: 'ON_CHAIN',
                            recordHash: txResponse.hash,
                            transactionError: null,
                          },
                        });
                        this.logger.log(`[STATUS UPDATE] record=${task.entityId} status=ON_CHAIN txHash=${txResponse.hash}`);
                        this.logger.log(`✅ [TX MINED] record=${task.entityId} txHash=${txResponse.hash} block=${receipt.blockNumber}`);
                      } else {
                        await this.prisma.recordMetadata.update({
                          where: { id: task.entityId },
                          data: {
                            status: 'SYNC_FAILED',
                            transactionError: 'On-chain revert',
                          },
                        });
                        this.logger.log(`[STATUS UPDATE] record=${task.entityId} status=SYNC_FAILED txHash=${txResponse.hash}`);
                        this.logger.error(`❌ [TX REVERTED] record=${task.entityId} txHash=${txResponse.hash} (on-chain execution failed)`);
                      }
                    }
                  } catch (e) {
                    this.logger.error(`[RELAYER] Failed to update record state for task=${task.id} record=${task.entityId}: ${e.message}`);
                  }
                }
              } catch (e) {
                this.logger.error(`[RELAYER] Post-confirm handler failed for tx=${txEntry.id}: ${e.message}`);
              }
            })
            .catch((e) =>
              this.logger.error(
                `Failed to update confirmation for ${txEntry.id}`,
                e,
              ),
            );
        })
        .catch(async (err) => {
          this.logger.error(
            `❌ [TX FAILED] txId=${txEntry.id} error=${err.message}`,
          );
          await this.prisma.relayerTransaction
            .update({
              where: { id: txEntry.id },
              data: { status: RelayerTransactionStatus.FAILED, error: err.message },
            })
            .catch(() => { });

          // Mark linked records as SYNC_FAILED so they are visible in the UI and preserved for debugging
          try {
            const tasks = await this.prisma.blockchainSyncTask.findMany({ where: { relayerTransactionId: txEntry.id } });
            for (const task of tasks) {
              if (task.entityId) {
                await this.prisma.recordMetadata.update({
                  where: { id: task.entityId },
                  data: { status: 'SYNC_FAILED', transactionError: err.message },
                });
                this.logger.log(`[STATUS UPDATE] record=${task.entityId} status=SYNC_FAILED error="${err.message}"`);
                this.logger.error(`❌ [SYNC FAILED] record=${task.entityId} reason=${err.message}`);
              }
            }
          } catch (e) {
            this.logger.error(`[RELAYER] Failed to mark linked records as SYNC_FAILED for txId=${txEntry.id}: ${e.message}`);
          }
        });
    } catch (error: any) {
      this.logger.error(`[TX-FAIL] id=${txEntry.id} Error: ${error.message}`);
      this.metrics.recordTransactionSubmission(txEntry.id, false);

      await this.prisma.relayerTransaction.update({
        where: { id: txEntry.id },
        data: { status: RelayerTransactionStatus.FAILED, error: error.message },
      });

      if (error.message.includes('nonce') || error.code === 'NONCE_EXPIRED') {
        const onChainNonce = await this.provider.getTransactionCount(
          wallet.address,
          'pending',
        );
        this.logger.warn(
          '[NONCE TRACE] ' + JSON.stringify({
            txId: txEntry.id,
            userId: null,
            walletAddress: wallet.address,
            signedNonce: txEntry.nonce ?? null,
            relayerNonce: onChainNonce,
            txHash: txEntry.txHash || null,
            retryCount: 0,
          }),
        );
        await this.prisma.relayerNonce.update({
          where: { address: wallet.address },
          data: { nextNonce: onChainNonce },
        });
      }
    }
  }

  private async watchdog() {
    const staleTime = new Date(Date.now() - 5 * 60 * 1000);
    const stuckTxs = await this.prisma.relayerTransaction.findMany({
      where: {
        status: {
          in: [RelayerTransactionStatus.SENT, RelayerTransactionStatus.PENDING],
        },
        updatedAt: { lt: staleTime },
      },
    });

    for (const tx of stuckTxs) {
      this.logger.warn(
        `[WATCHDOG] Recovering stalled tx=${tx.id} status=${tx.status}`,
      );
      if (tx.txHash) {
        const receipt = await this.provider.getTransactionReceipt(tx.txHash);
        if (receipt) {
          await this.prisma.relayerTransaction.update({
            where: { id: tx.id },
            data: {
              status:
                receipt.status === 1
                  ? RelayerTransactionStatus.CONFIRMED
                  : RelayerTransactionStatus.FAILED,
              error:
                receipt.status === 1 ? null : 'Recovered by watchdog (Fail)',
            },
          });
          continue;
        }
      }

      this.logger.error(`[WATCHDOG] Dropping truly lost tx=${tx.id}`);
      await this.prisma.relayerTransaction.update({
        where: { id: tx.id },
        data: {
          status: RelayerTransactionStatus.DROPPED,
          error: 'Stuck timeout',
        },
      });
      await this.syncNonce();
    }
  }

  private async waitForHash(
    id: string,
    timeoutMs: number = 30000,
  ): Promise<any> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const tx = await this.prisma.relayerTransaction.findUnique({
        where: { id },
      });
      if (tx?.txHash)
        return { success: true, txHash: tx.txHash, status: tx.status };
      if (tx?.status === RelayerTransactionStatus.FAILED)
        throw new Error(`Execution failed: ${tx.error}`);
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return {
      success: true,
      id,
      status: RelayerTransactionStatus.SENT,
      message: 'Processing',
    };
  }

  private async verifyForwardRequest(
    request: ForwardRequest,
  ): Promise<boolean> {
    try {
      const network = await this.provider.getNetwork();
      const domain = {
        name: 'MediChainForwarder',
        version: '1',
        chainId: Number(network.chainId),
        verifyingContract: ethers.getAddress(
          this.forwarderContract.target.toString(),
        ),
      };

      const types = {
        ForwardRequest: [
          { name: 'from', type: 'address' },
          { name: 'to', type: 'address' },
          { name: 'value', type: 'uint256' },
          { name: 'gas', type: 'uint256' },
          { name: 'nonce', type: 'uint256' },
          { name: 'deadline', type: 'uint48' },
          { name: 'data', type: 'bytes' },
        ],
      };

      const signedNonce = request.nonce != null
        ? BigInt(request.nonce)
        : await this.forwarderContract.nonces(request.from);
      const message = {
        from: ethers.getAddress(request.from),
        to: ethers.getAddress(request.to),
        value: request.value,
        gas: request.gas,
        nonce: signedNonce,
        deadline: Number(request.deadline),
        data: request.data,
      };

      const recoveredSigner = ethers.verifyTypedData(
        domain,
        types,
        message,
        request.signature,
      );
      return recoveredSigner.toLowerCase() === request.from.toLowerCase();
    } catch (error) {
      this.logger.error(`[AUTH-VERIFY] Verification error: ${error.message}`);
      return false;
    }
  }

  private hash(data: string): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  private getWalletForHospital(hospitalId?: string | null): ethers.Wallet {
    if (hospitalId && this.hospitalWallets.has(hospitalId)) {
      return this.hospitalWallets.get(hospitalId)!;
    }
    return this.defaultWallet;
  }

  async getRelayerAddressForHospital(hospitalId?: string | null): Promise<string> {
    return this.getWalletForHospital(hospitalId).address;
  }

  async getRelayerBalance() {
    const balance = await this.provider.getBalance(this.defaultWallet.address);
    return ethers.formatEther(balance);
  }
}
