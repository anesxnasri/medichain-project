import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { AlertRecord } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from './audit-log.service';
import { DoctorGateway } from './doctor.gateway';
import {
  AlertAnomalyInput,
  AlertSessionInput,
  AlertSeverity,
  DoctorAlertPayload,
} from './types/doctor-alert-payload';

/**
 * MVP Alert Service.
 *
 * Principle: "Backend = emit data, Frontend = display data."
 *
 * - Sends a raw, structured alert object to the on-call doctor.
 * - No grouping logic, no enrichment pipelines, no complex transformations.
 * - In-memory escalation timers (simple setTimeout).
 * - payloadCache keeps the payload in memory to support escalation re-dispatch.
 */
@Injectable()
export class AlertService {
  private readonly logger = new Logger(AlertService.name);

  /** alertId → escalation timer handle */
  private readonly escalationTimers = new Map<string, NodeJS.Timeout>();
  /** alertId → payload (for escalation re-dispatch without a DB round-trip) */
  private readonly payloadCache = new Map<string, DoctorAlertPayload>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    @Inject(forwardRef(() => DoctorGateway))
    private readonly doctorGateway: DoctorGateway,
  ) { }

  // ─────────────────────────────────────────────────────────────────────
  // Public API
  // ─────────────────────────────────────────────────────────────────────

  async getAlertsByDoctor(doctorId: string): Promise<AlertRecord[]> {
    const alerts = await this.prisma.alertRecord.findMany({
      where: { doctorId },
      orderBy: { sentAt: 'desc' },
      take: 50,
    });

    const weights: Record<string, number> = { SENT: 0, ESCALATED: 1, ACKNOWLEDGED: 2 };
    return alerts.sort((a, b) => {
      const wa = weights[a.status] ?? 99;
      const wb = weights[b.status] ?? 99;
      return wa !== wb ? wa - wb : b.sentAt.getTime() - a.sentAt.getTime();
    });
  }

  /**
   * Dispatches an alert for an anomaly.
   *
   * Flow:
   *   1. Resolve the on-call doctor for the room.
   *   2. Create AlertRecord in DB.
   *   3. Build a raw payload object.
   *   4. Emit to doctor via WebSocket.
   *   5. Start escalation timer if delivered.
   */
  async dispatchAlert(
    anomaly: AlertAnomalyInput,
    session: AlertSessionInput,
  ): Promise<void> {
    const now = new Date();

    const schedule = await this.prisma.onCallSchedule.findFirst({
      where: {
        roomId: session.roomId,
        isActive: true,
        startTime: { lte: now },
        endTime: { gte: now },
      },
      orderBy: { startTime: 'desc' },
    });

    if (!schedule) {
      this.logger.warn(`No on-call doctor for room ${session.roomId} – alert logged as UNASSIGNED`);

      await this.prisma.alertRecord.create({
        data: {
          anomalyId: anomaly.id,
          sessionId: session.sessionId,
          roomId: session.roomId,
          status: 'UNASSIGNED',
          patientName: session.patientProfileId,
          patientProfileId: session.patientProfileId,
          anomalyType: anomaly.anomalyType ?? anomaly.deviceType ?? 'Unknown',
          severity: this.normalizeSeverity(anomaly.severity),
          value: anomaly.value ?? 0,
          unit: anomaly.unit ?? 'unknown',
          roomCode: session.roomId ?? 'UNKNOWN',
        },
      });

      await this.auditLog.logDiscardedPayload(
        'NO_ONCALL_DOCTOR',
        anomaly.deviceId,
        session.roomId,
        { anomalyId: anomaly.id, sessionId: session.sessionId },
      );
      return;
    }

    const alertRecord = await this.prisma.alertRecord.create({
      data: {
        anomalyId: anomaly.id,
        sessionId: session.sessionId,
        roomId: session.roomId,
        doctorId: schedule.doctorId,
        status: 'SENT',
        patientName: session.patientProfileId,
        patientProfileId: session.patientProfileId,
        anomalyType: anomaly.anomalyType ?? anomaly.deviceType ?? 'Unknown',
        severity: this.normalizeSeverity(anomaly.severity),
        value: anomaly.value ?? 0,
        unit: anomaly.unit ?? 'unknown',
        roomCode: session.roomId ?? 'UNKNOWN',
      },
    });

    // Raw structured payload – frontend renders, no backend enrichment
    const payload: DoctorAlertPayload = {
      alertId: alertRecord.id,
      anomalyId: anomaly.id,
      roomId: session.roomId,
      sessionId: session.sessionId,
      patientProfileId: session.patientProfileId,
      severity: this.normalizeSeverity(anomaly.severity),
      value: anomaly.value ?? 0,
      unit: anomaly.unit ?? 'unknown',
      timestamp: anomaly.timestamp
        ? new Date(anomaly.timestamp).toISOString()
        : now.toISOString(),
      deviceType: anomaly.deviceType ?? anomaly.anomalyType ?? 'unknown_device',
      message: anomaly.message
        ?? `${anomaly.deviceType ?? 'Device'} reading out of range in room ${session.roomId}`,
      department: schedule.department,
      roomCode: session.roomCode ?? session.roomId,
    };

    this.payloadCache.set(alertRecord.id, payload);
    this.logger.log(`Alert ${alertRecord.id} created for doctor ${schedule.doctorId}`);

    const delivered = await this.doctorGateway.sendAlertToDoctor(schedule.doctorId, payload);
    if (delivered) {
      this.startEscalationTimer(alertRecord.id);
    }
  }

  async acknowledgeAlert(alertId: string, doctorId: string): Promise<void> {
    const alert = await this.prisma.alertRecord.findUnique({ where: { id: alertId } });
    if (!alert) {
      this.logger.warn(`Acknowledge ignored: alert ${alertId} not found`);
      return;
    }
    if (alert.doctorId && alert.doctorId !== doctorId) {
      this.logger.warn(`Acknowledge rejected: doctor ${doctorId} is not owner of alert ${alertId}`);
      return;
    }

    await this.prisma.alertRecord.update({
      where: { id: alertId },
      data: { acknowledgedAt: new Date(), status: 'ACKNOWLEDGED' },
    });

    this.clearEscalationTimer(alertId);
    this.payloadCache.delete(alertId);
    this.logger.log(`Alert ${alertId} acknowledged by doctor ${doctorId}`);
  }

  async escalateAlert(alertId: string): Promise<void> {
    this.clearEscalationTimer(alertId);

    const original = await this.prisma.alertRecord.findUnique({
      where: { id: alertId },
      include: { doctor: true },
    });

    if (!original || original.status === 'ACKNOWLEDGED') return;

    // Resolve department for the next doctor lookup
    const department =
      this.payloadCache.get(alertId)?.department
      ?? original.doctor?.department
      ?? null;

    if (!department) {
      await this.markEscalationFailed(original, 'NO_AVAILABLE_DOCTOR_FOR_ESCALATION');
      return;
    }

    const nextDoctor = await this.prisma.doctor.findFirst({
      where: {
        isOnline: true,
        socketId: { not: null },
        department,
        ...(original.doctorId ? { id: { not: original.doctorId } } : {}),
      },
      orderBy: { updatedAt: 'desc' },
    });

    if (!nextDoctor) {
      this.logger.warn(`No available doctor for escalation of alert ${alertId}`);
      await this.markEscalationFailed(original, 'NO_AVAILABLE_DOCTOR_FOR_ESCALATION');
      return;
    }

    const escalatedRecord = await this.prisma.alertRecord.create({
      data: {
        anomalyId: original.anomalyId,
        sessionId: original.sessionId,
        roomId: original.roomId,
        doctorId: nextDoctor.id,
        status: 'ESCALATED',
        patientName: original.patientName,
        patientProfileId: original.patientProfileId,
        anomalyType: original.anomalyType,
        severity: original.severity,
        value: original.value,
        unit: original.unit,
        roomCode: original.roomCode,
      },
    });

    await this.prisma.alertRecord.update({
      where: { id: original.id },
      data: {
        escalatedAt: new Date(),
        escalatedTo: nextDoctor.id,
        status: original.status === 'DOCTOR_OFFLINE' ? 'DOCTOR_OFFLINE' : 'ESCALATED',
      },
    });

    const originalPayload = this.payloadCache.get(alertId);
    const escalatedPayload: DoctorAlertPayload = originalPayload
      ? { ...originalPayload, alertId: escalatedRecord.id, message: `[Escalated] ${originalPayload.message}`, department }
      : {
        alertId: escalatedRecord.id,
        anomalyId: original.anomalyId ?? 'unknown',
        roomId: original.roomId ?? 'unknown',
        sessionId: original.sessionId,
        patientProfileId: original.patientProfileId ?? 'unknown',
        deviceType: 'unknown_device',
        value: original.value ?? 0,
        unit: original.unit ?? 'unknown',
        severity: (original.severity as AlertSeverity) ?? 'CRITICAL',
        timestamp: new Date().toISOString(),
        message: `[Escalated] Critical alert for room ${original.roomId ?? 'unknown'}`,
        department,
        roomCode: original.roomCode ?? original.roomId ?? 'unknown',
      };

    this.payloadCache.set(escalatedRecord.id, escalatedPayload);

    const delivered = await this.doctorGateway.sendAlertToDoctor(nextDoctor.id, escalatedPayload);
    if (delivered) {
      this.startEscalationTimer(escalatedRecord.id);
    }

    this.logger.log(`Alert ${alertId} escalated → ${escalatedRecord.id} (doctor ${nextDoctor.id})`);
  }

  // ─────────────────────────────────────────────────────────────────────
  // Private helpers
  // ─────────────────────────────────────────────────────────────────────

  private startEscalationTimer(alertId: string): void {
    this.clearEscalationTimer(alertId);

    const timeout = process.env.ESCALATION_TIMEOUT
      ? parseInt(process.env.ESCALATION_TIMEOUT, 10)
      : process.env.NODE_ENV === 'test' ? 2000 : 60_000;

    const timer = setTimeout(() => {
      void this.escalateAlert(alertId).catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.error(`Escalation timer failed for ${alertId}: ${msg}`);
      });
    }, timeout);

    this.escalationTimers.set(alertId, timer);
  }

  private clearEscalationTimer(alertId: string): void {
    const timer = this.escalationTimers.get(alertId);
    if (timer) {
      clearTimeout(timer);
      this.escalationTimers.delete(alertId);
    }
  }

  private normalizeSeverity(severity?: string): AlertSeverity {
    const s = (severity ?? 'CRITICAL').toUpperCase();
    return s === 'WARNING' || s === 'CRITICAL' || s === 'CODE' ? s as AlertSeverity : 'CRITICAL';
  }

  private async markEscalationFailed(alert: AlertRecord, reason: string): Promise<void> {
    await this.prisma.alertRecord.update({
      where: { id: alert.id },
      data: { status: 'ESCALATION_FAILED' },
    });

    await this.auditLog.logDiscardedPayload(reason, undefined, alert.roomId ?? undefined, {
      alertId: alert.id,
      anomalyId: alert.anomalyId ?? 'unknown',
      sessionId: alert.sessionId,
    });
  }
}
