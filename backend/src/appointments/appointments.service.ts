import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  AppointmentStatus,
  UserRole,
  TaskType,
  TaskStatus,
} from '@prisma/client';

import { IdentityResolverService } from '../auth/identity-resolver.service';

@Injectable()
export class AppointmentsService {
  constructor(
    private prisma: PrismaService,
    private identityResolver: IdentityResolverService,
  ) { }

  // 0. General findAll with optional filters
  async findAll(patientProfileId?: string, status?: string, doctorId?: string) {
    const where: any = {};

    if (patientProfileId) {
      where.patientProfileId = patientProfileId;
    }

    if (status) {
      where.status = status as AppointmentStatus;
    }

    if (doctorId) {
      where.doctorId = doctorId;
    }

    return this.prisma.appointment.findMany({
      where,
      include: {
        patientProfile: { include: { user: true } },
        doctor: {
          select: {
            id: true,
            name: true,
            specialization: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
  // Walk-in: Doctor creates instant consultation (no appointment needed)
  async createWalkIn(doctorWallet: string, patientProfileId: string) {
    if (!doctorWallet) {
      throw new BadRequestException('Doctor identity (wallet) is missing from session');
    }

    // Resolve doctor identity
    const doctorUserId = await this.identityResolver.resolveUserIdentity(doctorWallet);
    const doctor = await this.prisma.user.findUnique({
      where: { id: doctorUserId || undefined },
      include: { doctorProfile: true },
    });

    if (!doctor || doctor.role !== UserRole.DOCTOR || !doctor.doctorProfile) {
      throw new ForbiddenException('Only doctors can create walk-in sessions');
    }

    const patientProfile = await this.prisma.patientProfile.findUnique({
      where: { id: patientProfileId },
    });

    if (!patientProfile) {
      throw new NotFoundException('Patient profile not found');
    }

    const appointment = await this.prisma.appointment.create({
      data: {
        patientProfileId: patientProfile.id,
        doctorId: doctor.doctorProfile.id,
        doctorUserId: doctor.id, // NEW tracking field
        status: AppointmentStatus.CONFIRMED,
        requestedDate: new Date(),
        scheduledDate: new Date(),
        notes: '[WALK-IN] Instant consultation session',
      },
    });

    return {
      message: 'Walk-in session created',
      appointmentId: appointment.id,
      status: appointment.status,
    };
  }

  // 1. requestFollowUp (Doctor)
  async requestFollowUp(
    doctorIdInput: string,
    patientProfileId: string,
    suggestedDate: string,
    notes?: string,
    priority?: string,
    timeframe?: string,
  ) {
    // 1. Resolve Identities
    const doctorUserId = await this.identityResolver.resolveUserIdentity(doctorIdInput);
    if (!doctorUserId) {
      throw new NotFoundException('Doctor identity could not be resolved');
    }

    const doctor = await this.prisma.user.findUnique({
      where: { id: doctorUserId },
      include: { doctorProfile: true },
    });

    if (!doctor || doctor.role !== UserRole.DOCTOR || !doctor.doctorProfile) {
      throw new ForbiddenException('Only doctors can request follow-ups');
    }

    const patientProfile = await this.prisma.patientProfile.findUnique({
      where: { id: patientProfileId },
    });

    if (!patientProfile) {
      throw new NotFoundException('Patient profile not found');
    }

    const doctorProfileId = doctor.doctorProfile.id;

    // Create appt & tasks in transaction
    return this.prisma.$transaction(async (tx) => {
      // 1. Create appointment bound to canonical patientProfileId.
      const appointment = await tx.appointment.create({
        data: {
          patientProfileId: patientProfile.id,
          doctorId: doctorProfileId,
          requestedDate: new Date(suggestedDate),
          status: AppointmentStatus.PENDING_REQUEST,
          notes: `${notes || ''} [Timeframe: ${timeframe || 'NOT_SPECIFIED'}]`,
        },
      });

      // 2. Find Linked Assistants
      const linkedAssistants = await tx.assistantDoctor.findMany({
        where: { doctorId: doctorProfileId },
        select: { assistantId: true },
      });

      // 3. Create Tasks for Assistants
      if (linkedAssistants.length > 0) {
        const taskData = linkedAssistants.map((la) => ({
          type: TaskType.BOOKING_REQUEST,
          description: `Follow-up needed (${priority || 'NORMAL'} priority). Timeframe: ${timeframe || 'TBD'}. Notes: ${notes || 'None'}`,
          status: TaskStatus.PENDING,
          relatedPatientProfileId: patientProfile.id,
          assignedAssistantId: la.assistantId,
          appointmentId: appointment.id,
          createdAt: new Date(),
          updatedAt: new Date(),
        }));

        await tx.task.createMany({
          data: taskData,
        });
      }

      return appointment;
    });
  }

  // 2. getDepartmentTasks (Assistant)
  async getDepartmentTasks(assistantWalletInput: string) {
    const assistantUserId = await this.identityResolver.resolveUserIdentity(assistantWalletInput);
    const assistant = await this.prisma.user.findUnique({
      where: { id: assistantUserId || undefined },
    });

    if (
      !assistant ||
      assistant.role !== UserRole.ASSISTANT ||
      !assistant.departmentId
    ) {
      throw new ForbiddenException(
        'User is not an assistant or not assigned to a department',
      );
    }

    // Find all doctors in the same department
    const doctorsInDept = await this.prisma.doctor.findMany({
      where: {
        user: {
          departmentId: assistant.departmentId,
        },
      },
      select: { id: true },
    });

    const doctorIds = doctorsInDept.map((d) => d.id);

    // Get tasks
    return this.prisma.appointment.findMany({
      where: {
        doctorId: { in: doctorIds },
        status: {
          in: [AppointmentStatus.PENDING_REQUEST, AppointmentStatus.SCHEDULED],
        },
      },
      include: {
        patientProfile: { include: { user: true } },
        doctor: {
          select: { name: true, specialization: true },
        },
      },
      orderBy: { requestedDate: 'asc' },
    });
  }

  // 3. scheduleAppointment (Assistant)
  async scheduleAppointment(
    assistantWalletInput: string,
    appointmentId: string,
    appointmentDate: string,
  ) {
    const assistantUserId = await this.identityResolver.resolveUserIdentity(assistantWalletInput);

    const assistant = await this.prisma.assistant.findUnique({
      where: { userId: assistantUserId || undefined },
    });

    if (!assistant)
      throw new NotFoundException(
        'Assistant profile not found for this wallet',
      );

    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');

    return this.prisma.$transaction(async (tx) => {
      // 1. Update Appointment
      const updatedAppointment = await tx.appointment.update({
        where: { id: appointmentId },
        data: {
          status: AppointmentStatus.SCHEDULED,
          scheduledDate: new Date(appointmentDate),
          assistantId: assistant.id,
        },
      });

      // 2. Update status of the related Task to DONE
      await tx.task.updateMany({
        where: {
          assignedAssistantId: assistant.id,
          relatedPatientProfileId: updatedAppointment.patientProfileId,
          type: TaskType.BOOKING_REQUEST,
          status: TaskStatus.PENDING,
        },
        data: {
          status: TaskStatus.DONE,
        },
      });

      return {
        message: 'Appointment scheduled successfully',
        appointment: updatedAppointment,
      };
    });
  }

  // 4. confirmAttendance (Assistant)
  async confirmAttendance(assistantId: string, appointmentId: string) {
    // Check existence
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');

    return this.prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        status: AppointmentStatus.CONFIRMED,
        confirmationCallDone: true,
      },
    });
  }

  // 5. getTomorrowAppointments (Assistant)
  async getTomorrowAppointments(assistantId: string) {
    if (!assistantId) {
      throw new BadRequestException(
        'Assistant identification (userId) is missing or undefined',
      );
    }

    // Calculate "Tomorrow" range
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);

    const dayAfter = new Date(tomorrow);
    dayAfter.setDate(tomorrow.getDate() + 1);

    // Fetch Assistant's doctors using findFirst for resilience
    const assistant = await this.prisma.assistant.findFirst({
      where: { userId: assistantId },
      include: { assistantDoctors: { select: { doctorId: true } } },
    });

    if (!assistant) {
      throw new NotFoundException(
        `Assistant profile not found for user ID: ${assistantId}`,
      );
    }

    const doctorIds = assistant.assistantDoctors.map((ad) => ad.doctorId);

    return this.prisma.appointment.findMany({
      where: {
        doctorId: { in: doctorIds },
        scheduledDate: {
          gte: tomorrow,
          lt: dayAfter,
        },
        status: AppointmentStatus.SCHEDULED,
      },
      include: {
        patientProfile: { include: { user: true } },
        doctor: {
          select: { name: true },
        },
      },
      orderBy: { scheduledDate: 'asc' },
    });
  }

  // 6. getMyAppointments (Doctor)
  async getMyAppointments(doctorWalletInput: string, status?: AppointmentStatus) {
    const doctorUserId = await this.identityResolver.resolveUserIdentity(doctorWalletInput);
    const doctor = await this.prisma.user.findUnique({
      where: { id: doctorUserId || undefined },
      include: { doctorProfile: true },
    });

    if (!doctor || doctor.role !== UserRole.DOCTOR || !doctor.doctorProfile) {
      throw new ForbiddenException('User is not a doctor or has no profile');
    }

    return this.prisma.appointment.findMany({
      where: {
        doctorId: doctor.doctorProfile.id,
        ...(status ? { status } : {}),
      },
      include: {
        patientProfile: { include: { user: true } },
      },
      orderBy: { scheduledDate: 'asc' },
    });
  }

  // 7. getAppointmentById
  async getAppointmentById(id: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id },
      include: {
        patientProfile: { include: { user: true } },
        doctor: {
          select: { name: true, specialization: true },
        },
      },
    });

    if (!appointment) throw new NotFoundException('Appointment not found');
    return appointment;
  }

  // 8. completeAppointment (Doctor)
  async completeAppointment(id: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');

    return this.prisma.appointment.update({
      where: { id },
      data: { status: AppointmentStatus.COMPLETED },
    });
  }
}
