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
}

@Injectable()
export class RelayerService implements OnModuleInit {
  private readonly logger = new Logger(RelayerService.name);
  private provider: ethers.JsonRpcProvider;
  private wallet: ethers.Wallet;
  private forwarderContract: ethers.Contract;
  private instanceId: string;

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
      this.wallet = new ethers.Wallet(relayerPrivateKey, this.provider);
      this.forwarderContract = new ethers.Contract(
        forwarderAddress,
        ForwarderABI.abi,
        this.wallet,
      );

      await this.syncNonce();
      this.logger.log(
        `[AUTH-RELAYER] Instance ID: ${this.instanceId} started with address: ${this.wallet.address}`,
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
      const onChainNonce = await this.provider.getTransactionCount(
        this.wallet.address,
        'pending',
      );

      await this.prisma.relayerNonce.upsert({
        where: { address: this.wallet.address },
        update: { nextNonce: onChainNonce },
        create: { address: this.wallet.address, nextNonce: onChainNonce },
      });

      this.metrics.recordNonceChange(this.wallet.address, onChainNonce);
      this.logger.log(
        `[NONCE-SYNC] Authorized address=${this.wallet.address} nonce=${onChainNonce}`,
      );
    } catch (error) {
      this.logger.error(`[NONCE-SYNC] Failed: ${error.message}`);
    }
  }

  async relayTransaction(request: ForwardRequest) {
    const isValid = await this.verifyForwardRequest(request);
    if (!isValid) throw new Error('Invalid forward request verification');

    const fingerprint = `meta-tx:${request.signature}`;
    const txEntry = await this.enqueueTransaction(
      request.from,
      request.to,
      request.data,
      request.value.toString(),
      fingerprint,
    );

    // Asynchronous trigger
    this.processQueue().catch(() => { });
    return this.waitForHash(txEntry.id);
  }

  async sendDirectTransaction(to: string, data: string, fingerprint?: string) {
    const finalFingerprint = fingerprint || `direct:${to}:${this.hash(data)}`;
    const txEntry = await this.enqueueTransaction(
      this.wallet.address,
      to,
      data,
      '0',
      finalFingerprint,
    );

    this.processQueue().catch(() => { });
    return txEntry;
  }

  private async enqueueTransaction(
    from: string,
    to: string,
    data: string,
    value: string,
    fingerprint: string,
  ) {
    const existing = await this.prisma.relayerTransaction.findUnique({
      where: { fingerprint },
    });
    if (existing) return existing;

    return this.prisma.relayerTransaction.create({
      data: {
        fingerprint,
        from,
        to,
        data,
        value,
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

    try {
      // 1. Get and increment nonce atomically
      const nonce = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.relayerNonce.update({
          where: { address: this.wallet.address },
          data: { nextNonce: { increment: 1 } },
        });
        return updated.nextNonce - 1;
      });

      // 2. Prepare Transaction
      let txResponse: ethers.TransactionResponse;
      if (txEntry.fingerprint.startsWith('meta-tx:')) {
        const signature = txEntry.fingerprint.split(':')[1];
        const request: ForwardRequest = {
          from: txEntry.from,
          to: txEntry.to,
          value: BigInt(txEntry.value),
          gas: BigInt(1000000),
          deadline: Math.floor(Date.now() / 1000) + 3600,
          data: txEntry.data,
          signature: signature,
        };
        txResponse = await this.forwarderContract.execute(request, { nonce });
      } else {
        txResponse = await this.wallet.sendTransaction({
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
            .catch((e) =>
              this.logger.error(
                `Failed to update confirmation for ${txEntry.id}`,
                e,
              ),
            );
        })
        .catch((err) => {
          this.logger.error(
            `Receipt failure for ${txEntry.id}: ${err.message}`,
          );
          this.prisma.relayerTransaction
            .update({
              where: { id: txEntry.id },
              data: { status: RelayerTransactionStatus.FAILED, error: err.message },
            })
            .catch(() => { });
        });
    } catch (error: any) {
      this.logger.error(`[TX-FAIL] id=${txEntry.id} Error: ${error.message}`);
      this.metrics.recordTransactionSubmission(txEntry.id, false);

      await this.prisma.relayerTransaction.update({
        where: { id: txEntry.id },
        data: { status: RelayerTransactionStatus.FAILED, error: error.message },
      });

      if (error.message.includes('nonce') || error.code === 'NONCE_EXPIRED') {
        await this.syncNonce();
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

      const onChainNonce = await this.forwarderContract.nonces(request.from);
      const message = {
        from: ethers.getAddress(request.from),
        to: ethers.getAddress(request.to),
        value: request.value,
        gas: request.gas,
        nonce: onChainNonce,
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

  async getRelayerBalance() {
    const balance = await this.provider.getBalance(this.wallet.address);
    return ethers.formatEther(balance);
  }
}
