import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { v4 as uuidv4 } from 'uuid';
import { UserRole, UserStatus } from '@prisma/client';

@Injectable()
export class HospitalsService {
  private readonly logger = new Logger(HospitalsService.name);

  constructor(
    private prisma: PrismaService,
    private blockchain: BlockchainService,
  ) {}

  // Service methods for managing hospital staff and invitations
  async inviteHospital(data: any, inviterWallet: string) {
    // 1. Check if email is already registered as a User (Administrator)
    const existingUser = await this.prisma.user.findUnique({
      where: { email: data.adminEmail },
    });
    if (existingUser) {
      throw new ConflictException('A user with this email already exists.');
    }

    // 2. Check if hospital name exists
    const existingHospital = await this.prisma.hospital.findFirst({
      where: { name: data.name },
    });
    if (existingHospital) {
      throw new ConflictException('A hospital with this name already exists.');
    }

    // 3. Create Hospital & Admin User Transaction
    return await this.prisma.$transaction(async (tx) => {
      // Create Hospital (Pending Setup)
      const hospital = await tx.hospital.create({
        data: {
          name: data.name,
          adminEmail: data.adminEmail,
          registryNo: data.registryNo,
          licenseId: data.licenseId,
          phone: data.phone,
          wilaya: data.wilaya,
          location: data.wilaya,
          isActive: false, // PENDING_SETUP
        },
      });

      // Create Admin User (Invited)
      const user = await tx.user.create({
        data: {
          email: data.adminEmail,
          name: `Admin - ${data.name}`,
          role: UserRole.HOSPITAL_ADMIN,
          status: UserStatus.PENDING_APPROVAL,
          hospitalId: hospital.id,
          walletAddress: null, // Will be set upon first login
        },
      });

      console.log(
        `[Invite System] Pre-registered Hospital ${hospital.name} & Admin ${user.email}`,
      );

      return { hospital, user };
    });
  }

  async getStaff(adminWallet: string) {
    let hospital = await this.prisma.hospital.findUnique({
      where: { adminWallet },
      include: {
        doctors: {
          include: {
            assistantDoctors: {
              include: {
                assistant: {
                  include: { user: true },
                },
              },
            },
            user: true,
          },
        },
        employees: {
          where: { role: UserRole.ASSISTANT },
        },
      },
    });

    if (!hospital) {
      // Retry case-insensitive (Web3Auth may alter casing)
      // We use findMany and pick the claimed one if possible, or just the first one.
      const hospitals = await this.prisma.hospital.findMany({
        where: {
          adminWallet: {
            equals: adminWallet,
            mode: 'insensitive',
          },
        },
        include: {
          doctors: {
            include: {
              assistantDoctors: {
                include: {
                  assistant: {
                    include: { user: true },
                  },
                },
              },
              user: true,
            },
          },
          employees: {
            where: { role: UserRole.ASSISTANT },
          },
        },
      });

      if (hospitals.length > 0) {
        // Priority selection:
        // 1. First hospital with isClaimed = true
        // 2. First hospital that has doctors
        // 3. Fallback to the first one found
        hospital =
          hospitals.find((h) => (h as any).isClaimed === true) ||
          hospitals.find((h) => h.doctors.length > 0) ||
          hospitals[0];
      }
    }

    // Fallback: Find hospital via the User record's hospitalId
    if (!hospital && adminWallet) {
      const adminUser = await this.prisma.user.findFirst({
        where: {
          walletAddress: { equals: adminWallet, mode: 'insensitive' },
          role: UserRole.HOSPITAL_ADMIN,
        },
      });

      if (adminUser?.hospitalId) {
        hospital = await this.prisma.hospital.findUnique({
          where: { id: adminUser.hospitalId },
          include: {
            doctors: {
              include: {
                assistantDoctors: {
                  include: {
                    assistant: {
                      include: { user: true },
                    },
                  },
                },
                user: true,
              },
            },
            employees: {
              where: { role: UserRole.ASSISTANT },
            },
          },
        });

        // Back-fill adminWallet on the hospital so future lookups are fast
        if (hospital && !hospital.adminWallet) {
          await this.prisma.hospital.update({
            where: { id: hospital.id },
            data: { adminWallet: adminWallet.toLowerCase() },
          });
          this.logger.log(`[getStaff] Back-filled adminWallet on hospital ${hospital.id}`);
        }
      }
    }

    if (!hospital) {
      throw new NotFoundException('Hospital not found for this administrator');
    }

    return {
      doctors: hospital.doctors.map((d) => ({
        id: d.id,
        name: d.name,
        email: d.user?.email,
        specialization: d.specialization,
        license: d.licenseNumber,
        status: d.user?.status || UserStatus.PENDING_APPROVAL,
        assistants: d.assistantDoctors.map((ad) => ({
          id: ad.assistant.id,
          name: ad.assistant.user?.name,
        })),
      })),
      assistants: hospital.employees.map((e) => ({
        id: e.id,
        name: e.name,
        email: e.email,
        department: e.departmentId?.toString() || 'General',
        status: e.status,
      })),
    };
  }

  async inviteDoctor(data: any, adminWallet: string) {
    let hospital = await this.prisma.hospital.findUnique({
      where: { adminWallet },
    });
    if (!hospital) {
      hospital = await this.prisma.hospital.findFirst({
        where: { adminWallet: { equals: adminWallet, mode: 'insensitive' } },
      });
    }

    // Fallback: Find hospital via the User record's hospitalId
    if (!hospital && adminWallet) {
      const adminUser = await this.prisma.user.findFirst({
        where: {
          walletAddress: { equals: adminWallet, mode: 'insensitive' },
          role: UserRole.HOSPITAL_ADMIN,
        },
      });
      if (adminUser?.hospitalId) {
        hospital = await this.prisma.hospital.findUnique({
          where: { id: adminUser.hospitalId },
        });
        if (hospital && !hospital.adminWallet) {
          await this.prisma.hospital.update({
            where: { id: hospital.id },
            data: { adminWallet: adminWallet.toLowerCase() },
          });
        }
      }
    }

    if (!hospital) throw new NotFoundException('Hospital not found');

    // Check if email already used
    const existingUser = await this.prisma.user.findUnique({
      where: { email: data.email },
    });
    if (existingUser)
      throw new ConflictException('User with this email already exists');

    return await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: data.email,
          name: data.name,
          role: UserRole.DOCTOR,
          status: UserStatus.PENDING_APPROVAL,
          hospitalId: hospital.id,
        },
      });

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
        `[Email Simulation] Invitation sent to Doctor: ${data.email}`,
      );
      return doctor;
    });
  }

  async inviteAssistant(data: any, adminWallet: string) {
    let hospital = await this.prisma.hospital.findUnique({
      where: { adminWallet },
    });
    if (!hospital) {
      hospital = await this.prisma.hospital.findFirst({
        where: { adminWallet: { equals: adminWallet, mode: 'insensitive' } },
      });
    }

    // Fallback: Find hospital via the User record's hospitalId
    if (!hospital && adminWallet) {
      const adminUser = await this.prisma.user.findFirst({
        where: {
          walletAddress: { equals: adminWallet, mode: 'insensitive' },
          role: UserRole.HOSPITAL_ADMIN,
        },
      });
      if (adminUser?.hospitalId) {
        hospital = await this.prisma.hospital.findUnique({
          where: { id: adminUser.hospitalId },
        });
        if (hospital && !hospital.adminWallet) {
          await this.prisma.hospital.update({
            where: { id: hospital.id },
            data: { adminWallet: adminWallet.toLowerCase() },
          });
        }
      }
    }

    if (!hospital) throw new NotFoundException('Hospital not found');

    const existingUser = await this.prisma.user.findUnique({
      where: { email: data.email },
    });
    if (existingUser)
      throw new ConflictException('User with this email already exists');

    const user = await this.prisma.user.create({
      data: {
        email: data.email,
        name: data.name,
        role: UserRole.ASSISTANT,
        status: UserStatus.PENDING_APPROVAL,
        hospitalId: hospital.id,
        // departmentId can be set here if needed
      },
    });

    // Create Assistant profile
    await this.prisma.assistant.create({
      data: {
        userId: user.id,
        hospitalId: hospital.id,
      },
    });

    console.log(
      `[Email Simulation] Invitation sent to Assistant: ${data.email}`,
    );
    return user;
  }

  async assignAssistant(data: { doctorId: string; assistantId: string }) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { id: data.doctorId },
    });

    if (!doctor) throw new NotFoundException('Doctor not found');

    // Verify the assistant exists and has the correct role
    if (data.assistantId) {
      const assistantUser = await this.prisma.user.findUnique({
        where: { id: data.assistantId }, // Assuming data.assistantId is the User ID
      });
      if (!assistantUser || assistantUser.role !== UserRole.ASSISTANT) {
        throw new BadRequestException('Invalid assistant ID');
      }

      // Find the actual Assistant record
      const assistantProfile = await this.prisma.assistant.findUnique({
        where: { userId: data.assistantId },
      });

      if (!assistantProfile)
        throw new NotFoundException('Assistant profile not found');

      return this.prisma.assistantDoctor.upsert({
        where: {
          assistantId_doctorId: {
            assistantId: assistantProfile.id,
            doctorId: data.doctorId,
          },
        },
        create: {
          assistantId: assistantProfile.id,
          doctorId: data.doctorId,
        },
        update: {},
      });
    }
  }

  async getInvitations() {
    return this.prisma.hospitalInvite.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async getRegisteredHospitals() {
    return this.prisma.hospital.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        admin: true,
      },
    });
  }

  async getJoinRequests() {
    return this.prisma.user.findMany({
      where: {
        role: UserRole.GUEST,
        status: UserStatus.PENDING_APPROVAL,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async approveRequest(
    adminWallet: string,
    data: { userId: string; role: UserRole; details: any },
  ) {
    console.log(`[ApproveRequest] Admin Wallet: ${adminWallet}`);

    let hospital = await this.prisma.hospital.findUnique({
      where: { adminWallet },
    });

    if (!hospital) {
      // Try searching case-insensitive if exact match failed
      hospital = await this.prisma.hospital.findFirst({
        where: {
          adminWallet: {
            equals: adminWallet,
            mode: 'insensitive',
          },
        },
      });
    }

    // Fallback: Find hospital via the User record's hospitalId
    if (!hospital && adminWallet) {
      const adminUser = await this.prisma.user.findFirst({
        where: {
          walletAddress: { equals: adminWallet, mode: 'insensitive' },
          role: UserRole.HOSPITAL_ADMIN,
        },
      });
      if (adminUser?.hospitalId) {
        hospital = await this.prisma.hospital.findUnique({
          where: { id: adminUser.hospitalId },
        });
        if (hospital && !hospital.adminWallet) {
          await this.prisma.hospital.update({
            where: { id: hospital.id },
            data: { adminWallet: adminWallet.toLowerCase() },
          });
        }
      }
    }

    if (!hospital) {
      console.error(
        `[ApproveRequest] Hospital not found for wallet: ${adminWallet}`,
      );
      throw new NotFoundException('Hospital not found');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: data.userId },
    });
    if (!user || user.status !== UserStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Invalid or non-pending user request');
    }

    if (data.role !== UserRole.DOCTOR && data.role !== UserRole.ASSISTANT) {
      throw new BadRequestException(
        'Users can only be approved as DOCTOR or ASSISTANT',
      );
    }

    // Map role to blockchain enum
    const roleToOnChain: Record<UserRole, number> = {
      [UserRole.SUPER_ADMIN]: 1,
      [UserRole.HOSPITAL_ADMIN]: 2,
      [UserRole.DOCTOR]: 3,
      [UserRole.PATIENT]: 4,
      [UserRole.IOT_DEVICE]: 5,
      [UserRole.ASSISTANT]: 6,
      [UserRole.GUEST]: 7,
    };

    return await this.prisma.$transaction(async (tx) => {
      // 1. Update User
      const updatedUser = await tx.user.update({
        where: { id: data.userId },
        data: {
          role: data.role,
          status: UserStatus.ACTIVE,
          hospitalId: hospital.id,
          name: data.details.name || user.name,
        },
      });

      // 2. Create Role-Specific Profile
      if (data.role === UserRole.DOCTOR) {
        await tx.doctor.create({
          data: {
            userId: user.id,
            name: data.details.name || user.name || 'Doctor',
            specialization: data.details.specialization || 'General',
            licenseNumber: data.details.licenseNumber || '',
            hospitalId: hospital.id,
          },
        });
      } else if (data.role === UserRole.ASSISTANT) {
        // Ensure Assistant Profile is created
        await tx.assistant.create({
          data: {
            userId: user.id,
            hospitalId: hospital.id,
          },
        });

        if (data.details.departmentId) {
          await tx.user.update({
            where: { id: user.id },
            data: { departmentId: parseInt(data.details.departmentId) },
          });
        }
      }

      // 3. ENQUEUE SYNC TASK (Outbox Pattern)
      if (user.walletAddress && hospital.adminWallet) {
        await tx.blockchainSyncTask.create({
          data: {
            taskType: 'USER_REGISTRATION',
            entityId: user.id,
            status: 'PENDING',
          },
        });
        this.logger.log(
          `Queued blockchain registration for approved user ${user.id}`,
        );
      }

      return updatedUser;
    });
  }
}
