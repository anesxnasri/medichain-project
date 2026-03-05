import { Injectable, NotFoundException, Logger } from '@nestjs/common';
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
  ) {}

  async findByPatientId(patientId: string) {
    return this.prisma.recordMetadata.findMany({
      where: { patientId },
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

  async deleteRecord(recordHash: string, patientId: string) {
    const record = await this.prisma.recordMetadata.findUnique({
      where: { recordHash },
    });

    if (!record || record.patientId !== patientId) {
      throw new NotFoundException('Unauthorized or record not found');
    }

    return this.prisma.recordMetadata.delete({
      where: { recordHash },
    });
  }

  async createRecord(user: any, dto: CreateRecordDto) {
    console.log('User in createRecord:', user);

    if (!user || !user.id) {
      throw new NotFoundException(
        'Doctor ID missing from context (User ID invalid)',
      );
    }

    const doctorUserId = user.id;

    const doctor = await this.prisma.doctor.findUnique({
      where: { userId: doctorUserId },
      include: { user: true },
    });

    if (!doctor) {
      throw new NotFoundException('Doctor profile not found');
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

    const newRecord = await this.prisma.recordMetadata.create({
      data: {
        ipfsCid: dto.ipfsCid,
        encryptionHash: dto.encryptionHash,
        recordHash: null, // Will be updated to TX hash on success
        status: RecordStatus.PENDING_ON_CHAIN,
        metadata: metadataWithContext,
        doctorName: doctor.name,
        specialization: doctor.specialization,
        visitDate: dto.metadata?.visitDate
          ? new Date(dto.metadata.visitDate)
          : new Date(),
        diagnosis: dto.metadata?.diagnosis || '',
        patient: { connect: { id: dto.patientId } },
        doctor: { connect: { id: doctor.id } },
        accessKeys: {
          create: dto.accessKeys
            .filter((key) => key.userId) // Prevent undefined connect error
            .map((key) => ({
              user: { connect: { id: key.userId } },
              encryptedKey: key.encryptedKey, // Now the AES key encrypted with the patient's public key
            })),
        },
      },
      include: {
        accessKeys: true,
      },
    });

    this.logger.log(
      `Created PENDING record ${newRecord.id}. Triggering background sync...`,
    );

    // 2. Background Sync (Fire & Forget)
    // We do not await this, so the Frontend gets the 200 OK immediately.
    this.processBlockchainSync(newRecord.id, doctor, dto).catch((err) => {
      this.logger.error(
        `Failed to trigger background sync for ${newRecord.id}`,
        err.stack,
      );
    });

    return newRecord;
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
    if (!dto.signature || !dto.recordId || !dto.patientIdHash) {
      this.logger.warn(
        `Skipping blockchain sync for ${recordDbId}: Missing signature/recordId`,
      );
      return;
    }

    this.logger.log(
      `Background Sync: Processing gasless transaction for doctor ${doctor.user?.walletAddress}`,
    );

    try {
      // 1. Prepare Request Data
      const iface = new ethers.Interface(MedicalRecordsABI.abi);
      const data = iface.encodeFunctionData('createMedicalRecord', [
        dto.recordId,
        dto.patientIdHash,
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
      };

      this.logger.log(
        `[DEBUG] ForwardRequest: ${JSON.stringify(forwardRequest, (key, value) => (typeof value === 'bigint' ? value.toString() : value))}`,
      );

      // 2. Relay
      const relayResult =
        await this.relayerService.relayTransaction(forwardRequest);

      if (relayResult.success) {
        this.logger.log(
          `✅ Sync Success for ${recordDbId}. Tx: ${relayResult.txHash}`,
        );

        // 3. Update DB to ON_CHAIN
        await this.prisma.recordMetadata.update({
          where: { id: recordDbId },
          data: {
            status: RecordStatus.ON_CHAIN,
            recordHash: relayResult.txHash, // Save the actual Transaction Hash
            transactionError: null,
          },
        });
      }
    } catch (relayError) {
      this.logger.error(
        `❌ Sync Failed for ${recordDbId}: ${relayError.message}`,
      );

      // 4. Update DB to SYNC_FAILED
      await this.prisma.recordMetadata.update({
        where: { id: recordDbId },
        data: {
          status: RecordStatus.SYNC_FAILED,
          transactionError: relayError.message,
        },
      });
    }
  }
}
