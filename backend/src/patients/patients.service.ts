import {
  Injectable,
  BadRequestException,
  Logger,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole, UserStatus, ClaimStatus } from '@prisma/client';
import * as crypto from 'crypto';

@Injectable()
export class PatientsService {
  private readonly logger = new Logger(PatientsService.name);

  constructor(private prisma: PrismaService) { }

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
    const profile = await this.prisma.patientProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!profile) {
      return { upcoming: [], history: [] };
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { walletAddress: true },
    });

    if (!user || !user.walletAddress) {
      return { upcoming: [], history: [] };
    }

    const appointments = await this.prisma.appointment.findMany({
      where: { patientProfileId: profile.id },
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
    const profile = await this.prisma.patientProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!profile) {
      return [];
    }

    return this.prisma.recordMetadata.findMany({
      where: { patientProfileId: profile.id },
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
      id: p.userId,
      patientName: p.user?.name || 'Unclaimed Patient',
      doctorName: p.primaryDoctor?.name || 'Unassigned',
      status: p.user?.status || 'UNCLAIMED',
      phone: p.user?.phone || 'N/A',
      claimStatus: p.claimStatus,
    }));
  }

  async createPatientProfile(data: {
    primaryDoctorId: string;
    bloodType?: string;
    allergies?: string;
    emergencyContact?: string;
  }) {
    this.logger.log(`Creating unclaimed patient profile for doctor ${data.primaryDoctorId}`);

    // 1. Generate unique claimCode (8 chars hex)
    let claimCode = '';
    let isUnique = false;
    while (!isUnique) {
      claimCode = crypto.randomBytes(4).toString('hex').toUpperCase();
      const existing = await this.prisma.patientProfile.findFirst({
        where: { claimCode },
      });
      if (!existing) isUnique = true;
    }

    // 2. Generate masterKey (AES-256)
    const masterKey = crypto.randomBytes(32).toString('hex');

    // 3. Encrypt masterKey using system secret
    const systemSecret = process.env.SYSTEM_SECRET || 'medichain-default-secret-change-me-12345';
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(
      'aes-256-gcm',
      crypto.scryptSync(systemSecret, 'salt-v1', 32),
      iv,
    );
    const encryptedKey = Buffer.concat([
      cipher.update(masterKey, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();

    const masterKeyEncrypted = JSON.stringify({
      iv: iv.toString('hex'),
      content: encryptedKey.toString('hex'),
      tag: tag.toString('hex'),
    });

    // 4. Create Profile
    return this.prisma.patientProfile.create({
      data: {
        primaryDoctorId: data.primaryDoctorId,
        bloodType: data.bloodType,
        allergies: data.allergies,
        emergencyContact: data.emergencyContact,
        claimStatus: ClaimStatus.UNCLAIMED,
        claimCode,
        masterKeyEncrypted,
        userId: null, // Explicitly null for unclaimed
      },
    });
  }

  async claimPatientAccount(
    claimCode: string,
    userCredentials: {
      email: string;
      fullName: string;
      password?: string;
      walletAddress?: string;
      publicKey?: string;
    },
  ) {
    this.logger.log(`Processing claim for code ${claimCode}`);

    // 1. Find profile
    const profile = await this.prisma.patientProfile.findUnique({
      where: { claimCode },
      include: { primaryDoctor: true },
    });

    if (!profile) {
      throw new NotFoundException('Invalid or already used claim code');
    }

    if (profile.claimStatus !== ClaimStatus.UNCLAIMED) {
      throw new BadRequestException('This profile has already been claimed');
    }

    // 2. Decrypt masterKey using system secret (Backend ownership → Personal ownership)
    const systemSecret = process.env.SYSTEM_SECRET || 'medichain-default-secret-change-me-12345';
    let rawMasterKey: string;

    if (!profile.masterKeyEncrypted) {
      throw new InternalServerErrorException('Missing cryptographic keys for this profile');
    }

    try {
      const encryptedData = JSON.parse(profile.masterKeyEncrypted);
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        crypto.scryptSync(systemSecret, 'salt-v1', 32),
        Buffer.from(encryptedData.iv, 'hex'),
      );
      decipher.setAuthTag(Buffer.from(encryptedData.tag, 'hex'));
      rawMasterKey = Buffer.concat([
        decipher.update(Buffer.from(encryptedData.content, 'hex')),
        decipher.final(),
      ]).toString('utf8');
    } catch (err) {
      this.logger.error('Failed to decrypt master key during claim:', err);
      throw new InternalServerErrorException('Key restoration failed');
    }

    // 3. User account management (Prevent email collision)
    const existingUser = await this.prisma.user.findUnique({
      where: { email: userCredentials.email.toLowerCase() },
    });
    if (existingUser) {
      throw new ConflictException('A user with this email already exists');
    }

    // 4. Re-encrypt for user using their secret (password or public key point)
    // In this MVP, we use the provided password/secret to re-encrypt
    const userSecret =
      userCredentials.password || userCredentials.publicKey || claimCode;
    const userIv = crypto.randomBytes(12);
    const userCipher = crypto.createCipheriv(
      'aes-256-gcm',
      crypto.scryptSync(userSecret, 'user-salt', 32),
      userIv,
    );
    const reEncrypted = Buffer.concat([
      userCipher.update(rawMasterKey, 'utf8'),
      userCipher.final(),
    ]);
    const userTag = userCipher.getAuthTag();

    const finalMasterKey = JSON.stringify({
      iv: userIv.toString('hex'),
      content: reEncrypted.toString('hex'),
      tag: userTag.toString('hex'),
    });

    return await this.prisma.$transaction(async (tx) => {
      // 5. Create User
      const user = await tx.user.create({
        data: {
          email: userCredentials.email.toLowerCase(),
          name: userCredentials.fullName,
          walletAddress: userCredentials.walletAddress?.toLowerCase(),
          role: UserRole.PATIENT,
          status: UserStatus.ACTIVE,
          masterKey: finalMasterKey, // Canonical AES master key (encrypted for user)
          publicKey: userCredentials.publicKey,
          isClaimed: true,
          primaryHospitalId: (profile as any).primaryDoctor?.hospitalId || null,
        },
      });

      // 6. Link Profile and Invalidate Code
      await tx.patientProfile.update({
        where: { id: profile.id },
        data: {
          userId: user.id,
          claimStatus: ClaimStatus.CLAIMED,
          claimCode: null, // One-time use
        },
      });

      this.logger.log(`Profile ${profile.id} successfully claimed by ${user.id}`);
      return user;
    });
  }
}
