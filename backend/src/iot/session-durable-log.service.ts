import { Injectable, Logger } from '@nestjs/common';
import { SessionContext } from './session-registry.service';

export enum SessionEventType {
    CREATED = 'SESSION_CREATED',
    TERMINATED = 'SESSION_TERMINATED',
}

/**
 * MVP stub: Session lifecycle events are logged locally only.
 *
 * Removed: Redis Streams (xadd / xrevrange).
 * Rationale: Event replay / durable log is not required for MVP.
 *            If needed in the future, replace the logger calls below
 *            with a real persistence mechanism (e.g. append to DB).
 */
@Injectable()
export class SessionDurableLogService {
    private readonly logger = new Logger(SessionDurableLogService.name);

    async logEvent(
        type: SessionEventType,
        context: Partial<SessionContext> & { roomId: string },
    ): Promise<void> {
        this.logger.log(`[SessionEvent] ${type} | Room: ${context.roomId} | Session: ${context.sessionId ?? 'n/a'}`);
    }

    async getLatestEvents(_count = 100): Promise<unknown[]> {
        // No-op in MVP – return empty list.
        return [];
    }
}
