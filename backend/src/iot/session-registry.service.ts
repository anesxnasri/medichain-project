import { Injectable, OnModuleDestroy, Logger } from '@nestjs/common';
import Redis from 'ioredis';

export interface SessionContext {
    sessionId: string;
    roomId: string;
    patientProfileId: string;
    doctorId: string;
    deviceIds: string[];
    endTime?: Date;
}

/**
 * MVP Session Registry.
 *
 * Design:
 *  - Primary source of truth: in-memory Map (fast, zero overhead).
 *  - Redis is used ONLY for the simple active-session key so that the
 *    session survives a backend restart (hydration on startup).
 *  - No Pub/Sub, no Streams, no distributed locks, no cluster coordination.
 *  - Single backend instance assumed.
 */
@Injectable()
export class SessionRegistryService implements OnModuleDestroy {
    private readonly logger = new Logger(SessionRegistryService.name);

    // ── In-memory maps (primary runtime source of truth) ──────────────────
    /** roomId → SessionContext */
    private readonly roomSessions = new Map<string, SessionContext>();
    /** deviceId → roomId */
    private readonly deviceRoom = new Map<string, string>();

    // ── Redis (optional persistence so restart can reload) ─────────────────
    private redis: Redis | null = null;
    private readonly SESSION_KEY_PREFIX = 'mvp:session:';

    constructor() {
        try {
            this.redis = new Redis({
                host: process.env.REDIS_HOST || 'localhost',
                port: parseInt(process.env.REDIS_PORT || '6379', 10),
                lazyConnect: true,
            });
            this.redis.connect().catch(() => {
                this.logger.warn('Redis unavailable – running in-memory only.');
                this.redis = null;
            });
        } catch {
            this.logger.warn('Redis init failed – running in-memory only.');
        }
    }

    async onModuleDestroy() {
        if (this.redis) {
            await this.redis.quit().catch(() => { /* ignore */ });
        }
    }

    // ─────────────────────────────────────────────────────────────────────
    // Session CRUD
    // ─────────────────────────────────────────────────────────────────────

    async registerSession(context: SessionContext): Promise<void> {
        this.roomSessions.set(context.roomId, context);
        this.logger.log(
          `[Registry] Registering session ${context.sessionId} | Room ${context.roomId} | ` +
          `deviceIds: [${context.deviceIds.join(', ')}]`
        );
        context.deviceIds.forEach(id => {
            this.deviceRoom.set(id, context.roomId);
        });

        // Persist to Redis so we can hydrate on restart
        if (this.redis) {
            try {
                await this.redis.set(
                    `${this.SESSION_KEY_PREFIX}${context.roomId}`,
                    JSON.stringify(context),
                    'EX',
                    86400, // 24 h TTL as safety net
                );
            } catch (err) {
                this.logger.warn(`Redis write failed for session ${context.sessionId}: ${(err as Error).message}`);
            }
        }

        // ─── PHASE 3: Registry state AFTER activation ─────────────────────────
        const dump = this.dumpDeviceMap();
        this.logger.log(
          `[Registry] ✅ Session ${context.sessionId} registered for Room ${context.roomId}. ` +
          `Total device mappings: ${Object.keys(dump).length}. ` +
          `Registry snapshot: ${JSON.stringify(dump)}`
        );
        // ─────────────────────────────────────────────────────────────────
    }

    async removeSession(roomId: string): Promise<void> {
        const context = this.roomSessions.get(roomId);
        if (context) {
            context.deviceIds.forEach(id => this.deviceRoom.delete(id));
            this.roomSessions.delete(roomId);
        }

        if (this.redis) {
            try {
                await this.redis.del(`${this.SESSION_KEY_PREFIX}${roomId}`);
            } catch (err) {
                this.logger.warn(`Redis del failed for room ${roomId}: ${(err as Error).message}`);
            }
        }

        this.logger.log(`[Registry] Session removed for Room ${roomId}`);
    }

    // ─────────────────────────────────────────────────────────────────────
    // Lookup
    // ─────────────────────────────────────────────────────────────────────

    getSessionForDevice(deviceId: string): SessionContext | null {
        const roomId = this.deviceRoom.get(deviceId);
        return roomId ? (this.roomSessions.get(roomId) ?? null) : null;
    }

    getSessionForRoom(roomId: string): SessionContext | null {
        return this.roomSessions.get(roomId) ?? null;
    }

    getAllActiveSessions(): SessionContext[] {
        return Array.from(this.roomSessions.values());
    }

    /**
     * Returns a snapshot of the deviceId → sessionId mapping.
     * Used exclusively for diagnostic logging.
     */
    dumpDeviceMap(): Record<string, { sessionId: string; roomId: string }> {
        const out: Record<string, { sessionId: string; roomId: string }> = {};
        for (const [deviceId, roomId] of this.deviceRoom.entries()) {
            const ctx = this.roomSessions.get(roomId);
            out[deviceId] = { sessionId: ctx?.sessionId ?? 'UNKNOWN', roomId };
        }
        return out;
    }

    // ─────────────────────────────────────────────────────────────────────
    // Simple doctor-session guard (replaces distributed lock)
    //
    //   key: doctor:{doctorId}:activeSession
    //   value: sessionId
    //
    //   - If key exists → reject new session (doctor already has one).
    //   - Store in Redis + in-memory set for fast reads.
    // ─────────────────────────────────────────────────────────────────────

    private readonly doctorActiveSessions = new Map<string, string>(); // doctorId → sessionId

    /**
     * Returns true if the slot was acquired (doctor has no active session).
     * Returns false if another session is already active for this doctor.
     */
    async acquireDoctorSession(doctorId: string, sessionId: string): Promise<boolean> {
        if (this.doctorActiveSessions.has(doctorId)) {
            this.logger.warn(`[Registry] Doctor ${doctorId} already has an active session – rejected.`);
            return false;
        }
        this.doctorActiveSessions.set(doctorId, sessionId);

        if (this.redis) {
            try {
                const key = `doctor:${doctorId}:activeSession`;
                // NX ensures only one writer wins even if two requests arrive simultaneously
                await this.redis.set(key, sessionId, 'EX', 86400, 'NX');
            } catch { /* non-critical */ }
        }

        return true;
    }

    async releaseDoctorSession(doctorId: string): Promise<void> {
        this.doctorActiveSessions.delete(doctorId);

        if (this.redis) {
            try {
                await this.redis.del(`doctor:${doctorId}:activeSession`);
            } catch { /* non-critical */ }
        }
    }

    // ─────────────────────────────────────────────────────────────────────
    // Hydration helper (called by IotService on startup)
    // ─────────────────────────────────────────────────────────────────────

    /** Re-populate in-memory maps from a list of contexts (e.g. loaded from DB). */
    hydrateFromContexts(contexts: SessionContext[]): void {
        this.roomSessions.clear();
        this.deviceRoom.clear();
        this.doctorActiveSessions.clear();
        
        for (const ctx of contexts) {
            this.roomSessions.set(ctx.roomId, ctx);
            this.logger.log(
              `[Registry] Hydrating session ${ctx.sessionId} (Room: ${ctx.roomId}) | ` +
              `devices: [${ctx.deviceIds.join(', ')}]`
            );
            ctx.deviceIds.forEach(id => this.deviceRoom.set(id, ctx.roomId));
            if (ctx.doctorId) {
                this.doctorActiveSessions.set(ctx.doctorId, ctx.sessionId);
            }
        }

        const dump = this.dumpDeviceMap();
        this.logger.log(
          `[Registry] Hydration complete. ${contexts.length} session(s) loaded. ` +
          `Total device mappings: ${Object.keys(dump).length}. ` +
          `Registry snapshot: ${JSON.stringify(dump)}`
        );
    }
}
