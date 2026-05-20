import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { SessionRegistryService } from './session-registry.service';
import { IotService } from './iot.service';

/**
 * MVP Session Reconciliation.
 *
 * Runs every 5 minutes to keep the in-memory registry in sync with the DB.
 *
 * - Restores sessions that are active in DB but missing from in-memory map
 *   (happens after a backend restart if Redis was also unavailable).
 * - Auto-closes DB sessions whose endTime has passed.
 *
 * No Redis keys / cluster coordination involved. Pure DB ↔ in-memory sync.
 */
@Injectable()
export class SessionReconciliationService {
    private readonly logger = new Logger(SessionReconciliationService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly registry: SessionRegistryService,
        private readonly iotService: IotService,
    ) { }

    @Cron(CronExpression.EVERY_5_MINUTES)
    async reconcile(): Promise<void> {
        this.logger.log('[Reconciliation] Starting sync loop...');

        try {
            // 1. Fetch all active sessions from DB
            const dbActiveSessions = await this.prisma.admissionSession.findMany({
                where: { isActive: true },
                include: {
                    devices: {
                        include: { device: true },
                    },
                },
            });

            // 2. Compare with in-memory registry
            const registryIds = new Set(
                this.registry.getAllActiveSessions().map(s => s.sessionId),
            );

            let restoredCount = 0;
            for (const session of dbActiveSessions) {
                if (!registryIds.has(session.sessionId)) {
                    this.logger.warn(`[Reconciliation] Restoring missing session ${session.sessionId}`);
                    this.registry.hydrateFromContexts([{
                        sessionId: session.sessionId,
                        roomId: session.roomId,
                        patientProfileId: session.patientProfileId,
                        doctorId: session.doctorId,
                        deviceIds: session.devices.map(d => d.device.deviceId),
                        endTime: session.endTime ?? undefined,
                    }]);
                    restoredCount++;
                }
            }

            // 3. Auto-close expired sessions
            const expiredInDb = await this.prisma.admissionSession.findMany({
                where: { isActive: true, endTime: { lt: new Date() } },
            });

            for (const session of expiredInDb) {
                this.logger.warn(`[Reconciliation] Auto-closing expired session ${session.sessionId}`);
                await this.prisma.admissionSession.update({
                    where: { id: session.id },
                    data: { isActive: false },
                });
                await this.registry.removeSession(session.roomId);
            }

            if (restoredCount > 0 || expiredInDb.length > 0) {
                this.logger.log(
                    `[Reconciliation] Done. Restored: ${restoredCount}, Expired: ${expiredInDb.length}`,
                );
                void this.iotService.broadcastSessionContext();
            } else {
                this.logger.log('[Reconciliation] In-memory registry is in sync with DB.');
            }
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            this.logger.error(`[Reconciliation] Failed: ${msg}`);
        }
    }
}
