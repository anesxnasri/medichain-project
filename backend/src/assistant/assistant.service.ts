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

    const tasks = await this.prisma.task.findMany({
      where: {
        assignedAssistantId: assistant.id,
        status: TaskStatus.PENDING,
      },
      include: {
        relatedPatient: {
          select: {
            id: true,
            user: {
              select: {
                name: true,
                email: true,
                phone: true,
              },
            },
          },
        },
        appointment: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return tasks.map(task => ({
      ...task,
      relatedPatient: task.relatedPatient ? {
        id: task.relatedPatient.id,
        name: task.relatedPatient.user?.name || null,
        email: task.relatedPatient.user?.email || null,
        phone: task.relatedPatient.user?.phone || null,
      } : null,
    }));
  }

  async completeTask(taskId: string) {
    return this.prisma.task.update({
      where: { id: taskId },
      data: { status: TaskStatus.DONE },
    });
  }
}
