import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequestStatus } from '@prisma/client';

@Injectable()
export class AppointmentRequestsService {
  constructor(private prisma: PrismaService) { }

  async getPendingRequestsForAssistant(assistantId: string) {
    // 1. Get the assistant's associated doctors
    const assistant = await this.prisma.assistant.findUnique({
      where: { userId: assistantId },
      include: {
        assistantDoctors: {
          select: { doctorId: true },
        },
      },
    });

    if (!assistant) {
      return [];
    }

    const doctorIds = assistant.assistantDoctors.map((ad) => ad.doctorId);

    return this.prisma.appointmentRequest.findMany({
      where: {
        status: RequestStatus.PENDING,
        doctorId: { in: doctorIds },
      },
      include: {
        patient: {
          include: {
            user: {
              select: { name: true, email: true, id: true, walletAddress: true },
            },
          },
        },
        doctor: {
          select: { id: true, name: true, specialization: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
