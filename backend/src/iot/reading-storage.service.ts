import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { IotPayloadDto } from './dto/iot-payload.dto';
import { InjectQueue } from '@nestjs/bull';
import type { Queue } from 'bull';

@Injectable()
export class ReadingStorageService {
    private readonly logger = new Logger(ReadingStorageService.name);

    constructor(
        private readonly prisma: PrismaService,
        @InjectQueue('ipfs-upload') private readonly ipfsQueue: Queue
    ) { }

    async saveReading(payload: IotPayloadDto, sessionId: string, tier: string) {
        this.logger.debug(`Storing ${tier} reading for session ${sessionId}`);

        // Non-blocking fire-and-forget
        this.prisma.reading.create({
            data: {
                sessionId,
                deviceId: payload.deviceId,
                deviceType: payload.deviceType,
                value: payload.value,
                unit: payload.unit,
                tier,
                timestamp: new Date(payload.timestamp),
            },
        }).then(() => {
            this.logger.log(`Reading saved to PostgreSQL: ${payload.deviceId} (${tier})`);
        }).catch(err => {
            this.logger.error(`Failed to store reading to PostgreSQL: ${err.message}`);
        });

        // If tier is IMPORTANT or CRITICAL, queue IPFS upload
        if (tier === 'IMPORTANT' || tier === 'CRITICAL') {
            this.queueIpfsUpload(payload, sessionId, tier);
        }
    }

    private queueIpfsUpload(payload: IotPayloadDto, sessionId: string, tier: string) {
        this.ipfsQueue.add({
            type: 'reading',
            payload,
            sessionId,
            tier
        }).catch(err => {
            this.logger.error(`Failed to enqueue IPFS job: ${err.message}`);
        });
    }
}
