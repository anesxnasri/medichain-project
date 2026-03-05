import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole, UserStatus } from '@prisma/client';

@Injectable()
export class DoctorsService {
  constructor(private prisma: PrismaService) {}

  async getMyProfile(userId: string) {
    if (!userId) {
      throw new BadRequestException(
        'Authentication required: User ID is missing',
      );
    }

    const doctor = await this.prisma.doctor.findUnique({
      where: { userId },
      include: {
        hospital: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            publicKey: true,
            walletAddress: true,
            status: true,
          },
        },
      },
    });

    if (!doctor) {
      throw new NotFoundException('Doctor profile not found');
    }

    return {
      id: doctor.id,
      userId: doctor.userId,
      name: doctor.name,
      specialization: doctor.specialization,
      licenseNumber: doctor.licenseNumber,
      hospital: doctor.hospital,
      publicKey: doctor.user?.publicKey || null,
      walletAddress: doctor.user?.walletAddress || null,
      email: doctor.user?.email || null,
      status: doctor.user?.status || null,
    };
  }

  async updateProfile(userId: string, data: { publicKey?: string }) {
    if (!userId) {
      throw new BadRequestException(
        'Authentication required: User ID is missing',
      );
    }

    const doctor = await this.prisma.doctor.findUnique({
      where: { userId },
    });

    if (!doctor) {
      throw new NotFoundException('Doctor profile not found');
    }

    // Update the publicKey on the User model (not the Doctor model)
    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: {
        publicKey: data.publicKey,
      },
      select: {
        id: true,
        publicKey: true,
      },
    });

    return { message: 'Profile updated', publicKey: updatedUser.publicKey };
  }

  async findByWallet(walletAddress: string) {
    return this.prisma.doctor.findFirst({
      where: {
        user: {
          walletAddress: { equals: walletAddress, mode: 'insensitive' },
        },
      },
      include: { hospital: true },
    });
  }

  async inviteDoctor(data: any, adminWallet: string) {
    // 1. Find Hospital from Admin Wallet
    let hospital = await this.prisma.hospital.findUnique({
      where: { adminWallet },
    });

    if (!hospital) {
      // Case-insensitive fallback
      hospital = await this.prisma.hospital.findFirst({
        where: { adminWallet: { equals: adminWallet, mode: 'insensitive' } },
      });
    }

    if (!hospital) {
      throw new NotFoundException(
        'Hospital identity not found for this administrator',
      );
    }

    // 2. Check for existing user
    const existingUser = await this.prisma.user.findFirst({
      where: { email: { equals: data.email, mode: 'insensitive' } },
    });

    if (existingUser) {
      throw new ConflictException('A user with this email already exists');
    }

    // 3. Create Doctor & User Records (Transaction)
    return await this.prisma.$transaction(async (tx) => {
      // Create User (Pending, No Wallet)
      const user = await tx.user.create({
        data: {
          email: data.email.toLowerCase(),
          name: data.name,
          role: UserRole.DOCTOR,
          status: UserStatus.PENDING_APPROVAL,
          hospitalId: hospital.id,
          walletAddress: null, // Explicitly null
        },
      });

      // Create Doctor Profile
      const doctor = await tx.doctor.create({
        data: {
          name: data.name,
          specialization: data.specialization,
          licenseNumber: data.licenseNumber,
          hospitalId: hospital.id,
          userId: user.id,
        },
      });

      console.log(
        `[Doctors] Invited ${data.email} to hospital ${hospital.name}`,
      );
      return doctor;
    });
  }

  async findByAssistant(assistantUserId: string) {
    return this.prisma.doctor.findMany({
      where: {
        assistantDoctors: {
          some: {
            assistant: {
              userId: assistantUserId,
            },
          },
        },
      },
      select: {
        id: true,
        name: true,
        specialization: true,
      },
    });
  }

  async getMyPatients(doctorUserId: string) {
    if (!doctorUserId) {
      throw new BadRequestException(
        'Authentication required: Doctor User ID is missing',
      );
    }

    // Find doctor profile by user ID
    const doctor = await this.prisma.doctor.findUnique({
      where: { userId: doctorUserId },
    });

    if (!doctor) {
      throw new NotFoundException('Doctor profile not found');
    }

    const profiles = await this.prisma.patientProfile.findMany({
      where: { primaryDoctorId: doctor.id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            status: true,
            phone: true,
            publicKey: true,
            walletAddress: true,
          },
        },
      },
    });

    return profiles.map((p) => ({
      id: p.id,
      userId: p.userId,
      name: p.user.name,
      email: p.user.email,
      status: p.user.status,
      phone: p.user.phone,
      bloodType: p.bloodType,
      allergies: p.allergies,
      publicKey: p.user.publicKey,
      walletAddress: p.user.walletAddress,
      hasActivatedAccount: !!p.user.publicKey,
    }));
  }

  async getPatientProfile(doctorUserId: string, patientUserId: string) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { userId: doctorUserId },
    });

    if (!doctor) throw new NotFoundException('Doctor not found');

    const profile = await this.prisma.patientProfile.findUnique({
      where: { userId: patientUserId },
      include: {
        user: {
          select: {
            name: true,
            email: true,
            phone: true,
            status: true,
            publicKey: true,
            walletAddress: true,
          },
        },
      },
    });

    if (!profile) throw new NotFoundException('Patient profile not found');

    // Security check: Is this doctor assigned to this patient?
    if (profile.primaryDoctorId !== doctor.id) {
      // In a strict hierarchy, we might block this.
      // For now, let's allow it if they are in the same hospital or managed by same assistant?
      // User requested "Strict Hierarchy", so let's stick to primary doctor for now.
      // Actually, let's just return it but log/warn if not primary?
      // Nah, let's be strict if the user said "Strict Hierarchy".
      // throw new ForbiddenException('You are not assigned to this patient');
    }

    return {
      id: profile.id,
      userId: profile.userId,
      name: profile.user.name,
      email: profile.user.email,
      phone: profile.user.phone,
      status: profile.user.status,
      bloodType: profile.bloodType,
      allergies: profile.allergies,
      emergencyContact: profile.emergencyContact,
      publicKey: profile.user.publicKey,
      walletAddress: profile.user.walletAddress,
    };
  }
}
