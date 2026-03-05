import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { UserRole, UserStatus } from '@prisma/client';

@Injectable()
export class UserManagementService {
  private readonly logger = new Logger(UserManagementService.name);

  constructor(
    private prisma: PrismaService,
    private blockchain: BlockchainService,
  ) {}

  /**
   * Reassigns a user's role both on the blockchain and in the database.
   */
  async reassignRole(email: string, newRole: UserRole, extraDetails?: any) {
    this.logger.log(`Reassigning role for ${email} to ${newRole}`);

    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: { doctorProfile: true },
    });

    if (!user)
      throw new NotFoundException(`User with email ${email} not found`);
    if (!user.walletAddress)
      throw new BadRequestException(
        `User ${email} does not have a linked wallet address`,
      );

    const oldRole = user.role;
    if (oldRole === newRole) return user;

    // 1. Map Role to Blockchain Enum
    const roleToOnChain: Record<UserRole, number> = {
      [UserRole.SUPER_ADMIN]: 1,
      [UserRole.HOSPITAL_ADMIN]: 2,
      [UserRole.DOCTOR]: 3,
      [UserRole.PATIENT]: 4,
      [UserRole.IOT_DEVICE]: 5,
      [UserRole.ASSISTANT]: 6,
      [UserRole.GUEST]: 7,
    };

    // 2. Blockchain Update
    try {
      await this.blockchain.updateUserRoleOnChain(
        user.walletAddress,
        roleToOnChain[newRole],
      );
    } catch (error) {
      this.logger.error(`Blockchain role update failed: ${error.message}`);
      throw new BadRequestException('On-chain role update failed');
    }

    // 3. Database Update
    return await this.prisma.$transaction(async (tx) => {
      // Update User Role
      const updatedUser = await tx.user.update({
        where: { email: email.toLowerCase() },
        data: { role: newRole },
      });

      // Handle switching FROM Doctor
      if (oldRole === UserRole.DOCTOR) {
        await tx.doctor.updateMany({
          where: { userId: user.id },
          data: { isActive: false },
        });
      }

      // Handle switching TO Doctor
      if (newRole === UserRole.DOCTOR) {
        if (!extraDetails?.hospitalId) {
          throw new BadRequestException(
            'hospitalId is required when reassigning to DOCTOR',
          );
        }

        await tx.doctor.upsert({
          where: { userId: user.id },
          update: {
            isActive: true,
            specialization: extraDetails.specialization || 'General',
            hospitalId: extraDetails.hospitalId,
          },
          create: {
            userId: user.id,
            name: user.name || email,
            specialization: extraDetails.specialization || 'General',
            hospitalId: extraDetails.hospitalId,
          },
        });
      }

      return updatedUser;
    });
  }

  /**
   * Soft deletes a user and deactivates them on-chain.
   */
  async deactivateUser(email: string) {
    this.logger.log(`Deactivating user ${email}`);

    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!user)
      throw new NotFoundException(`User with email ${email} not found`);

    // 1. Blockchain Update (if wallet exists)
    if (user.walletAddress) {
      try {
        await this.blockchain.setUserActiveStatusOnChain(
          user.walletAddress,
          false,
        );
      } catch (error) {
        this.logger.error(`Blockchain deactivation failed: ${error.message}`);
        // We might continue anyway to sync DB, or throw depending on strategy
      }
    }

    // 2. Database Update
    return await this.prisma.user.update({
      where: { email: email.toLowerCase() },
      data: {
        isActive: false,
        status: UserStatus.INACTIVE,
      },
    });
  }
}
