import {
  Injectable,
  BadRequestException,
  Logger,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole, UserStatus } from '@prisma/client';

@Injectable()
export class PatientsService {
  private readonly logger = new Logger(PatientsService.name);

  constructor(private prisma: PrismaService) {}

  async invitePatient(
    email: string,
    fullName: string,
    hospitalId: string,
    doctorId: string,
    phone?: string,
  ) {
    // 1. Check if user already exists by email
    const existing = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (existing) {
      throw new ConflictException('Patient with this email already exists');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        // 2. Create User
        const newUser = await tx.user.create({
          data: {
            email: email.toLowerCase(),
            name: fullName,
            phone: phone,
            role: UserRole.PATIENT,
            status: UserStatus.INVITED,
            walletAddress: null,
            primaryHospitalId: hospitalId,
          },
        });

        // 3. Create PatientProfile
        await tx.patientProfile.create({
          data: {
            userId: newUser.id,
            primaryDoctorId: doctorId,
          },
        });

        this.logger.log(
          `[Email Service] Sending invitation to ${email} for patient ${fullName} (Doctor: ${doctorId})`,
        );

        return newUser;
      });
    } catch (error) {
      this.logger.error('Failed to create user and profile:', error);
      throw new InternalServerErrorException(
        'Failed to invite patient. Database error.',
      );
    }
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        primaryHospital: {
          select: {
            name: true,
            location: true,
          },
        },
        patientProfile: {
          include: {
            primaryDoctor: {
              select: {
                name: true,
                specialization: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('Patient not found');
    }

    return user;
  }

  async updateProfile(userId: string, data: { publicKey: string }) {
    if (!userId) throw new BadRequestException('User ID is required');

    return this.prisma.user.update({
      where: { id: userId },
      data: { publicKey: data.publicKey },
    });
  }

  async getAppointments(userId: string) {
    // First find user to get walletAddress (Appointments are currently linked via wallet)
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { walletAddress: true },
    });

    if (!user || !user.walletAddress) {
      return { upcoming: [], history: [] };
    }

    const appointments = await this.prisma.appointment.findMany({
      where: { patientId: user.walletAddress },
      include: {
        doctor: {
          select: {
            name: true,
            specialization: true,
          },
        },
      },
      orderBy: { requestedDate: 'desc' },
    });

    const now = new Date();
    return {
      upcoming: appointments.filter((a) => a.requestedDate >= now),
      history: appointments.filter((a) => a.requestedDate < now),
    };
  }

  async getRecords(userId: string) {
    return this.prisma.recordMetadata.findMany({
      where: { patientId: userId },
      include: {
        doctor: {
          select: {
            name: true,
            specialization: true,
          },
        },
        accessKeys: true,
      },
      orderBy: { visitDate: 'desc' },
    });
  }

  async getPatientsForAssistant(assistantUserId: string) {
    // 1. Get assistant profile and its relation to doctors
    const assistant = await this.prisma.assistant.findUnique({
      where: { userId: assistantUserId },
      include: {
        assistantDoctors: {
          select: { doctorId: true },
        },
      },
    });

    if (!assistant) {
      throw new NotFoundException('Assistant profile not found');
    }

    const doctorIds = assistant.assistantDoctors.map((ad) => ad.doctorId);

    // 2. Get profiles for those doctors
    const profiles = await this.prisma.patientProfile.findMany({
      where: { primaryDoctorId: { in: doctorIds } },
      include: {
        user: {
          select: {
            name: true,
            status: true,
            phone: true,
          },
        },
        primaryDoctor: {
          select: {
            name: true,
          },
        },
      },
    });

    // 3. Flatten for UI
    return profiles.map((p) => ({
      id: p.id,
      patientName: p.user.name,
      doctorName: p.primaryDoctor?.name || 'Unassigned',
      status: p.user.status,
      phone: p.user.phone,
    }));
  }
}
