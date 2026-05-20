import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { Web3Service } from './web3.service';
import * as crypto from 'crypto';

@Injectable()
export class BlockchainBatchService {
  private readonly logger = new Logger(BlockchainBatchService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly web3Service: Web3Service,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async handleBatchLogging() {
    this.logger.log('Starting blockchain batch logging process...');

    // 1. Get all unique devices that have unbatched readings
    const readings = await this.prisma.telemetryReading.findMany({
      take: 100, // Process in chunks
      orderBy: { timestamp: 'asc' },
    });

    if (readings.length === 0) {
      this.logger.debug('No unbatched readings found.');
      return;
    }

    // Group by deviceId
    const groups = readings.reduce((acc, r) => {
      if (!acc[r.deviceId]) acc[r.deviceId] = [];
      acc[r.deviceId].push(r);
      return acc;
    }, {} as Record<string, typeof readings>);

    for (const [deviceId, deviceReadings] of Object.entries(groups)) {
      try {
        const startTime = deviceReadings[0].timestamp;
        const endTime = deviceReadings[deviceReadings.length - 1].timestamp;
        
        // Create summary
        const summary = deviceReadings.map(r => `${r.deviceType}:${r.value}`).join('|');
        const batchHash = crypto.createHash('sha256').update(summary).digest('hex');

        this.logger.log(`Creating batch for device ${deviceId} with ${deviceReadings.length} readings`);

        // 2. Store in BlockchainBatch table
        const batch = await this.prisma.blockchainBatch.create({
          data: {
            deviceId,
            batchSummary: summary,
            timestampStart: startTime,
            timestampEnd: endTime,
            deviceSignature: deviceReadings[0].signature, // Simplification: use first signature
            status: 'PROCESSING',
          },
        });

        // 3. Log to Blockchain (Simulated or real via web3Service)
        // For MVP, we use the recordReadingHash but adapted or just a log
        // Let's use a generic recordReading method if available or just log it
        try {
          // recordReadingHash(sessionId, ipfsCid, roomId)
          // We'll reuse recordReadingHash as a generic anchor
          await this.web3Service.recordReadingHash(batch.id, batchHash);
          
          await this.prisma.blockchainBatch.update({
            where: { id: batch.id },
            data: { status: 'SYNCED' },
          });
          
          // 4. Delete processed readings (Clean up to avoid double batching in MVP)
          await this.prisma.telemetryReading.deleteMany({
            where: {
              id: { in: deviceReadings.map(r => r.id) }
            }
          });

          this.logger.log(`Batch ${batch.id} synced and readings cleared.`);
        } catch (web3Err) {
          this.logger.error(`Web3 sync failed for batch ${batch.id}: ${web3Err.message}`);
          await this.prisma.blockchainBatch.update({
            where: { id: batch.id },
            data: { status: 'FAILED' },
          });
        }
      } catch (err) {
        this.logger.error(`Failed to process batch for device ${deviceId}: ${err.message}`);
      }
    }
  }
}
