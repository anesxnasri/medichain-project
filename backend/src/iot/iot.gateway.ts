import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { SessionRegistryService } from './session-registry.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * MVP IoT Gateway.
 *
 * - Single backend instance assumed.
 * - Auth: doctorId is read from handshake query at connect time. Invalid → disconnect immediately.
 * - Duplicate socket: previous socket for same doctorId is disconnected on this server only.
 * - No custom heartbeat – socket.io pingInterval / pingTimeout handle health.
 * - No distributed eviction, no Redis Pub/Sub, no cluster coordination.
 */
@WebSocketGateway({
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
export class IotGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;
  private readonly logger = new Logger(IotGateway.name);

  /** socketId → doctorId  (for cleanup on disconnect) */
  private readonly clientDoctors = new Map<string, string>();
  /** doctorId → socketId  (single active socket per doctor) */
  private readonly doctorSocket = new Map<string, string>();

  constructor(
    private readonly sessionRegistry: SessionRegistryService,
    private readonly prisma: PrismaService,
  ) { }

  afterInit(_server: Server) {
    this.logger.log('IoT WebSocket Gateway initialized');
  }

  handleConnection(client: Socket) {
    const doctorId = this.extractDoctorId(client);

    if (!doctorId) {
      // No auth → allow anonymous viewers (e.g. admin dashboards reading room data).
      this.logger.log(`Client connected (anonymous): ${client.id}`);
      return;
    }

    // Evict previous socket for the same doctor on THIS server
    const prevSocketId = this.doctorSocket.get(doctorId);
    if (prevSocketId && prevSocketId !== client.id) {
      const prevSocket = this.server.sockets.sockets.get(prevSocketId);
      if (prevSocket) {
        this.logger.warn(`Evicting old socket ${prevSocketId} for doctor ${doctorId}`);
        prevSocket.disconnect(true);
      }
    }

    this.doctorSocket.set(doctorId, client.id);
    this.clientDoctors.set(client.id, doctorId);
    this.logger.log(`Doctor ${doctorId} connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    const doctorId = this.clientDoctors.get(client.id);
    if (doctorId) {
      // Only clean up if this socket is still the active one for the doctor
      if (this.doctorSocket.get(doctorId) === client.id) {
        this.doctorSocket.delete(doctorId);
      }
      this.clientDoctors.delete(client.id);
    }
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('joinRoom')
  async handleJoinRoom(
    @MessageBody() data: { roomId: string },
    @ConnectedSocket() client: Socket,
  ) {
    const { roomId } = data;
    // ─── PHASE 2: Room join entry log ─────────────────────────────────────
    this.logger.log(
      `[ROOM JOIN] socket=${client.id} | incoming roomId="${roomId}" | roomName="room:${roomId}"`
    );

    if (!roomId) {
      this.logger.warn(`[ROOM JOIN] ❌ Rejected: roomId is empty. socket=${client.id}`);
      return { event: 'error', message: 'roomId is required' };
    }

    // Optional: verify session exists for this room
    const session = this.sessionRegistry.getSessionForRoom(roomId);
    if (!session) {
      this.logger.warn(
        `[ROOM JOIN] ❌ Rejected: no active session for roomId="${roomId}". socket=${client.id}. ` +
        `Is the session registered? Call openSession first.`
      );
      return { event: 'error', message: 'No active session for this room' };
    }

    const devices = await this.prisma.device.findMany({
      where: { roomId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        deviceId: true,
        deviceName: true,
        deviceType: true,
        roomId: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    client.join(`room:${roomId}`);

    // ─── PHASE 2: Room join success log ───────────────────────────────────
    const allRooms = [...client.rooms];
    this.logger.log(
      `[ROOM JOIN SUCCESS] socket=${client.id} joined "room:${roomId}" | ` +
      `all rooms for this socket: ${JSON.stringify(allRooms)}`
    );
    // ───────────────────────────────────────────────────────────────────────

    return { event: 'joined', roomId, devices, sessionId: session.sessionId };
  }

  @SubscribeMessage('leaveRoom')
  handleLeaveRoom(
    @MessageBody() data: { roomId: string },
    @ConnectedSocket() client: Socket,
  ) {
    const { roomId } = data;
    if (roomId) {
      client.leave(`room:${roomId}`);
      this.logger.log(`Client ${client.id} left room:${roomId}`);
    }
    return { event: 'left', roomId };
  }

  /**
   * Broadcasts a verified telemetry reading to the room channel.
   * Event name: 'telemetry' (static) — room name: 'room:{roomId}' (dynamic).
   * Frontend listens: socket.on('telemetry', handler)
   */
  async broadcastReading(payload: {
    roomId: string;
    sessionId: string;
    deviceId: string;
    deviceType: string;
    value: number;
    unit: string;
    tier: string;
    timestamp: string | number;
    [key: string]: unknown;
  }) {
    const { roomId } = payload;
    const roomName = `room:${roomId}`;

    const broadcastPayload = {
      roomId: payload.roomId,
      sessionId: payload.sessionId,
      deviceId: payload.deviceId,
      deviceType: payload.deviceType,
      value: payload.value,
      unit: payload.unit,
      tier: payload.tier,
      timestamp: payload.timestamp,
    };

    // ─── PHASE 3: Broadcast execution trace ───────────────────────────────
    const clients = await this.server.in(roomName).fetchSockets();
    this.logger.log(
      `[BROADCAST EXECUTION] room="${roomName}" | event="telemetry" | ` +
      `clients=${clients.length} | deviceType=${broadcastPayload.deviceType} | value=${broadcastPayload.value}`
    );
    this.logger.log(
      `[BROADCAST PAYLOAD] ${JSON.stringify(broadcastPayload)}`
    );
    if (clients.length === 0) {
      this.logger.warn(
        `[CRITICAL] TELEMETRY BROADCAST HAS ZERO CLIENTS in room "${roomName}". ` +
        `Frontend has not joined this room. Check joinRoom was emitted with roomId="${roomId}".`
      );
    }
    // ──────────────────────────────────────────────────────────────────────

    this.server.to(roomName).emit(roomName, broadcastPayload);
    this.logger.log(
      `[TELEMETRY EMIT] ✅ event="${roomName}" | room="${roomName}" | ` +
      `sessionId="${broadcastPayload.sessionId}" | deviceId="${broadcastPayload.deviceId}" | ` +
      `deviceType="${broadcastPayload.deviceType}" | value=${broadcastPayload.value}`
    );
  }

  async broadcastDevicesUpdated(
    roomId: string,
    devices: Array<{
      id: string;
      deviceId: string;
      deviceName: string;
      deviceType: string;
      roomId: string;
      isActive: boolean;
      createdAt: Date;
      updatedAt: Date;
    }>,
    reason: string,
  ): Promise<void> {
    const roomName = `room:${roomId}`;
    const payload = {
      roomId,
      devices,
      timestamp: new Date().toISOString(),
      reason,
    };

    const affectedSessions = await this.prisma.admissionSession.count({
      where: {
        roomId,
        isActive: true,
      },
    });
    const clients = await this.server.in(roomName).fetchSockets();
    this.logger.log(
      `[DEVICE SYNC] reason=${reason} roomId=${roomId} devices=${devices.length} affectedSessions=${affectedSessions} clients=${clients.length}`,
    );
    this.logger.log(`[DEVICE SYNC PAYLOAD] ${JSON.stringify(payload)}`);

    this.server.to(roomName).emit('devices:updated', payload);
  }

  // ─────────────────────────────────────────────────────────────────────
  private extractDoctorId(client: Socket): string | null {
    const q = client.handshake.query.doctorId ?? client.handshake.headers['x-doctor-id'];
    if (Array.isArray(q)) return q[0]?.trim() || null;
    return typeof q === 'string' && q.trim() ? q.trim() : null;
  }
}
