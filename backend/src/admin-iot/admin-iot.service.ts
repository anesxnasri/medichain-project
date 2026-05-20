import { Injectable, NotFoundException, ConflictException, ForbiddenException, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDeviceDto, MoveDeviceDto, OpenSessionDto, CloseSessionDto } from './dto/admin-iot.dto';
import { SessionRegistryService } from '../iot/session-registry.service';
import { IotService } from '../iot/iot.service';
import { SessionDurableLogService, SessionEventType } from '../iot/session-durable-log.service';

@Injectable()
export class AdminIotService {
  private readonly logger = new Logger(AdminIotService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessionRegistry: SessionRegistryService,
    private readonly iotService: IotService,
    private readonly durableLog: SessionDurableLogService,
  ) { }

  async registerDevice(adminHospitalId: string, dto: RegisterDeviceDto) {
    const room = await this.prisma.room.findUnique({ where: { id: dto.roomId } });
    if (!room || room.hospitalId !== adminHospitalId) {
      throw new ForbiddenException('Room does not belong to your hospital');
    }

    const existing = await this.prisma.device.findUnique({ where: { deviceId: dto.deviceId } });
    if (existing) throw new ConflictException('Device already registered');

    const created = await this.prisma.device.create({
      data: {
        deviceId: dto.deviceId,
        deviceName: dto.deviceName,
        deviceType: dto.deviceType,
        roomId: dto.roomId,
        publicKey: dto.publicKey,
        isActive: false, // Must be activated explicitly
      },
    });

    await this.iotService.refreshDeviceRegistryForRooms([room.id], 'DEVICE_CREATED');
    return created;
  }

  async activateDevice(adminHospitalId: string, deviceId: string) {
    const device = await this.prisma.device.findUnique({
      where: { id: deviceId },
      include: { room: true },
    });
    if (!device || device.room.hospitalId !== adminHospitalId) {
      throw new ForbiddenException('Device not found or not in your hospital');
    }
    const updated = await this.prisma.device.update({
      where: { id: deviceId },
      data: { isActive: true },
    });

    await this.iotService.refreshDeviceRegistryForRooms([device.roomId], 'DEVICE_ACTIVATED');
    return updated;
  }

  async moveDevice(adminHospitalId: string, deviceId: string, dto: MoveDeviceDto) {
    const device = await this.prisma.device.findUnique({
      where: { id: deviceId },
      include: { room: true },
    });
    if (!device || device.room.hospitalId !== adminHospitalId) {
      throw new ForbiddenException('Device not found or not in your hospital');
    }

    const newRoom = await this.prisma.room.findUnique({ where: { id: dto.newRoomId } });
    if (!newRoom || newRoom.hospitalId !== adminHospitalId) {
      throw new ForbiddenException('Target room does not belong to your hospital');
    }

    // Check for active sessions in current and new room
    const activeSessions = await this.prisma.admissionSession.findMany({
      where: {
        roomId: { in: [device.roomId, dto.newRoomId] },
        isActive: true,
      },
    });
    if (activeSessions.length > 0) {
      throw new ConflictException('Cannot move device: active admission session exists in current or target room');
    }

    const updated = await this.prisma.device.update({
      where: { id: deviceId },
      data: { roomId: dto.newRoomId },
    });

    await this.iotService.refreshDeviceRegistryForRooms([device.roomId, dto.newRoomId], 'DEVICE_ROOM_CHANGED', device.roomId);
    return updated;
  }

  async deleteDevice(adminHospitalId: string, deviceId: string) {
    const device = await this.prisma.device.findUnique({
      where: { id: deviceId },
      include: { room: true },
    });

    if (!device || device.room.hospitalId !== adminHospitalId) {
      throw new ForbiddenException('Device not found or not in your hospital');
    }

    await this.prisma.device.delete({ where: { id: deviceId } });
    await this.iotService.refreshDeviceRegistryForRooms([device.roomId], 'DEVICE_DELETED');

    return { status: 'DELETED', deviceId, roomId: device.roomId };
  }

  async getDevices(adminHospitalId: string) {
    return this.prisma.device.findMany({
      where: { room: { hospitalId: adminHospitalId } },
      include: { room: true },
    });
  }

  async openSession(adminHospitalId: string, dto: OpenSessionDto) {
    const room = await this.prisma.room.findUnique({
      where: { id: dto.roomId },
      include: { devices: { orderBy: { createdAt: 'asc' } } },
    });
    if (!room || room.hospitalId !== adminHospitalId) {
      throw new ForbiddenException('Room does not belong to your hospital');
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

    const activeSession = await this.prisma.admissionSession.findFirst({
      where: { roomId: dto.roomId, isActive: true },
    });
    if (activeSession) throw new ConflictException('Room already has an active session');

    // Generating sessionId (can use nanoid / uuid)
    const sessionId = `sess-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    // Simple doctor session guard: reject if doctor already has an active session
    const lockAcquired = await this.sessionRegistry.acquireDoctorSession(dto.doctorId, sessionId);
    if (!lockAcquired) {
      throw new ConflictException('Doctor already has an active ICU session');
    }

    const selectedDeviceRecords = dto.deviceIds?.length
      ? await this.prisma.device.findMany({
        where: { id: { in: dto.deviceIds } },
      })
      : room.devices;

    if (dto.deviceIds?.length && selectedDeviceRecords.length !== dto.deviceIds.length) {
      throw new NotFoundException('One or more devices not found');
    }

    const session = await this.prisma.admissionSession.create({
      data: {
        sessionId,
        roomId: dto.roomId,
        patientProfileId: dto.patientProfileId,
        doctorId: dto.doctorId,
        endTime: dto.endTime ? new Date(dto.endTime) : null,
        isActive: true,
      },
    });

    const stringDeviceIds = selectedDeviceRecords.map(d => d.deviceId);

    await this.prisma.sessionDevice.createMany({
      data: selectedDeviceRecords.map(device => ({
        sessionId: session.id,
        deviceId: device.id,
      })),
    });

    await this.sessionRegistry.registerSession({
      sessionId: session.sessionId,
      roomId: session.roomId,
      patientProfileId: session.patientProfileId,
      doctorId: session.doctorId,
      deviceIds: stringDeviceIds,
      endTime: session.endTime || undefined,
    });

    this.iotService.broadcastSessionStart({
      sessionId: session.sessionId,
      roomId: session.roomId,
      devices: selectedDeviceRecords.map(d => ({ deviceId: d.deviceId, deviceType: d.deviceType })),
    });

    await this.durableLog.logEvent(SessionEventType.CREATED, {
      sessionId: session.sessionId,
      roomId: session.roomId,
      deviceIds: selectedDeviceRecords.map(d => d.id),
    });

    return session;
  }

  async closeSession(adminHospitalId: string, dto: CloseSessionDto) {
    const room = await this.prisma.room.findUnique({ where: { id: dto.roomId } });
    if (!room || room.hospitalId !== adminHospitalId) {
      throw new ForbiddenException('Room does not belong to your hospital');
    }

    const activeSession = await this.prisma.admissionSession.findFirst({
      where: { roomId: dto.roomId, isActive: true },
    });
    if (!activeSession) throw new NotFoundException('No active session in this room');

    await this.sessionRegistry.removeSession(dto.roomId);
    await this.sessionRegistry.releaseDoctorSession(activeSession.doctorId);
    this.iotService.broadcastSessionStop(activeSession.sessionId);

    // Log to Persistent Event Log
    await this.durableLog.logEvent(SessionEventType.TERMINATED, {
      roomId: dto.roomId,
    });

    return this.prisma.admissionSession.update({
      where: { id: activeSession.id },
      data: { isActive: false, endTime: new Date() },
    });
  }

  async getActiveSessions(adminHospitalId: string) {
    return this.prisma.admissionSession.findMany({
      where: {
        isActive: true,
        room: { hospitalId: adminHospitalId },
      },
      include: {
        room: true,
        doctor: { include: { user: true } },
      },
    });
  }
}
