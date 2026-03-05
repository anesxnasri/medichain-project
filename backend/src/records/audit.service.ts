import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ethers } from 'ethers';
import MedicalRecordsABI from '../blockchain/abis/MedicalRecords.json';
import DeployedAddresses from '../blockchain/deployed-addresses.json';

@Injectable()
export class AuditService implements OnModuleInit {
  private readonly logger = new Logger(AuditService.name);
  private provider: ethers.JsonRpcProvider;
  private contract: ethers.Contract;

  constructor(private prisma: PrismaService) {
    this.provider = new ethers.JsonRpcProvider(process.env.RPC_URL || 'http://localhost:8545');
    this.contract = new ethers.Contract(
      (DeployedAddresses as any).medicalRecords,
      MedicalRecordsABI.abi,
      this.provider
    );
  }

  onModuleInit() {
    this.startListening();
  }

  private async startListening() {
    this.logger.log('Starting Blockchain Audit Listener...');
    
    this.contract.on('RecordAccessed', async (recordId, viewer, reason, timestamp, event) => {
      this.logger.log(`Audit: Record ${recordId} accessed by ${viewer} for: ${reason}`);
      
      try {
        await this.prisma.recordAuditLog.create({
          data: {
            recordId: recordId.toString(),
            actorWallet: viewer.toLowerCase(),
            action: 'ACCESS',
            reason: reason,
            transactionHash: event.transactionHash,
            occurredAt: new Date(Number(timestamp) * 1000),
          }
        });
      } catch (err) {
        this.logger.error(`Failed to log audit event: ${err.message}`);
      }
    });

    this.contract.on('RecordUpdated', async (recordId, updatedBy, oldCid, newCid, _, timestamp, event) => {
      this.logger.log(`Audit: Record ${recordId} updated by ${updatedBy}`);
      
      try {
        await this.prisma.recordAuditLog.create({
          data: {
            recordId: recordId.toString(),
            actorWallet: updatedBy.toLowerCase(),
            action: 'UPDATE',
            reason: `CID changed from ${oldCid.slice(0,10)}... to ${newCid.slice(0,10)}...`,
            transactionHash: event.transactionHash,
            occurredAt: new Date(Number(timestamp) * 1000),
          }
        });
      } catch (err) {
        this.logger.error(`Failed to log audit update: ${err.message}`);
      }
    });
  }
}
