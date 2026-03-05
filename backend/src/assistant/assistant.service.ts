import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TaskStatus } from '@prisma/client';

@Injectable()
export class AssistantService {
  constructor(private prisma: PrismaService) {}

  async getManagedDoctors(assistantUserId: string) {
    const assistant = await this.prisma.assistant.findUnique({
      where: { userId: assistantUserId },
    });

    if (!assistant) throw new NotFoundException('Assistant not found');

    const managedDoctors = await this.prisma.assistantDoctor.findMany({
      where: { assistantId: assistant.id },
      include: {
        doctor: {
          include: {
            hospital: true,
            user: {
              select: {
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });

    return managedDoctors.map((ad) => ({
      id: ad.doctor.id,
      name: ad.doctor.name,
      specialization: ad.doctor.specialization,
      hospitalName: ad.doctor.hospital.name,
      email: ad.doctor.user?.email || '',
    }));
  }

  async getTasks(assistantUserId: string) {
    const assistant = await this.prisma.assistant.findUnique({
      where: { userId: assistantUserId },
    });

    if (!assistant) throw new NotFoundException('Assistant not found');

    return this.prisma.task.findMany({
      where: {
        assignedAssistantId: assistant.id,
        status: TaskStatus.PENDING,
      },
      include: {
        relatedPatient: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        appointment: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async completeTask(taskId: string) {
    return this.prisma.task.update({
      where: { id: taskId },
      data: { status: TaskStatus.DONE },
    });
  }
}
