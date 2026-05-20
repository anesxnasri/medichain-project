import {
  Injectable,
  NotFoundException,
  Logger,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { SyncStatus, UserRole, UserStatus, ClaimStatus } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { ethers } from 'ethers';
import * as crypto from 'crypto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private blockchain: BlockchainService,
    private jwtService: JwtService,
  ) { }

  async generateJwt(user: any) {
    const payload = {
      sub: user.id,
      id: user.id,
      email: user.email,
      role: user.role,
      walletAddress: user.walletAddress, // Always include the linked wallet if it exists
    };
    return this.jwtService.sign(payload);
  }

  /**
   * Generates a one-time nonce for SIWE login.
   */
  async generateNonce(): Promise<{ nonce: string }> {
    const nonce = crypto.randomBytes(16).toString('hex');
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    await this.prisma.nonce.create({
      data: {
        nonce,
        expiresAt,
      },
    });

    return { nonce };
  }

  /**
   * Verifies the signature from the frontend based on the given nonce.
   */
  async verifyWalletSignature(walletAddress: string, signature: string, nonce: string) {
    const normalizedWalletAddress = walletAddress.toLowerCase();

    // 1. Fetch nonce from db
    const nonceRecord = await this.prisma.nonce.findUnique({
      where: { nonce },
    });

    // 2. Validate nonce
    if (!nonceRecord) {
      throw new BadRequestException('Invalid nonce');
    }
    if (nonceRecord.used) {
      throw new BadRequestException('Nonce already used');
    }
    if (nonceRecord.expiresAt < new Date()) {
      throw new BadRequestException('Nonce expired');
    }

    // 3. Rebuild message
    const message = `Sign this message to authenticate. Nonce: ${nonce}`;

    // 4. Verify signature
    let recoveredAddress: string;
    try {
      recoveredAddress = ethers.verifyMessage(message, signature);
    } catch (e) {
      throw new BadRequestException('Signature verification failed');
    }

    if (recoveredAddress.toLowerCase() !== normalizedWalletAddress) {
      throw new BadRequestException('Invalid signature');
    }

    // 5. Mark nonce as used
    await this.prisma.nonce.update({
      where: { nonce },
      data: { used: true, walletAddress: normalizedWalletAddress },
    });

    // Valid
    return true;
  }

  /**
   * Securely links a wallet to an existing user account.
   */
  async linkWallet(userId: string, walletAddress: string, signature: string, nonce: string) {
    this.logger.log(`Linking wallet ${walletAddress} to user ${userId}`);

    // 1. Cryptographic Verification
    await this.verifySignature(walletAddress, nonce, signature);

    const normalizedWallet = walletAddress.toLowerCase();

    // 2. Uniqueness check
    const existingWalletOwner = await this.prisma.user.findUnique({
      where: { walletAddress: normalizedWallet },
    });

    if (existingWalletOwner) {
      if (existingWalletOwner.id === userId) {
        return existingWalletOwner; // Already linked
      }
      throw new BadRequestException('This wallet is already linked to another account.');
    }

    // 3. Update User
    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: {
        walletAddress: normalizedWallet,
        status: UserStatus.ACTIVE,
      },
      include: { hospital: true },
    });

    // 4. Enqueue Blockchain Sync
    await this.prisma.blockchainSyncTask.create({
      data: {
        taskType: 'USER_REGISTRATION',
        entityId: userId,
        status: 'PENDING',
      },
    });

    return updatedUser;
  }

  /**
   * Generates a unique cryptographic challenge for a wallet address.
   * Valid for 5 minutes.
   */
  async generateChallenge(address: string) {
    const nonce = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 mins

    await this.prisma.walletChallenge.create({
      data: {
        address: address.toLowerCase(),
        nonce,
        expiresAt,
      },
    });

    return { nonce, expiresAt };
  }

  /**
   * Verifies a signature against a previously generated nonce.
   * Prevents replay attacks by marking nonce as used.
   */
  async verifySignature(address: string, nonce: string, signature: string) {
    const normalizedAddress = address.toLowerCase();

    const challenge = await this.prisma.walletChallenge.findFirst({
      where: {
        address: normalizedAddress,
        nonce,
        used: false,
        expiresAt: { gt: new Date() },
      },
    });

    if (!challenge) {
      throw new BadRequestException('Invalid or expired challenge nonce.');
    }

    // Mark as used immediately to prevent replay
    await this.prisma.walletChallenge.update({
      where: { id: challenge.id },
      data: { used: true },
    });

    try {
      const message = `MediChain Login: ${nonce}`;
      const recoveredAddress = ethers.verifyMessage(message, signature);

      if (recoveredAddress.toLowerCase() !== normalizedAddress) {
        throw new BadRequestException('Invalid wallet signature.');
      }

      return true;
    } catch (error) {
      this.logger.error(`Signature verification failed: ${error.message}`);
      throw new BadRequestException('Cryptographical verification failed.');
    }
  }

  /**
   * Find a user by wallet address (case-insensitive).
   */
  async findByWallet(walletAddress: string) {
    return this.prisma.user.findFirst({
      where: {
        walletAddress: { equals: walletAddress.toLowerCase(), mode: 'insensitive' },
      },
      include: { hospital: true },
    });
  }

  /**
   * Lightweight session validation — finds or creates user by email, links wallet if needed.
   * No cryptographic signature required (used when Web3Auth already authenticated the user).
   */
  async validateSessionLight(email: string, walletAddress: string) {
    const normalizedEmail = email.toLowerCase();
    const normalizedWallet = walletAddress.toLowerCase();

    this.logger.log(`[Light Validate] email=${normalizedEmail} wallet=${normalizedWallet}`);

    let user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: normalizedEmail },
          { walletAddress: { equals: normalizedWallet, mode: 'insensitive' } },
        ],
      },
      include: { hospital: true },
    });

    // New user → create as GUEST
    if (!user) {
      this.logger.log(`[Light Validate] Creating new GUEST for ${normalizedEmail}`);
      user = await this.prisma.user.create({
        data: {
          email: normalizedEmail,
          walletAddress: normalizedWallet,
          role: UserRole.GUEST,
          status: UserStatus.PENDING_APPROVAL,
          name: normalizedEmail.split('@')[0],
        },
        include: { hospital: true },
      });
      return user;
    }

    // Existing user without wallet → link it
    if (!user.walletAddress) {
      this.logger.log(`[Light Validate] Linking wallet ${normalizedWallet} to user ${user.email}`);
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          walletAddress: normalizedWallet,
          status: user.status === UserStatus.PENDING_APPROVAL ? UserStatus.ACTIVE : user.status,
        },
        include: { hospital: true },
      });

      // Wallet identity is canonical on users.walletAddress

      // If this is a HOSPITAL_ADMIN, also bind wallet to the Hospital record
      if (user.role === UserRole.HOSPITAL_ADMIN && user.hospitalId) {
        await this.prisma.hospital.update({
          where: { id: user.hospitalId },
          data: { adminWallet: normalizedWallet, isActive: true },
        });
        this.logger.log(`[Light Validate] Linked adminWallet on hospital ${user.hospitalId}`);
      }

      // Enqueue blockchain registration (Outbox Pattern)
      if (user.role !== UserRole.GUEST) {
        await this.prisma.blockchainSyncTask.create({
          data: {
            taskType: 'USER_REGISTRATION',
            entityId: user.id,
            status: 'PENDING',
          },
        });
        this.logger.log(`[Light Validate] Enqueued blockchain sync for user ${user.id} (${user.role})`);
      }
    } else if (
      user.role === UserRole.HOSPITAL_ADMIN &&
      user.hospitalId
    ) {
      // Edge case: wallet already set on user, but hospital.adminWallet may still be null
      const hospital = await this.prisma.hospital.findUnique({
        where: { id: user.hospitalId },
      });
      if (hospital && !hospital.adminWallet) {
        await this.prisma.hospital.update({
          where: { id: user.hospitalId },
          data: { adminWallet: normalizedWallet, isActive: true },
        });
        this.logger.log(`[Light Validate] Back-filled adminWallet on hospital ${user.hospitalId}`);
      }
    }

    // Ensure blockchain sync exists for users who have a wallet but were never synced
    if (user.walletAddress && user.onChainStatus !== 'SYNCED' && user.role !== UserRole.GUEST) {
      const existingTask = await this.prisma.blockchainSyncTask.findFirst({
        where: {
          entityId: user.id,
          taskType: 'USER_REGISTRATION',
          status: { in: ['PENDING', 'PROCESSING'] },
        },
      });
      if (!existingTask) {
        await this.prisma.blockchainSyncTask.create({
          data: {
            taskType: 'USER_REGISTRATION',
            entityId: user.id,
            status: 'PENDING',
          },
        });
        this.logger.log(`[Light Validate] Recovery: Enqueued missing blockchain sync for user ${user.id}`);
      }
    }

    return user;
  }

  async validateWalletSession(walletAddress: string) {
    const normalizedWallet = walletAddress.toLowerCase();
    this.logger.log(`[Wallet Validate] wallet=${normalizedWallet}`);

    let user = await this.prisma.user.findFirst({
      where: {
        walletAddress: { equals: normalizedWallet, mode: 'insensitive' },
      },
      include: { hospital: true },
    });

    if (!user) {
      const fallbackEmail = `${normalizedWallet.slice(2, 10)}@guest.medichain.local`;
      user = await this.prisma.user.create({
        data: {
          email: fallbackEmail,
          walletAddress: normalizedWallet,
          role: UserRole.GUEST,
          status: UserStatus.PENDING_APPROVAL,
          name: normalizedWallet,
        },
        include: { hospital: true },
      });
      this.logger.warn(`[Wallet Validate] Created fallback guest for wallet=${normalizedWallet}`);
    }

    return user;
  }

  async validateUser(email: string, walletAddress: string, signature: string, nonce: string) {
    this.logger.log(`Validating user: ${email} with wallet: ${walletAddress}`);

    if (!signature || !nonce) {
      throw new BadRequestException('Cryptographic signature and nonce are required for verification.');
    }

    await this.verifySignature(walletAddress, nonce, signature);

    const normalizedEmail = email.toLowerCase();
    const normalizedWallet = walletAddress.toLowerCase();

    let user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: normalizedEmail },
          { walletAddress: { equals: normalizedWallet, mode: 'insensitive' } },
        ],
      },
      include: { hospital: true },
    });

    // 1. New User Creation (GUEST)
    if (!user) {
      this.logger.log(`Creating GUEST account for ${normalizedEmail}`);

      // Even for Guest creation, we should verify the wallet if provided
      if (signature && nonce) {
        await this.verifySignature(walletAddress, nonce, signature);
      }

      try {
        user = await this.prisma.user.create({
          data: {
            email: normalizedEmail,
            walletAddress: normalizedWallet,
            role: UserRole.GUEST,
            status: UserStatus.PENDING_APPROVAL,
            name: normalizedEmail.split('@')[0],
          },
          include: { hospital: true },
        });
        return user;
      } catch (error) {
        this.logger.error(`Failed to create user: ${error.message}`);
        throw new BadRequestException('User already linked to another wallet.');
      }
    }

    // 2. Security Check: Block wallet spoofing/reassignment
    if (
      user.walletAddress &&
      user.walletAddress.toLowerCase() !== normalizedWallet
    ) {
      this.logger.error(
        `Wallet Spoofing attempt: ${normalizedEmail} tried connecting with ${normalizedWallet} but is bound to ${user.walletAddress}`,
      );
      throw new ForbiddenException(
        'This account is permanently bound to a different wallet.',
      );
    }

    // 3. Claim Flow: User exists but walletAddress is NULL
    if (!user.walletAddress) {
      if (!signature || !nonce) {
        throw new BadRequestException(
          'Signature and nonce are required to claim this account.',
        );
      }

      await this.verifySignature(walletAddress, nonce, signature);

      this.logger.log(
        `User ${email} claiming with wallet: ${normalizedWallet}`,
      );

      try {
        const userId = user.id;
        const userRole = user.role;
        const hospitalId = user.hospitalId;

        user = await this.prisma.$transaction(async (tx) => {
          const updatedUser = await tx.user.update({
            where: { id: userId },
            data: {
              walletAddress: normalizedWallet,
              status: UserStatus.ACTIVE,
              isClaimed: true,
            },
            include: { hospital: true },
          });

          // Wallet identity is canonical on users.walletAddress

          if (userRole === UserRole.HOSPITAL_ADMIN && hospitalId) {
            await tx.hospital.update({
              where: { id: hospitalId },
              data: { isActive: true, adminWallet: normalizedWallet },
            });
          }

          // Enqueue blockchain sync (Outbox Pattern)
          await tx.blockchainSyncTask.create({
            data: {
              taskType: 'USER_REGISTRATION',
              entityId: userId,
              status: 'PENDING',
            },
          });

          return updatedUser;
        });
      } catch (error) {
        this.logger.error(`Claim failed: ${error.message}`);
        throw new BadRequestException('Claim failed. Wallet might be in use.');
      }
    } else {
      // 4. Regular Login: Wallet already bound
      // We SHOULD still verify signature for every login to be safe!
      if (signature && nonce) {
        await this.verifySignature(walletAddress, nonce, signature);
      }
    }

    return user;
  }

  async storePendingCredentials(
    idHash: string,
    fullName: string,
    encryptedPrivateKey: string,
  ) {
    return this.prisma.pendingPatient.upsert({
      where: { idHash },
      update: { encryptedPrivateKey, fullName },
      create: { idHash, fullName, encryptedPrivateKey },
    });
  }

  async getPendingCredentials(idHash: string) {
    const pending = await this.prisma.pendingPatient.findUnique({
      where: { idHash },
    });
    if (!pending) throw new NotFoundException('No pending registration found');
    return pending;
  }

  async deletePendingCredentials(idHash: string) {
    return this.prisma.pendingPatient.delete({ where: { idHash } });
  }

  async updatePublicKey(userId: string, publicKey: string) {
    if (!userId) throw new BadRequestException('User ID required');
    // FIX 2: Write to both masterKey (canonical) and publicKey (legacy)
    return this.prisma.user.update({
      where: { id: userId },
      data: { masterKey: publicKey, publicKey },
    });
  }

  /**
   * FIX 2: Securely get patient AES master key.
   * Logic: 
   * - If requester is the patient himself -> ALLOW
   * - If requester is the primary doctor -> ALLOW
   * - If patient is UNCLAIMED -> Doctor access is IMPLICIT
   * - Otherwise -> FORBIDDEN
   */
  async getPatientMasterKey(requesterId: string, patientProfileId: string): Promise<string | null> {
    // 1. Resolve patient profile by canonical identifier.
    const profile = await this.prisma.patientProfile.findUnique({
      where: { id: patientProfileId },
    });

    if (!profile) throw new NotFoundException('Patient profile not found');

    const patientLinkedUserId = profile.userId;

    // 2. Authorization Check
    const isSelf = patientLinkedUserId && requesterId === patientLinkedUserId;
    const doctor = await this.prisma.doctor.findUnique({
      where: { userId: requesterId },
    });

    const isPrimaryDoctor = doctor && profile.primaryDoctorId === doctor.id;

    if (!isSelf && !isPrimaryDoctor) {
      // For UNCLAIMED patients, we allow any authenticated doctor in the system 
      // as part of the custodial model (Emergency/Admission context)
      if (profile.claimStatus === ClaimStatus.UNCLAIMED && doctor) {
        this.logger.log(`Granting implicit SYSTEM access for unclaimed patient ${profile.id} to doctor ${doctor.id}`);
      } else {
        throw new ForbiddenException('Unauthorized access to patient cryptographic data.');
      }
    }

    // 3. Retrieval - Unclaimed (Escrowed) vs Claimed (User-Owned)
    if (profile.claimStatus === ClaimStatus.UNCLAIMED) {
      if (!profile.masterKeyEncrypted) return null;

      try {
        const systemSecret = process.env.SYSTEM_SECRET || 'medichain-default-secret-change-me-12345';
        const encryptedData = JSON.parse(profile.masterKeyEncrypted);
        const decipher = crypto.createDecipheriv(
          'aes-256-gcm',
          crypto.scryptSync(systemSecret, 'salt-v1', 32),
          Buffer.from(encryptedData.iv, 'hex'),
        );
        decipher.setAuthTag(Buffer.from(encryptedData.tag, 'hex'));

        const rawKey = Buffer.concat([
          decipher.update(Buffer.from(encryptedData.content, 'hex')),
          decipher.final(),
        ]).toString('utf8');

        return rawKey;
      } catch (err) {
        this.logger.error('Failed to decrypt escrowed master key:', err);
        return null;
      }
    }

    // 4. Claimed Path (Traditional)
    if (!patientLinkedUserId) {
      return null;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: patientLinkedUserId },
      select: { masterKey: true, publicKey: true },
    });

    return user?.masterKey || user?.publicKey || null;
  }

  async ensureUserOnChain(userId: string) {
    const checkpoints: Array<{
      key: string;
      ok: boolean;
      message: string;
      timestamp: string;
    }> = [];

    const checkpoint = (key: string, ok: boolean, message: string) => {
      checkpoints.push({
        key,
        ok,
        message,
        timestamp: new Date().toISOString(),
      });

      const prefix = ok ? '[ONCHAIN-CHECKPOINT]' : '[ONCHAIN-CHECKPOINT-FAILED]';
      this.logger.log(`${prefix} ${key} user=${userId} :: ${message}`);
    };

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { hospital: true },
    });

    if (!user) {
      checkpoint('load-user', false, 'User not found');
      throw new NotFoundException('User not found');
    }
    checkpoint('load-user', true, `role=${user.role}`);

    if (user.role === UserRole.GUEST) {
      checkpoint('skip-guest', true, 'Guest users are not registered on-chain');
      return {
        success: true,
        skipped: true,
        reason: 'GUEST_USER',
        checkpoints,
      };
    }

    if (!user.walletAddress) {
      checkpoint('validate-wallet', false, 'Missing walletAddress on user');
      throw new BadRequestException('Wallet address missing. Please login again.');
    }
    checkpoint('validate-wallet', true, user.walletAddress);

    const alreadyRegistered = await this.blockchain.isUserRegistered(
      user.walletAddress,
    );
    if (alreadyRegistered) {
      checkpoint('check-chain', true, 'User already registered on-chain');
      await this.prisma.user.update({
        where: { id: userId },
        data: { onChainStatus: SyncStatus.SYNCED },
      });
      checkpoint('update-db-status', true, 'onChainStatus set to SYNCED');

      return {
        success: true,
        alreadyRegistered: true,
        walletAddress: user.walletAddress,
        checkpoints,
      };
    }

    checkpoint('check-chain', true, 'Not registered yet; triggering relayer flow');

    const roleId = this.mapRoleToNumber(user.role);
    await this.prisma.user.update({
      where: { id: userId },
      data: { onChainStatus: SyncStatus.PROCESSING },
    });
    checkpoint('update-db-status', true, 'onChainStatus set to PROCESSING');

    const queueResult = await this.blockchain.registerUserOnChain(
      user.walletAddress,
      roleId,
      user.hospital?.adminWallet || '',
    );
    checkpoint(
      'queue-relayer-tx',
      true,
      `queued=${Boolean(queueResult?.queued)} txId=${queueResult?.transactionId || 'N/A'}`,
    );

    const maxAttempts = 12;
    const delayMs = 2500;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const synced = await this.blockchain.isUserRegistered(user.walletAddress);
      if (synced) {
        checkpoint('confirm-chain', true, `Confirmed on-chain at attempt ${attempt}/${maxAttempts}`);

        await this.prisma.user.update({
          where: { id: userId },
          data: { onChainStatus: SyncStatus.SYNCED },
        });
        checkpoint('finalize-db-status', true, 'onChainStatus set to SYNCED');

        return {
          success: true,
          registered: true,
          walletAddress: user.walletAddress,
          transactionId: queueResult?.transactionId,
          checkpoints,
        };
      }

      checkpoint('confirm-chain', true, `Pending confirmation ${attempt}/${maxAttempts}`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    checkpoint('confirm-chain-timeout', false, 'Still pending confirmation');
    return {
      success: false,
      pending: true,
      message: 'On-chain registration is still processing.',
      transactionId: queueResult?.transactionId,
      checkpoints,
    };
  }

  async getPatientPublicKey(doctorUserId: string, patientProfileId: string) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { userId: doctorUserId },
    });
    if (!doctor) throw new ForbiddenException('Unauthorized');

    const profile = await this.prisma.patientProfile.findUnique({
      where: { id: patientProfileId },
      include: {
        user: { select: { id: true, masterKey: true, publicKey: true, walletAddress: true } },
      },
    });

    if (!profile) throw new NotFoundException('Patient not found');

    // Implicit access for unclaimed, check primary for claimed
    if (profile.claimStatus !== ClaimStatus.UNCLAIMED && profile.primaryDoctorId !== doctor.id) {
      throw new ForbiddenException('Not assigned');
    }

    // Resolve key (escrowed vs user)
    const resolvedKey = await this.getPatientMasterKey(doctorUserId, profile.id);

    return {
      userId: profile.userId || undefined,
      profileId: profile.id,
      publicKey: resolvedKey,   // kept for frontend backward compat
      masterKey: resolvedKey,   // new canonical field name
      walletAddress: profile.user?.walletAddress || null,
      claimStatus: profile.claimStatus,
    };
  }

  mapRoleToNumber(role: string): number {
    switch (role) {
      case 'SUPER_ADMIN':
        return 1;
      case 'HOSPITAL_ADMIN':
        return 2;
      case 'DOCTOR':
        return 3;
      case 'PATIENT':
        return 4;
      case 'IOT_DEVICE':
        return 5;
      case 'ASSISTANT':
        return 6;
      case 'GUEST':
        return 7;
      default:
        return 0;
    }
  }
}
