import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditLogService {
    private readonly logger = new Logger(AuditLogService.name);

    constructor(private readonly prisma: PrismaService) { }

    async logDiscardedPayload(
        reason: string,
        deviceId?: string,
        roomId?: string,
        raw?: any,
    ) {
        this.logger.warn(`Payload discarded [${reason}]: ${deviceId} in ${roomId}`);

        // Non-blocking fire-and-forget
        this.prisma.auditLog.create({
            data: {
                reason,
                deviceId: deviceId || null,
                roomId: roomId || null,
                raw: raw ? JSON.stringify(raw) : null,
            },
        }).catch(err => {
            this.logger.error(`Failed to write to AuditLog: ${err.message}`);
        });
    }
}
