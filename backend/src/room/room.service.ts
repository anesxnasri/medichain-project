import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { provisionDefaultTelemetryDevices } from '../iot/default-device-provisioning';

/** UUID v4 regex used for service-level identity validation. */
const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class RoomService {
  constructor(private readonly prisma: PrismaService) { }

  async create(data: { name: string; roomCode: string; hospitalId: string; floor?: number; isActive?: boolean }) {
    if (!data.hospitalId) {
      throw new BadRequestException('Hospital context is required');
    }
    const room = await this.prisma.room.create({
      data: {
        name: data.name,
        roomCode: data.roomCode,
        hospitalId: data.hospitalId,
        floor: data.floor,
        isActive: data.isActive ?? true,
      },
    });

    await provisionDefaultTelemetryDevices(this.prisma, room);

    return this.findOne(room.id);
  }

  async findAll(hospitalId: string) {
    return await this.prisma.room.findMany({
      where: { hospitalId },
      include: {
        devices: true,
        admissionSessions: true,
      }
    });
  }

  async findOne(id: string) {
    this.assertUuid(id, 'roomId');
    return await this.prisma.room.findUnique({
      where: { id },
      include: {
        devices: true,
        admissionSessions: true,
      }
    });
  }

  async update(id: string, updateRoomDto: UpdateRoomDto) {
    this.assertUuid(id, 'roomId');
    return await this.prisma.room.update({
      where: { id },
      data: updateRoomDto,
    });
  }

  async remove(id: string) {
    this.assertUuid(id, 'roomId');

    const activeSessions = await this.prisma.admissionSession.count({
      where: {
        roomId: id,
        isActive: true,
      },
    });

    if (activeSessions > 0) {
      throw new BadRequestException('Cannot delete room with active admission sessions');
    }

    return await this.prisma.room.delete({
      where: { id },
    });
  }

  /**
   * Guards against legacy string-based room identifiers.
   * Throws BadRequestException with a descriptive message if the id is not a UUID v4.
   */
  private assertUuid(value: string, fieldName: string): void {
    if (!UUID_V4_REGEX.test(value)) {
      throw new BadRequestException(
        `${fieldName} "${value}" is not a valid UUID v4. ` +
        'Legacy string identifiers (e.g. room codes) are not accepted — use the database UUID.',
      );
    }
  }
}
