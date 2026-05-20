import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';

@Injectable()
export class MockIpfsService {
    private readonly logger = new Logger(MockIpfsService.name);

    constructor() {
        this.logger.log('Using Mock IPFS Service');
    }

    async onModuleInit() {
        this.logger.log('Mock IPFS Service authenticated (simulated)');
    }

    async uploadReading(payload: any, sessionId: string, tier: string): Promise<string> {
        this.logger.log(`[MOCK] Uploading reading for session ${sessionId} (${tier})`);
        return `mock-cid-${crypto.randomBytes(8).toString('hex')}`;
    }

    async uploadAnomaly(anomaly: any, sessionId: string): Promise<string> {
        this.logger.log(`[MOCK] Uploading anomaly for session ${sessionId}`);
        return `mock-cid-${crypto.randomBytes(8).toString('hex')}`;
    }

    async uploadSecureRecord(data: any): Promise<{ ipfsCid: string; encryptionHash: string }> {
        this.logger.log('[MOCK] Uploading secure record');
        return {
            ipfsCid: `mock-cid-${crypto.randomBytes(8).toString('hex')}`,
            encryptionHash: `mock-hash-${crypto.randomBytes(8).toString('hex')}`,
        };
    }
}
