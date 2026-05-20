import { Process, Processor } from '@nestjs/bull';
import { Injectable, Logger } from '@nestjs/common';
import type { Job } from 'bull';
import { PinataService } from './pinata.service';
import { PrismaService } from '../prisma/prisma.service';
import { Web3Service } from '../iot/web3.service';

@Injectable()
@Processor('ipfs-upload')
export class IpfsProcessor {
  private readonly logger = new Logger(IpfsProcessor.name);

  constructor(
    private readonly pinataService: PinataService,
    private readonly prisma: PrismaService,
    private readonly web3Service: Web3Service,
  ) {}

  @Process()
  async handleUpload(job: Job) {
    this.logger.log(`Handling upload job ${job.id} of type ${job.data.type}`);
    const { type, sessionId } = job.data;

    try {
      if (type === 'reading') {
        const { payload, tier } = job.data;
        const cid = await this.pinataService.uploadReading(payload, sessionId, tier);
        this.logger.log(`Uploaded reading to IPFS: ${cid}`);

        const session = await this.prisma.admissionSession.findUnique({
          where: { sessionId },
          select: {
            sessionId: true,
            roomId: true,
            patientProfileId: true,
            isActive: true,
            doctor: {
              include: { user: true },
            },
          },
        });

        await this.prisma.reading.updateMany({
          where: {
            deviceId: payload.deviceId,
            timestamp: new Date(payload.timestamp),
          },
          data: { ipfsCid: cid },
        });

        if (tier === 'CRITICAL') {
          if (session?.isActive) {
            await this.web3Service.openSessionOnChain(
              session.sessionId,
              session.roomId,
              session.patientProfileId,
            );
            await this.web3Service.recordReadingHash(sessionId, cid, session.roomId);
          } else {
            this.logger.warn(
              `Skipped on-chain reading record: session ${sessionId} not found or inactive`,
            );
          }
        }
      } else if (type === 'anomaly') {
        const { anomaly } = job.data;
        const cid = await this.pinataService.uploadAnomaly(anomaly, sessionId);
        this.logger.log(`Uploaded anomaly to IPFS: ${cid}`);

        const session = await this.prisma.admissionSession.findUnique({
          where: { sessionId },
          select: {
            sessionId: true,
            roomId: true,
            patientProfileId: true,
            isActive: true,
            doctor: {
              include: { user: true },
            },
          },
        });

        await this.prisma.anomaly.updateMany({
          where: {
            deviceId: anomaly.deviceId,
            timestamp: new Date(anomaly.timestamp),
          },
          data: { ipfsCid: cid },
        });

        if (anomaly.severity === 'CRITICAL') {
          if (session?.isActive) {
            await this.web3Service.openSessionOnChain(
              session.sessionId,
              session.roomId,
              session.patientProfileId,
            );
            await this.web3Service.recordReadingHash(sessionId, cid, session.roomId);
          } else {
            this.logger.warn(
              `Skipped on-chain anomaly record: session ${sessionId} not found or inactive`,
            );
          }
        }
      }
    } catch (error) {
      this.logger.error(`Failed to handle upload job ${job.id}`, error);
      
      // If retries are exhausted (job.attemptsMade === job.opts.attempts - 1)
      if (job.attemptsMade >= (job.opts.attempts || 3) - 1) {
        this.logger.warn(`Job ${job.id} exhausted all attempts, saving to FailedUpload`);
        await this.prisma.failedUpload.create({
          data: {
            jobType: type,
            payload: job.data,
            errorMsg: error.message || 'Unknown error',
            attempts: job.attemptsMade + 1,
          },
        });
      }
      throw error; // Let Bull handle the retry
    }
  }
}
