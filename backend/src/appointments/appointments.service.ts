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

@Injectable()
export class AppointmentsService {
  constructor(private prisma: PrismaService) {}

  // 0. General findAll with optional filters
  async findAll(patientId?: string, status?: string, doctorId?: string) {
    const where: any = {};

    if (patientId) {
      where.patientId = patientId;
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
        patient: {
          select: {
            id: true,
            name: true,
            email: true,
            walletAddress: true,
          },
        },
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
  async createWalkIn(doctorWallet: string, patientId: string) {
    if (!doctorWallet) {
      throw new BadRequestException(
        'Doctor identity (wallet) is missing from session',
      );
    }
    if (!patientId) {
      throw new BadRequestException('Patient ID is required');
    }

    // Resolve doctor
    const doctor = await this.prisma.user.findUnique({
      where: { walletAddress: doctorWallet },
      include: { doctorProfile: true },
    });

    if (!doctor || doctor.role !== UserRole.DOCTOR || !doctor.doctorProfile) {
      throw new ForbiddenException('Only doctors can create walk-in sessions');
    }

    // Verify patient exists (patientId can be a walletAddress or userId)
    let patient = await this.prisma.user.findUnique({
      where: { walletAddress: patientId },
    });
    if (!patient) {
      patient = await this.prisma.user.findUnique({
        where: { id: patientId },
      });
    }
    if (!patient) {
      throw new NotFoundException('Patient not found');
    }

    // Use the patient's walletAddress for the appointment relation (schema expects walletAddress)
    const patientWallet = patient.walletAddress;
    if (!patientWallet) {
      throw new BadRequestException('Patient has no wallet address linked');
    }

    const appointment = await this.prisma.appointment.create({
      data: {
        patientId: patientWallet,
        doctorId: doctor.doctorProfile.id,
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
    doctorId: string,
    patientId: string,
    suggestedDate: string,
    notes?: string,
    priority?: string,
    timeframe?: string,
  ) {
    // Verify doctor exists and is a doctor
    const doctor = await this.prisma.user.findUnique({
      where: { walletAddress: doctorId },
      include: { doctorProfile: true },
    });

    if (!doctor || doctor.role !== UserRole.DOCTOR || !doctor.doctorProfile) {
      throw new ForbiddenException('Only doctors can request follow-ups');
    }

    // Verify patient exists
    const patient = await this.prisma.user.findUnique({
      where: { walletAddress: patientId },
    });

    if (!patient) {
      throw new NotFoundException('Patient not found');
    }

    const doctorProfileId = doctor.doctorProfile.id;

    // Create appt & tasks in transaction
    return this.prisma.$transaction(async (tx) => {
      // 1. Create Appointment
      const appointment = await tx.appointment.create({
        data: {
          patientId,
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
          relatedPatientId: patient.id,
          assignedAssistantId: la.assistantId,
          appointmentId: appointment.id,
          createdAt: new Date(),
          updatedAt: new Date(),
        }));

        // EXECUTE THE INSERT
        await tx.task.createMany({
          data: taskData,
        });
      }

      return appointment;
    });
  }

  // 2. getDepartmentTasks (Assistant)
  async getDepartmentTasks(assistantWallet: string) {
    const assistant = await this.prisma.user.findUnique({
      where: { walletAddress: assistantWallet },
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
        patient: {
          select: { walletAddress: true, role: true, isActive: true }, // Add necessary fields, avoid PII if stored in plain text
        },
        doctor: {
          select: { name: true, specialization: true },
        },
      },
      orderBy: { requestedDate: 'asc' },
    });
  }

  // 3. scheduleAppointment (Assistant)
  async scheduleAppointment(
    assistantWallet: string,
    appointmentId: string,
    appointmentDate: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { walletAddress: assistantWallet },
    });

    const assistant = user
      ? await this.prisma.assistant.findUnique({
          where: { userId: user.id },
        })
      : null;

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
      if (updatedAppointment.patientId) {
        const patientUser = await tx.user.findUnique({
          where: { walletAddress: updatedAppointment.patientId },
        });

        if (patientUser) {
          await tx.task.updateMany({
            where: {
              assignedAssistantId: assistant.id,
              relatedPatientId: patientUser.id,
              type: TaskType.BOOKING_REQUEST,
              status: TaskStatus.PENDING,
            },
            data: {
              status: TaskStatus.DONE,
            },
          });
        }
      }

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
        patient: {
          select: { name: true, email: true },
        },
        doctor: {
          select: { name: true },
        },
      },
      orderBy: { scheduledDate: 'asc' },
    });
  }

  // 6. getMyAppointments (Doctor)
  async getMyAppointments(doctorWallet: string, status?: AppointmentStatus) {
    const doctor = await this.prisma.user.findUnique({
      where: { walletAddress: doctorWallet },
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
        patient: {
          select: {
            name: true,
            email: true,
            walletAddress: true,
          },
        },
      },
      orderBy: { scheduledDate: 'asc' },
    });
  }

  // 7. getAppointmentById
  async getAppointmentById(id: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id },
      include: {
        patient: {
          select: { id: true, name: true, walletAddress: true },
        },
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
