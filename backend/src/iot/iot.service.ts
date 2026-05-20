import { Injectable, OnModuleInit, OnModuleDestroy, Logger, BadRequestException, ConflictException, HttpException, HttpStatus } from '@nestjs/common';
import * as mqtt from 'mqtt';
import * as crypto from 'crypto';
import { IotGateway } from './iot.gateway';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from './audit-log.service';
import { ReadingStorageService } from './reading-storage.service';
import { AnomalyDetectionService } from './anomaly-detection.service';
import { BaselineService } from './baseline.service';
import { PatternDetectionService } from './pattern-detection.service';
import { AlertService } from './alert.service';
import { Web3Service } from './web3.service';
import { IotPayloadDto, DeviceType } from './dto/iot-payload.dto';
import { SessionRegistryService } from './session-registry.service';
import { OpenSessionDto } from './dto/open-session.dto';
import { AlertAnomalyInput, AlertSessionInput } from './types/doctor-alert-payload';
import { provisionDefaultTelemetryDevices, STANDARD_DEVICE_TYPES } from './default-device-provisioning';

/** UUID v4 regex used for service-level identity validation. */
const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class IotService implements OnModuleInit, OnModuleDestroy {
  private mqttClient: mqtt.MqttClient;
  private logger: Logger = new Logger('IotService');
  private readonly onChainSessionSynced = new Set<string>();

  constructor(
    private readonly iotGateway: IotGateway,
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly storage: ReadingStorageService,
    private readonly anomalyEngine: AnomalyDetectionService,
    private readonly baselineService: BaselineService,
    private readonly patternService: PatternDetectionService,
    private readonly alertService: AlertService,
    private readonly web3Service: Web3Service,
    private readonly sessionRegistry: SessionRegistryService,
  ) { }

  async onModuleInit() {
    await this.backfillEmptyRoomsWithDefaults();
    await this.hydrateRegistry();
    this.connectToBroker();
  }

  async onModuleDestroy() {
    if (this.mqttClient) {
      this.mqttClient.end(true);
    }
  }

  /**
   * Hydrates the in-memory session registry with active sessions from the DB on startup.
   */
  private async hydrateRegistry() {
    this.logger.log('[Hydration] Loading active sessions into runtime context...');
    const activeSessions = await this.prisma.admissionSession.findMany({
      where: { isActive: true },
      include: { 
        devices: {
          include: { device: true }
        },
        room: {
          include: { devices: true }
        }
      },
    });

    this.logger.log(`[Hydration] Found ${activeSessions.length} active session(s) in DB`);
    let autoFixedCount = 0;
    for (const session of activeSessions) {
      const deviceIds = session.devices.map(sd => sd.device.deviceId);
      this.logger.log(
        `[Hydration] Session ${session.sessionId} | Room ${session.roomId} | ` +
        `SessionDevices in DB: ${session.devices.length} | deviceIds: [${deviceIds.join(', ')}]`
      );
      if (session.devices.length === 0) {
        if (session.room?.devices?.length > 0) {
          this.logger.warn(
            `[Hydration] ⚠️  Session ${session.sessionId} has ZERO SessionDevice rows — ` +
            `AUTO-FIXING: linking ${session.room.devices.length} room devices now.`
          );
          await this.prisma.sessionDevice.createMany({
            data: session.room.devices.map(d => ({
              sessionId: session.id,
              deviceId: d.id,
            })),
            skipDuplicates: true,
          });
          autoFixedCount++;
        } else {
          this.logger.warn(
            `[Hydration] ⚠️  Session ${session.sessionId} has ZERO SessionDevice rows AND ` +
            `room ${session.roomId} has ZERO devices — cannot auto-fix. Telemetry will be DISCARDED.`
          );
        }
      }
    }

    if (autoFixedCount > 0) {
      this.logger.log(`[Hydration] Auto-fixed ${autoFixedCount} session(s) with missing device links. Re-fetching...`);
    }

    // Re-fetch with updated device links
    const refreshedSessions = await this.prisma.admissionSession.findMany({
      where: { isActive: true },
      include: { 
        devices: { include: { device: true } },
      },
    });

    const contexts = refreshedSessions.map(session => ({
      sessionId: session.sessionId,
      roomId: session.roomId,
      patientProfileId: session.patientProfileId,
      doctorId: session.doctorId,
      deviceIds: session.devices.map(sd => sd.device.deviceId),
      endTime: session.endTime ?? undefined,
    }));

    this.sessionRegistry.hydrateFromContexts(contexts);
    void this.broadcastSessionContext();
  }

  private async backfillEmptyRoomsWithDefaults(): Promise<void> {
    const emptyRooms = await this.prisma.room.findMany({
      where: { devices: { none: {} } },
      orderBy: { createdAt: 'asc' },
    });

    if (emptyRooms.length === 0) {
      this.logger.log('[AUTO-SEED] No empty rooms found on startup.');
      return;
    }

    this.logger.warn(`[AUTO-SEED] Found ${emptyRooms.length} room(s) without devices. Seeding default telemetry devices now.`);
    for (const room of emptyRooms) {
      await provisionDefaultTelemetryDevices(this.prisma, room, this.logger);
    }
  }

  async openSession(payload: OpenSessionDto) {
    // Service-level guard: defense-in-depth against non-UUID identifiers
    if (!UUID_V4_REGEX.test(payload.roomId)) {
      this.logger.error(
        `[openSession] Rejected non-UUID roomId: "${payload.roomId}". ` +
        'Legacy room codes are not accepted — use the Room database UUID.',
      );
      throw new BadRequestException(
        `roomId "${payload.roomId}" is not a valid UUID v4. Legacy string identifiers are rejected.`,
      );
    }

    if (!UUID_V4_REGEX.test(payload.patientProfileId)) {
      this.logger.error(
        `[openSession] Rejected non-UUID patientProfileId: "${payload.patientProfileId}".`,
      );
      throw new BadRequestException(
        `patientProfileId "${payload.patientProfileId}" is not a valid UUID v4.`,
      );
    }

    const existing = await this.prisma.admissionSession.findFirst({
      where: {
        patientProfileId: payload.patientProfileId,
        isActive: true,
      },
    });

    if (existing) {
      throw new ConflictException(
        `An active session already exists for patientProfileId "${payload.patientProfileId}".`,
      );
    }

    const room = await this.prisma.room.findUnique({
      where: { id: payload.roomId },
      include: {
        devices: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!room) {
      throw new BadRequestException(`Room "${payload.roomId}" not found.`);
    }

    // ── Auto-provision missing default devices for rooms with partial sets ──
    // Rooms like "001" or "MVP-01" may have only 1 device instead of the
    // standard 3 (heart_rate, spo2, temperature). We fill in the gaps here.
    const existingTypes = new Set(room.devices.map(d => d.deviceType));
    const missingTypes = [...STANDARD_DEVICE_TYPES].filter(t => !existingTypes.has(t));
    if (missingTypes.length > 0 && room.devices.length > 0) {
      this.logger.warn(
        `[AUTO-SEED] Room ${room.id} has ${room.devices.length} device(s) but missing types: [${missingTypes.join(', ')}]. ` +
        `Auto-provisioning now.`
      );
      await provisionDefaultTelemetryDevices(this.prisma, room, this.logger);
      // Re-fetch room with complete device set
      const refreshedRoom = await this.prisma.room.findUnique({
        where: { id: payload.roomId },
        include: { devices: { orderBy: { createdAt: 'asc' } } },
      });
      if (refreshedRoom) {
        (room as any).devices = refreshedRoom.devices;
      }
    }

    if (room.devices.length === 0) {
      // Last-resort auto-seed — in case startup backfill missed this room
      this.logger.warn(`[AUTO-SEED] Room ${room.id} has ZERO devices — last-resort auto-provisioning now`);
      await provisionDefaultTelemetryDevices(this.prisma, room, this.logger);
      const refreshedRoom = await this.prisma.room.findUnique({
        where: { id: payload.roomId },
        include: { devices: { orderBy: { createdAt: 'asc' } } },
      });
      if (refreshedRoom) {
        (room as any).devices = refreshedRoom.devices;
      }
    }

    if (room.devices.length === 0) {
      this.logger.error(`[CRITICAL] Cannot open session: Room ${room.id} has ZERO registered devices`);
      throw new HttpException(
        {
          code: 'ROOM_HAS_NO_DEVICES',
          roomId: room.id,
          roomCode: room.roomCode,
          message: `Cannot open session: Room ${room.id} has ZERO registered devices`,
        },
        HttpStatus.CONFLICT,
      );
    }

    const created = await this.prisma.admissionSession.create({
      data: {
        sessionId: crypto.randomUUID(),
        roomId: payload.roomId,
        patientProfileId: payload.patientProfileId,
        doctorId: payload.doctorId,
        isActive: true,
        startTime: new Date(),
      },
      include: {
        doctor: {
          include: { user: true },
        },
      },
    });

    // 1. Auto-activate devices and resolve room devices to link to session
    await this.prisma.device.updateMany({
      where: { roomId: room.id },
      data: { isActive: true },
    });

    const roomDevices = room.devices;

    // ─── PHASE 3: Device Registration Audit ──────────────────────────────────
    this.logger.log(
      `[openSession] Room ${room.id} | Devices found in DB: ${roomDevices.length} | ` +
      `deviceIds: [${roomDevices.map(d => d.deviceId).join(', ')}]`
    );

    await this.prisma.sessionDevice.createMany({
      data: roomDevices.map((d) => ({
        sessionId: created.id,
        deviceId: d.id,
      })),
    });

    // 2. Register in Runtime Registry (Single Source of Truth)
    await this.sessionRegistry.registerSession({
      sessionId: created.sessionId,
      roomId: created.roomId,
      patientProfileId: created.patientProfileId,
      doctorId: created.doctorId,
      deviceIds: roomDevices.map((d) => d.deviceId),
      endTime: undefined,
    });

    // 3. Broadcast Start Event to simulation context
    this.broadcastSessionStart({
      sessionId: created.sessionId,
      roomId: created.roomId,
      devices: roomDevices.map((d) => ({
        deviceId: d.deviceId,
        deviceType: d.deviceType,
      })),
    });

    return {
      status: 'OPENED',
      session: created,
    };
  }

  async closeSession(roomId: string) {
    // Service-level guard: ensure callers pass the Room UUID, not a legacy room code
    if (!UUID_V4_REGEX.test(roomId)) {
      this.logger.error(
        `[closeSession] Rejected non-UUID roomId: "${roomId}". ` +
        'Legacy room codes are not accepted — use the Room database UUID.',
      );
      throw new BadRequestException(
        `roomId "${roomId}" is not a valid UUID v4. Legacy string identifiers are rejected.`,
      );
    }

    const activeSession = await this.prisma.admissionSession.findFirst({
      where: {
        roomId,
        isActive: true,
      },
      include: {
        doctor: {
          include: { user: true },
        },
      },
      orderBy: {
        startTime: 'desc',
      },
    });

    if (!activeSession) {
      return {
        status: 'NOT_FOUND',
        roomId,
      };
    }

    await this.sessionRegistry.removeSession(roomId);

    const closed = await this.prisma.admissionSession.update({
      where: { id: activeSession.id },
      data: {
        isActive: false,
        endTime: new Date(),
      },
      include: {
        doctor: {
          include: { user: true },
        },
      },
    });

    this.baselineService.clearSession(closed.sessionId);
    this.patternService.clearSession(closed.sessionId);

    // Context Event: Broadcast session closure to IoT components (Simulation/Fog)
    this.broadcastSessionContext();

    return {
      status: 'CLOSED',
      sessionId: closed.sessionId,
      roomId: closed.roomId,
      patientProfileId: closed.patientProfileId,
      doctor: closed.doctor,
      endTime: closed.endTime,
    };
  }

  public broadcastSessionStart(payload: { sessionId: string; roomId: string; devices: { deviceId: string; deviceType: string }[] }): void {
    // ─── PHASE 4: MQTT Connection Audit ──────────────────────────────────────
    if (!this.mqttClient?.connected) {
      this.logger.error(
        `[broadcastSessionStart] ❌ MQTT client is NOT connected. ` +
        `Session START for ${payload.sessionId} WILL NOT be sent to simulator. ` +
        `mqttClient exists: ${!!this.mqttClient} | connected: ${this.mqttClient?.connected}`
      );
      return;
    }
    // ─────────────────────────────────────────────────────────────────────────

    const deviceTypeMap: Record<string, string> = {
      'HEART_RATE_MONITOR': 'heart_rate',
      'PULSE_OXIMETER': 'spo2',
      'THERMOMETER': 'temperature',
      'BLOOD_PRESSURE_MONITOR': 'blood_pressure',
    };

    const normalizedDevices = payload.devices.map(d => ({
      deviceId: d.deviceId,
      deviceType: deviceTypeMap[d.deviceType] ?? d.deviceType.toLowerCase(),
    }));

    const normalizedPayload = {
      ...payload,
      devices: normalizedDevices,
      action: 'START'
    };

    this.logger.log(
      `[Events] Broadcasting Session START for ${payload.sessionId} | ` +
      `devices: ${JSON.stringify(normalizedDevices)}`
    );
    this.mqttClient.publish('medichain/session/context', JSON.stringify(normalizedPayload), { retain: true });
  }

  public broadcastSessionStop(sessionId: string): void {
    if (this.mqttClient?.connected) {
      this.logger.log(`[Events] Broadcasting Session STOP for ${sessionId}`);
      this.mqttClient.publish('medichain/session/context', JSON.stringify({ sessionId, action: 'STOP' }), { retain: true });
    }
  }

  public broadcastSimulationOverride(payload: { sessionId: string; deviceType: string; mode: string }): void {
    if (this.mqttClient?.connected) {
      this.logger.log(`[Events] Broadcasting Simulation Override for ${payload.sessionId} - ${payload.deviceType} → ${payload.mode}`);
      this.mqttClient.publish('medichain/session/context', JSON.stringify({ ...payload, action: 'SIMULATE' }), { retain: false });
    }
  }

  public broadcastSessionContext(): void {
    // Legacy broadcast - can be removed or used for hydration sync if simulator supports it.
  }

  private connectToBroker() {
    this.mqttClient = mqtt.connect('mqtt://localhost:1883');

    this.mqttClient.on('connect', () => {
      this.logger.log('Connected to MQTT broker at localhost:1883');
      // Subscribed to scalable telemetry topic
      this.mqttClient.subscribe('iot/telemetry/+', (err) => {
        if (!err) {
          this.logger.log('Subscribed to iot/telemetry/+');
        }
      });
    });

    this.mqttClient.on('message', async (topic, message) => {
      try {
        const raw = message.toString();
        const payload: IotPayloadDto = JSON.parse(raw);

        // 1. Topic Parsing (iot/telemetry/<deviceId>)
        const topicSegments = topic.split('/');
        const topicDeviceId = topicSegments[2];

        // ─── PHASE 1: ROUTE DATA ENTRY TRACE ─────────────────────────────────
        this.logger.log(
          `[MQTT RECEIVE] roomId=null sessionId=null deviceId=${topicDeviceId} | ` +
          `deviceType=${payload.deviceType} | value=${payload.value} | unit=${payload.unit} | ` +
          `timestamp=${payload.timestamp} | sig=${payload.signature?.slice(0, 16)}...`
        );
        // ─────────────────────────────────────────────────────────────────────

        // ─── PHASE 2: SESSION LOOKUP TRACE ───────────────────────────────────
        const registryDump = this.sessionRegistry.dumpDeviceMap();
        const session = this.sessionRegistry.getSessionForDevice(topicDeviceId);
        this.logger.log(
          `[SESSION LOOKUP] roomId=${session?.roomId ?? 'null'} sessionId=${session?.sessionId ?? 'null'} | ` +
          `deviceId=${topicDeviceId} deviceType=${payload.deviceType} | ` +
          `registryState=${JSON.stringify(registryDump)}`
        );

        if (!session) {
          this.logger.error(`[SESSION LOOKUP] ❌ DISCARD REASON: No device→session mapping exists for deviceId="${topicDeviceId}".`);
          return;
        }
        // ─────────────────────────────────────────────────────────────────────

        // 2. Signature & Identity Verification
        const { verified, device } = await this.verifyPayload(payload);
        if (!verified) {
          this.logger.error(
            `[ROUTE DATA] ❌ DISCARD REASON: Signature verification FAILED for deviceId="${topicDeviceId}". ` +
            `Telemetry will NOT be broadcast. Check that Device.publicKey in DB matches the simulator key file.`
          );
          return;
        }

        this.logger.log(
          `[DEVICE MATCH] roomId=${session.roomId} sessionId=${session.sessionId} deviceId=${topicDeviceId} deviceType=${payload.deviceType}`
        );

        // 3. STORE IN TELEMETRY_READINGS (FOR BLOCKCHAIN BATCHING)
        await this.prisma.telemetryReading.create({
          data: {
            deviceId: topicDeviceId,
            deviceType: payload.deviceType,
            value: payload.value,
            unit: payload.unit,
            timestamp: new Date(payload.timestamp),
            signature: payload.signature,
          }
        });

        this.logger.log(
          `[ROUTE DATA] ✅ Session matched: sessionId=${session.sessionId} | roomId=${session.roomId} | ` +
          `deviceId=${topicDeviceId} → routing to broadcastReading`
        );

        // 4. Backend classifies reading tier
        const tier = this.classifyReading(payload);

        // 5. Routing to Persistence & Alerts
        this.routeData(
          payload,
          {
            sessionId: session.sessionId,
            roomId: session.roomId,
            patientProfileId: session.patientProfileId,
          },
          tier,
        );

      } catch (e) {
        this.logger.error(`Failed to process IoT message: ${e.message}`);
        this.auditLog.logDiscardedPayload('PROCESSING_ERROR', undefined, undefined, { error: e.message, topic });
      }
    });

    this.mqttClient.on('error', (err) => {
      this.logger.error(`MQTT Error: ${err.message}`);
    });
  }

  /**
   * Verifies a payload's device registration and signature.
   * Single Source of Truth: Resolves Room identity from DB, ignoring client metadata.
   */
  private async verifyPayload(
    payload: IotPayloadDto,
  ): Promise<{ verified: boolean; roomUuid: string | null; device: any }> {
    const device = await this.prisma.device.findUnique({
      where: { deviceId: payload.deviceId },
      include: { room: true },
    });

    if (!device || !device.room) {
      this.logger.error(`[verifyPayload] Device "${payload.deviceId}" or its room registry not found.`);
      await this.auditLog.logDiscardedPayload('DEVICE_NOT_REGISTERED', payload.deviceId, undefined, payload);
      return { verified: false, roomUuid: null, device: null };
    }

    const roomUuid = device.room.id;

    // Reconstruct signed message for Ed25519 verification
    const { signature, ...rest } = payload;
    const sortedRest = Object.keys(rest).sort().reduce((acc, key) => { acc[key] = (rest as any)[key]; return acc; }, {} as Record<string, any>);
    const message = JSON.stringify(sortedRest);

    try {
      const isVerified = crypto.verify(
        undefined as any,
        Buffer.from(message),
        crypto.createPublicKey(device.publicKey),
        Buffer.from(payload.signature, 'hex'),
      );

      if (!isVerified) {
        this.logger.error(`[verifyPayload] Signature invalid for device "${payload.deviceId}"`);
        await this.auditLog.logDiscardedPayload('INVALID_SIGNATURE', payload.deviceId, roomUuid, payload);
        return { verified: false, roomUuid, device };
      }
      return { verified: true, roomUuid, device };
    } catch (err) {
      this.logger.error(`[verifyPayload] Verification error: ${err.message}`);
      return { verified: false, roomUuid, device };
    }
  }

  private classifyReading(payload: IotPayloadDto): 'ROUTINE' | 'IMPORTANT' | 'CRITICAL' {
    const { deviceType, value } = payload;

    // CRITICAL Thresholds
    if (
      (deviceType === DeviceType.HEART_RATE && (value < 40 || value > 150)) ||
      (deviceType === DeviceType.SPO2 && value < 88) ||
      (deviceType === DeviceType.BLOOD_PRESSURE && (value < 70 || value > 200)) ||
      (deviceType === DeviceType.RESPIRATORY_RATE && (value < 6 || value > 40))
    ) {
      return 'CRITICAL';
    }

    // IMPORTANT Thresholds
    if (
      (deviceType === DeviceType.HEART_RATE && (value < 60 || value > 100)) ||
      (deviceType === DeviceType.SPO2 && value < 95) ||
      (deviceType === DeviceType.BLOOD_PRESSURE && (value < 90 || value > 140)) ||
      (deviceType === DeviceType.TEMPERATURE && (value < 36.1 || value > 37.5)) ||
      (deviceType === DeviceType.RESPIRATORY_RATE && (value < 12 || value > 20))
    ) {
      return 'IMPORTANT';
    }

    return 'ROUTINE';
  }

  private routeData(
    payload: IotPayloadDto,
    session: AlertSessionInput,
    tier: 'ROUTINE' | 'IMPORTANT' | 'CRITICAL',
  ): void {
    this.logger.log(
      `[ROUTE DATA ENTRY] roomId=${session.roomId} sessionId=${session.sessionId} ` +
      `deviceId=${payload.deviceId} deviceType=${payload.deviceType} value=${payload.value} tier=${tier}`
    );

    // 1) Save reading in PostgreSQL
    this.storage.saveReading(payload, session.sessionId, tier);

    // 2) Always broadcast the reading to the room channel.
    this.logger.log(
      `[ROUTE DATA → GATEWAY] Dispatching broadcastReading for session=${session.sessionId} deviceType=${payload.deviceType}`
    );
    void this.iotGateway.broadcastReading({ ...payload, roomId: session.roomId, sessionId: session.sessionId, tier });

    // 3) Anomaly detection (isolated try/catch)
    try {
      const anomalyResult = this.anomalyEngine.analyze(payload, session);
      if (anomalyResult) {
        this.emitAlert(anomalyResult);
      }
    } catch (e) {
      this.logger.error(`[ANOMALY ERROR] Exception during anomaly detection execution: ${e.message}`);
    }
  }

  public async refreshDeviceRegistryForRooms(roomIds: string[], reason: string, oldRoomId?: string): Promise<void> {
    const before = this.sessionRegistry.dumpDeviceMap();

    const activeSessions = await this.prisma.admissionSession.findMany({
      where: { isActive: true },
      include: { devices: { include: { device: true } } },
    });

    this.sessionRegistry.hydrateFromContexts(activeSessions.map((session) => ({
      sessionId: session.sessionId,
      roomId: session.roomId,
      patientProfileId: session.patientProfileId,
      doctorId: session.doctorId,
      deviceIds: session.devices.map((sessionDevice) => sessionDevice.device.deviceId),
      endTime: session.endTime ?? undefined,
    })));

    const after = this.sessionRegistry.dumpDeviceMap();
    this.logger.log(`[REGISTRY REFRESH] deviceMappingsBefore=${JSON.stringify(before)} deviceMappingsAfter=${JSON.stringify(after)}`);

    const targetRoomIds = new Set(roomIds.filter(Boolean));
    if (oldRoomId) {
      targetRoomIds.add(oldRoomId);
    }

    for (const roomId of targetRoomIds) {
      const room = await this.prisma.room.findUnique({
        where: { id: roomId },
        include: { devices: { orderBy: { createdAt: 'asc' } } },
      });

      if (!room) {
        continue;
      }

      if (room.devices.length === 0) {
        await provisionDefaultTelemetryDevices(this.prisma, room, this.logger);
      }

      const refreshedDevices = await this.prisma.device.findMany({
        where: { roomId },
        orderBy: { createdAt: 'asc' },
      });

      await this.iotGateway.broadcastDevicesUpdated(roomId, refreshedDevices.map((device) => ({
        id: device.id,
        deviceId: device.deviceId,
        deviceName: device.deviceName,
        deviceType: device.deviceType,
        roomId: device.roomId,
        isActive: device.isActive,
        createdAt: device.createdAt,
        updatedAt: device.updatedAt,
      })), reason);
    }
  }

  private emitAlert(anomalyResult: any): void {
    try {
      this.logger.log(`[ALERT EMIT] Dispatching alert for ${anomalyResult.deviceType} severity ${anomalyResult.severity} in room ${anomalyResult.roomId}`);
      
      const payload = {
        alertId: crypto.randomUUID(),
        severity: anomalyResult.severity,
        deviceType: anomalyResult.deviceType,
        value: anomalyResult.value,
        message: anomalyResult.message,
        roomId: anomalyResult.roomId,
        sessionId: anomalyResult.sessionId,
        timestamp: anomalyResult.timestamp,
        patientProfileId: anomalyResult.patientProfileId
      };

      this.iotGateway.server.of('/doctors').emit('alert:incoming', payload);
      this.logger.log('[ALERT DELIVERY SUCCESS]');
    } catch (e) {
      this.logger.error(`[ALERT DELIVERY FAILED] ${e.message}`);
    }
  }
}
