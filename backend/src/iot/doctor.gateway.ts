import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Inject, Logger, forwardRef } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { PrismaService } from '../prisma/prisma.service';
import { AlertService } from './alert.service';
import { DoctorAlertPayload } from './types/doctor-alert-payload';

/**
 * MVP Doctor Alert Gateway.
 *
 * - Validate doctorId once at connection (from query string).
 * - Reject immediately if invalid.
 * - No custom heartbeat – socket.io handles transport health.
 * - No multi-layer handshake, no distributed socket coordination.
 */
@WebSocketGateway({
  namespace: '/doctors',
  pingInterval: 10000,
  pingTimeout: 5000,
  cors: {
    origin: [
      'http://localhost:5173',
      'http://localhost:5174',
      'http://localhost:5175',
      'http://127.0.0.1:5173',
      'http://127.0.0.1:5174',
      'http://127.0.0.1:5175',
    ],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
})
export class DoctorGateway
  implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;
  private readonly logger = new Logger(DoctorGateway.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => AlertService))
    private readonly alertService: AlertService,
  ) { }

  // ─────────────────────────────────────────────────────────────────────
  // Connection lifecycle
  // ─────────────────────────────────────────────────────────────────────

  async handleConnection(client: Socket): Promise<void> {
    const doctorId = this.extractDoctorId(client);

    // Reject immediately if no valid doctorId at handshake
    if (!doctorId) {
      this.logger.warn(`Rejected connection ${client.id}: missing doctorId`);
      client.disconnect(true);
      return;
    }

    await this.markDoctorOnline(doctorId, client.id);
  }

  async handleDisconnect(client: Socket): Promise<void> {
    await this.prisma.doctor
      .updateMany({
        where: { socketId: client.id },
        data: { socketId: null, isOnline: false },
      })
      .then((result) => {
        if (result.count > 0) {
          this.logger.log(`Doctor socket disconnected: ${client.id}`);
        }
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.error(`Failed to mark doctor offline for ${client.id}: ${msg}`);
      });
  }

  // ─────────────────────────────────────────────────────────────────────
  // Messages
  // ─────────────────────────────────────────────────────────────────────

  /**
   * Optional: doctor can re-identify after reconnect if query param was missing.
   * This is a fallback; prefer sending doctorId as query param at connect time.
   */
  @SubscribeMessage('doctor:identify')
  async handleDoctorIdentify(
    @MessageBody() body: { doctorId?: string },
    @ConnectedSocket() client: Socket,
  ): Promise<{ status: string; doctorId?: string; reason?: string }> {
    const doctorId = body?.doctorId?.trim();
    if (!doctorId) {
      return { status: 'error', reason: 'doctorId is required' };
    }
    await this.markDoctorOnline(doctorId, client.id);
    return { status: 'ok', doctorId };
  }

  @SubscribeMessage('alert:acknowledge')
  async handleAlertAcknowledge(
    @MessageBody() body: { alertId?: string; doctorId?: string },
  ): Promise<{ status: string; alertId?: string; reason?: string }> {
    const alertId = body?.alertId?.trim();
    const doctorId = body?.doctorId?.trim();

    if (!alertId || !doctorId) {
      return { status: 'error', reason: 'alertId and doctorId are required' };
    }

    await this.alertService.acknowledgeAlert(alertId, doctorId);
    return { status: 'ok', alertId };
  }

  // ─────────────────────────────────────────────────────────────────────
  // Send alert to doctor
  // ─────────────────────────────────────────────────────────────────────

  /**
   * Emits a raw structured alert payload to the doctor's active socket.
   * No enrichment – backend sends data, frontend renders.
   *
   * Returns true if delivered, false if doctor is offline.
   */
  async sendAlertToDoctor(
    doctorId: string,
    alertPayload: DoctorAlertPayload,
  ): Promise<boolean> {
    const doctor = await this.prisma.doctor.findUnique({
      where: { id: doctorId },
      select: { socketId: true, isOnline: true },
    });

    if (doctor?.socketId && doctor.isOnline) {
      this.server.to(doctor.socketId).emit('alert:incoming', alertPayload);
      this.logger.log(`Alert ${alertPayload.alertId} delivered to doctor ${doctorId}`);
      return true;
    }

    // Doctor offline → mark alert status and escalate
    await this.prisma.alertRecord
      .updateMany({
        where: { id: alertPayload.alertId },
        data: { status: 'DOCTOR_OFFLINE' },
      })
      .catch(() => { /* non-critical */ });

    this.logger.warn(`Doctor ${doctorId} offline; escalating alert ${alertPayload.alertId}`);

    await this.alertService.escalateAlert(alertPayload.alertId).catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Escalation failed for alert ${alertPayload.alertId}: ${msg}`);
    });

    return false;
  }

  // ─────────────────────────────────────────────────────────────────────
  // Helpers
  // ─────────────────────────────────────────────────────────────────────

  private async markDoctorOnline(doctorId: string, socketId: string): Promise<void> {
    await this.prisma.doctor.updateMany({
      where: { id: doctorId },
      data: { socketId, isOnline: true },
    });
    this.logger.log(`Doctor ${doctorId} online on socket ${socketId}`);
  }

  private extractDoctorId(client: Socket): string | null {
    const q = client.handshake.query.doctorId;
    if (Array.isArray(q)) return q[0]?.trim() || null;
    return typeof q === 'string' && q.trim() ? q.trim() : null;
  }
}
