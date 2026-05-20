import { Injectable, Logger } from '@nestjs/common';
import { ethers } from 'ethers';

@Injectable()
export class Web3Service {
  private readonly logger = new Logger(Web3Service.name);
  private provider: ethers.JsonRpcProvider;
  private signer: ethers.Wallet;
  private contract: ethers.Contract;
  private static readonly ZERO_BYTES32 = `0x${'0'.repeat(64)}`;

  constructor() {
    this.provider = new ethers.JsonRpcProvider(process.env.HARDHAT_RPC_URL || 'http://127.0.0.1:8545');
    this.signer = new ethers.Wallet(process.env.RELAYER_PRIVATE_KEY || '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80', this.provider);
    
    const abi = [
      'function logAlertSent(uint256 anomalyId) external',
      'function acknowledgeAlert(uint256 anomalyId) external',
      'function logEscalation(uint256 anomalyId) external',
      'function recordReading(bytes32 sessionId, bytes32 readingHash, string calldata ipfsHash) external',
      'function openAdmissionSession(string calldata roomId, bytes32 patientProfileId) external returns (bytes32)',
      'function closeAdmissionSession(string calldata roomId) external',
      'function getActiveSession(string calldata roomId) external view returns (bytes32)'
    ];
    this.contract = new ethers.Contract(process.env.CONTRACT_ADDRESS || '0x0000000000000000000000000000000000000000', abi, this.signer);
  }

  private toUint256Id(value: string): bigint {
    return BigInt(ethers.keccak256(ethers.toUtf8Bytes(value)));
  }

  private toBytes32(value: string): string {
    if (ethers.isHexString(value, 32)) {
      return value;
    }

    // UUIDs and long identifiers are not bytes32 strings, hash them deterministically.
    return ethers.keccak256(ethers.toUtf8Bytes(value));
  }

  private async getActiveSessionOnChain(roomId: string): Promise<string> {
    const onChainSession = await this.contract.getActiveSession(roomId);
    if (typeof onChainSession === 'string') {
      return onChainSession;
    }
    return Web3Service.ZERO_BYTES32;
  }

  async recordAlertDispatched(alertId: string, sessionId: string) {
    try {
      const tx = await this.contract.logAlertSent(this.toUint256Id(alertId));
      await tx.wait();
      this.logger.log(`Blockchain: Alert ${alertId} logged on-chain`);
    } catch (e: any) {
      this.logger.error(`Failed to log alert dispatch for ${alertId}: ${e.message}`);
    }
  }

  async recordAcknowledgment(alertId: string, doctorId: string) {
    try {
      const tx = await this.contract.acknowledgeAlert(this.toUint256Id(alertId));
      await tx.wait();
      this.logger.log(`Blockchain: Alert ${alertId} acknowledged on-chain`);
    } catch (e: any) {
      this.logger.error(`Failed to log alert acknowledgment for ${alertId}: ${e.message}`);
    }
  }

  async recordEscalation(alertId: string, newDoctorId: string) {
    try {
      const tx = await this.contract.logEscalation(this.toUint256Id(alertId));
      await tx.wait();
      this.logger.log(`Blockchain: Alert ${alertId} escalation logged on-chain`);
    } catch (e: any) {
      this.logger.error(`Failed to log alert escalation for ${alertId}: ${e.message}`);
    }
  }

  async openSessionOnChain(
    sessionId: string,
    roomId: string,
    patientProfileId: string,
  ): Promise<void> {
    try {
      const activeSession = await this.getActiveSessionOnChain(roomId);
      if (activeSession !== Web3Service.ZERO_BYTES32) {
        this.logger.debug(
          `On-chain session already active for ${roomId}: ${activeSession}. Skip open for ${sessionId}`,
        );
        return;
      }

      const tx = await this.contract.openAdmissionSession(
        roomId,
        this.toBytes32(patientProfileId),
      );
      await tx.wait();
      this.logger.log(`Session opened on-chain: ${sessionId}`);
    } catch (e: any) {
      this.logger.error(
        `Failed to open session on-chain for ${sessionId} (${roomId}): ${e.message}`,
      );
    }
  }

  async closeSessionOnChain(roomId: string): Promise<void> {
    try {
      const activeSession = await this.getActiveSessionOnChain(roomId);
      if (activeSession === Web3Service.ZERO_BYTES32) {
        this.logger.debug(`No active on-chain session for ${roomId}. Skip close.`);
        return;
      }

      const tx = await this.contract.closeAdmissionSession(roomId);
      await tx.wait();
      this.logger.log(`Session closed on-chain: ${roomId}`);
    } catch (e: any) {
      this.logger.error(`Failed to close session on-chain for ${roomId}: ${e.message}`);
    }
  }

  async recordReadingHash(sessionId: string, ipfsCid: string, roomId?: string) {
    try {
      const readingHash = ethers.keccak256(
        ethers.toUtf8Bytes(`${sessionId}:${ipfsCid}`),
      );

      let targetSessionId = this.toBytes32(sessionId);
      if (roomId) {
        const activeSession = await this.getActiveSessionOnChain(roomId);
        if (activeSession === Web3Service.ZERO_BYTES32) {
          this.logger.warn(
            `No active on-chain session for room ${roomId}; skip recordReading for ${sessionId}`,
          );
          return;
        }
        targetSessionId = activeSession;
      }

      const tx = await this.contract.recordReading(
        targetSessionId,
        readingHash,
        ipfsCid,
      );
      await tx.wait();
      this.logger.log(`Blockchain: Hash recorded on-chain for ${sessionId}, IPFS CID: ${ipfsCid}`);
    } catch (e: any) {
      this.logger.error(`Failed to record reading hash for ${sessionId}: ${e.message}`);
    }
  }
}