import { Injectable, NotFoundException, Logger, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRecordDto } from './dto/create-record.dto';
import { RelayerService } from '../relayer/relayer.service';
import { ethers } from 'ethers';
import MedicalRecordsABI from '../blockchain/abis/MedicalRecords.json';
import DeployedAddresses from '../blockchain/deployed-addresses.json';
import { RecordStatus } from '@prisma/client';

@Injectable()
export class RecordsService {
  private readonly logger = new Logger(RecordsService.name);

  constructor(
    private prisma: PrismaService,
    private relayerService: RelayerService,
  ) { }

  async findByPatientProfileId(patientProfileId: string) {
    return this.prisma.recordMetadata.findMany({
      where: {
        patientProfileId,
      },
      include: {
        accessKeys: true,
      },
      orderBy: { visitDate: 'desc' },
    });
  }

  async findByDoctor(doctorId: string) {
    return this.prisma.recordMetadata.findMany({
      where: { doctorId },
      include: {
        accessKeys: true,
      },
      orderBy: { visitDate: 'desc' },
    });
  }

  async findAll(userId: string) {
    // Query records linked to this user via RecordAccess
    const records = await this.prisma.recordMetadata.findMany({
      where: {
        accessKeys: {
          some: {
            userId: userId,
          },
        },
      },
      include: {
        doctor: {
          select: { name: true, specialization: true },
        },
        accessKeys: {
          where: { userId: userId },
          select: { encryptedKey: true },
        },
      },
      orderBy: {
        visitDate: 'desc',
      },
    });

    return records.map((record) => ({
      id: record.id,
      ipfsCid: record.ipfsCid,
      encryptionHash: record.encryptionHash,
      doctorName: record.doctorName || record.doctor?.name,
      specialization: record.specialization || record.doctor?.specialization,
      visitDate: record.visitDate,
      metadata: record.metadata,
      myEncryptedKey: record.accessKeys?.[0]?.encryptedKey,
      status: record.status,
      transactionError: record.transactionError,
      recordHash: record.recordHash,
    }));
  }

  async deleteRecord(recordHash: string, patientProfileId: string) {
    const record = await this.prisma.recordMetadata.findUnique({
      where: { recordHash },
    });

    if (!record) throw new NotFoundException('Record not found');

    // Check ownership by canonical profile id only.
    const isOwner = record.patientProfileId === patientProfileId;

    if (!isOwner) {
      throw new NotFoundException('Unauthorized or record not found');
    }

    return this.prisma.recordMetadata.delete({
      where: { recordHash },
    });
  }

  async createRecord(user: any, dto: CreateRecordDto) {
    if (!dto.patientProfileId) {
      throw new BadRequestException('patientProfileId is required');
    }

    const doctorUserId = user.id;

    const doctor = await this.prisma.doctor.findUnique({
      where: { userId: doctorUserId },
      include: { user: true },
    });

    if (!doctor) {
      throw new NotFoundException('Doctor profile not found');
    }

    // Ensure patientProfileId is valid
    const patientProfile = await this.prisma.patientProfile.findUnique({
      where: { id: dto.patientProfileId },
    });

    if (!patientProfile) {
      throw new NotFoundException('Patient profile not found');
    }

    // 1. IMPROVED: Optimistic Saving
    // Save to DB immediately with status PENDING_ON_CHAIN
    // We do *not* set recordHash (txHash) yet, as it's not generated.
    // We store the 'proof of intent' (signature, nonce) in metadata just in case.

    const metadataWithContext = {
      ...(dto.metadata || {}),
      offlineContext: {
        signature: dto.signature,
        nonce: dto.nonce,
        recordId: dto.recordId, // The UUID intended for the contract
      },
    };

    const isUnclaimed = patientProfile.claimStatus === 'UNCLAIMED';

    // 2. Main Record Creation with Nested Access Keys
    const newRecord = await this.prisma.recordMetadata.create({
      data: {
        ipfsCid: dto.ipfsCid,
        encryptionHash: dto.encryptionHash,
        recordHash: null,
        status: RecordStatus.PENDING_ON_CHAIN,
        metadata: metadataWithContext,
        doctorName: doctor.name,
        specialization: doctor.specialization,
        visitDate: dto.metadata?.visitDate
          ? new Date(dto.metadata.visitDate)
          : new Date(),
        diagnosis: dto.metadata?.diagnosis || '',
        patientProfile: { connect: { id: patientProfile.id } },
        doctor: { connect: { id: doctor.id } },
        // Enforce RecordAccess population
        accessKeys: {
          create: dto.accessKeys.map((key) => ({
            userId: key.userId,
            encryptedKey: key.encryptedKey,
          })),
        },
        // Audit log initialization
        auditLogs: {
          create: {
            actorUserId: doctorUserId,
            doctorUserId: doctorUserId,
            patientProfileId: patientProfile.id,
            actorWallet: doctor.user?.walletAddress || 'SYSTEM',
            action: 'CREATE',
            accessType: isUnclaimed ? 'SYSTEM' : 'USER',
            reason: 'Medical record creation',
          },
        },
      },
      include: {
        accessKeys: true,
        auditLogs: true,
      },
    });

    this.logger.log(`Created PENDING record ${newRecord.id}. Triggering background sync...`);

    // 2. Background Sync: ensure the relayer accepted the transaction into the queue
    let syncResult: any = null;
    try {
      syncResult = await this.processBlockchainSync(newRecord.id, doctor, dto);
    } catch (syncErr) {
      this.logger.error(`Failed to enqueue blockchain sync for ${newRecord.id}: ${syncErr.message}`);
      throw syncErr;
    }

    return { record: newRecord, sync: syncResult };
  }

  /**
   * Cross-checks a record's CID between DB and Blockchain
   */
  async verifyIntegrity(recordDbId: string) {
    const record = await this.prisma.recordMetadata.findUnique({
      where: { id: recordDbId },
    });
    if (!record || !record.recordHash) {
      return { status: 'NOT_FOUND_OR_PENDING', matches: false };
    }

    try {
      const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
      const contract = new ethers.Contract(
        (DeployedAddresses as any).medicalRecords,
        MedicalRecordsABI.abi,
        provider,
      );

      const metadata = record.metadata as any;
      if (!metadata || !metadata.recordId) {
        return { status: 'MISSING_CHAIN_ID', matches: false };
      }

      const [onChainCid, _] = await contract.medicalRecords(metadata.recordId);

      const matches = record.ipfsCid === onChainCid;
      return {
        dbCid: record.ipfsCid,
        onChainCid: onChainCid,
        matches: matches,
        status: matches ? 'INTEGRITY_VERIFIED' : 'INTEGRITY_VIOLATED',
      };
    } catch (err) {
      this.logger.error(`Integrity check failed: ${err.message}`);
      return { status: 'ERROR', matches: false };
    }
  }

  /**
   * Handles the Relayer interaction and updates the DB status logic.
   */
  private async processBlockchainSync(
    recordDbId: string,
    doctor: any,
    dto: CreateRecordDto,
  ) {
    const normalizedPatientProfileIdHash =
      dto.patientProfileIdHash || dto.patientIdHash;
    const hashSource = dto.patientProfileIdHash
      ? 'patientProfileIdHash'
      : dto.patientIdHash
        ? 'patientIdHash'
        : null;

    if (!dto.signature || !dto.recordId || !normalizedPatientProfileIdHash) {
      this.logger.warn(
        '[SYNC SKIPPED] ' +
        JSON.stringify({
          event: 'SYNC_SKIPPED',
          reason: 'Missing required blockchain payload fields',
          recordDbId,
          details: {
            signaturePresent: !!dto.signature,
            recordIdPresent: !!dto.recordId,
            normalizedPatientProfileIdHashPresent:
              !!normalizedPatientProfileIdHash,
          },
        }),
      );
      return;
    }

    this.logger.log(
      '[SYNC START] ' +
      JSON.stringify({
        event: 'SYNC_START',
        recordDbId,
        recordId: dto.recordId,
        normalizedPatientProfileIdHash,
      }),
    );

    this.logger.log(
      `Background Sync: Processing gasless transaction for doctor ${doctor.user?.walletAddress}`,
    );

    const syncDoctorUserId = doctor.user?.id || null;
    const syncDoctorWalletAddress = doctor.user?.walletAddress || null;
    const syncPatientProfileId = dto.patientProfileId || null;

    try {
      // 1. Prepare Request Data
      const iface = new ethers.Interface(MedicalRecordsABI.abi);
      const data = iface.encodeFunctionData('createMedicalRecord', [
        dto.recordId,
        normalizedPatientProfileIdHash,
        dto.ipfsCid,
        dto.encryptionHash,
      ]);

      const forwardRequest = {
        from: ethers.getAddress(
          doctor.user?.walletAddress || '',
        ),
        to: ethers.getAddress(
          (DeployedAddresses as any).medicalRecords ||
          (DeployedAddresses as any)['MedicalRecords'],
        ),
        value: 0n,
        gas: 500000n,
        deadline: Number(dto.deadline) || Math.floor(Date.now() / 1000) + 3600,
        data: data,
        signature: dto.signature,
        nonce: dto.nonce ? BigInt(dto.nonce) : undefined,
      };

      this.logger.log(
        '[NONCE TRACE] ' + JSON.stringify({
          userId: syncDoctorUserId,
          walletAddress: syncDoctorWalletAddress,
          signedNonce: dto.nonce || null,
          relayerNonce: null,
          txHash: null,
          retryCount: 0,
          patientProfileId: syncPatientProfileId,
        }),
      );

      this.logger.log(
        '[TX BUILD] ' + JSON.stringify({
          userId: syncDoctorUserId,
          walletAddress: syncDoctorWalletAddress,
          patientProfileId: syncPatientProfileId,
          signedNonce: dto.nonce || null,
        }),
      );

      this.logger.log(
        `[DEBUG] ForwardRequest: ${JSON.stringify(forwardRequest, (key, value) => (typeof value === 'bigint' ? value.toString() : value))}`,
      );

      // 2. Relay
      // Use enqueueForwardRequest so caller sees a deterministic "sync started" result
      const relayResult = await this.relayerService.enqueueForwardRequest(forwardRequest, recordDbId);

      if (relayResult && relayResult.success) {
        this.logger.log(`➡️ [BLOCKCHAIN SYNC] record ${recordDbId} queued to relayer tx=${relayResult.txId}`);
      }

      // Return the relayer's acceptance result so callers can report queue status
      return relayResult;
    } catch (relayError) {
      this.logger.error(`❌ Sync Failed for ${recordDbId}: ${relayError.message}`);

      // 4. Update DB to SYNC_FAILED
      await this.prisma.recordMetadata.update({
        where: { id: recordDbId },
        data: {
          status: RecordStatus.SYNC_FAILED,
          transactionError: relayError.message,
        },
      });

      // Re-throw so callers (e.g., createRecord) can surface the failure immediately
      throw relayError;
    }
  }
}
