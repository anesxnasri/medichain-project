import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { ethers } from 'ethers';
import { PrismaService } from '../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import * as UserRegistryABI from './abis/UserRegistry.json';
import * as MedicalRecordsABI from './abis/MedicalRecords.json';
import * as DeployedAddresses from './deployed-addresses.json';
import { UserRole, UserStatus } from '@prisma/client';

@Injectable()
export class BlockchainIndexerService implements OnModuleInit {
  private readonly logger = new Logger(BlockchainIndexerService.name);
  private provider: ethers.JsonRpcProvider;
  private userRegistryContract: ethers.Contract;
  private medicalRecordsContract: ethers.Contract;

  private readonly DEPLOYMENT_BLOCK = 10245000;
  private readonly MAX_BATCH_SIZE = 5000; // Limits block range for RPC efficiency
  private lastProcessedBlock: number = 0;
  private isIndexing: boolean = false;

  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
  ) {
    const rpcUrl =
      this.configService.get<string>('RPC_URL') || 'http://localhost:8545';
    this.provider = new ethers.JsonRpcProvider(rpcUrl);

    this.userRegistryContract = new ethers.Contract(
      DeployedAddresses.userRegistry,
      UserRegistryABI.abi,
      this.provider,
    );

    this.medicalRecordsContract = new ethers.Contract(
      DeployedAddresses.medicalRecords,
      MedicalRecordsABI.abi,
      this.provider,
    );
  }

  async onModuleInit() {
    this.logger.log('🚀 Starting Smart Blockchain Indexer...');

    try {
      // 0. Persistence Header: Try fetching the last saved state from DB
      const dbConfig = await this.prisma.blockchainConfig.findUnique({
        where: { id: 'singleton' },
      });

      const currentBlock = await this.provider.getBlockNumber();
      this.logger.log(`Current block height: ${currentBlock}`);

      // 1. Smart Start: Use DB, deployment block, or config
      let startBlock =
        dbConfig?.lastProcessedBlock ||
        this.configService.get<number>('blockchain.startBlock') ||
        this.DEPLOYMENT_BLOCK;

      // Local node reset detection (Hardhat resets back to block 0)
      if (currentBlock < startBlock) {
        this.logger.warn(
          `Detected Blockchain Reset. Current block ${currentBlock} < Saved block ${startBlock}. Resetting Indexer to 0.`,
        );
        startBlock = 0;
        await this.prisma.blockchainConfig.upsert({
          where: { id: 'singleton' },
          update: { lastProcessedBlock: 0 },
          create: { id: 'singleton', lastProcessedBlock: 0 },
        });
      }

      this.lastProcessedBlock = startBlock;
      this.logger.log(`Indexing will start from block: ${this.lastProcessedBlock}`);

      // Initial sync to catch everything from the beginning
      await this.processBlocks(currentBlock);

      // Listen for new blocks
      this.provider.on('block', async (blockNumber: number) => {
        this.logger.debug(`New block event: ${blockNumber}`);
        await this.processBlocks(blockNumber);
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to initialize indexer: ${message}`);
    }
  }

  private async processBlocks(toBlock: number) {
    if (this.isIndexing) return;
    this.isIndexing = true;

    try {
      let fromBlock = this.lastProcessedBlock + 1;

      // 2. Efficient Batching: Process blocks in manageable chunks
      while (fromBlock <= toBlock) {
        const currentChunkToBlock = Math.min(
          fromBlock + this.MAX_BATCH_SIZE - 1,
          toBlock,
        );

        this.logger.log(
          `📊 Indexing Progress: ${fromBlock} -> ${currentChunkToBlock} (Target: ${toBlock})`,
        );

        // 3. Address Filtering: These methods use contract instances which
        // implicitly filter by contract address (this.contractAddress)
        await this.indexUserEvents(fromBlock, currentChunkToBlock);
        await this.indexMedicalRecordEvents(fromBlock, currentChunkToBlock);

        // Update persistence in DB
        await this.prisma.blockchainConfig.upsert({
          where: { id: 'singleton' },
          update: { lastProcessedBlock: currentChunkToBlock },
          create: { id: 'singleton', lastProcessedBlock: currentChunkToBlock },
        });

        this.lastProcessedBlock = currentChunkToBlock;
        fromBlock = currentChunkToBlock + 1;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`❌ Error during block processing: ${message}`);
    } finally {
      this.isIndexing = false;
    }
  }

  private async indexUserEvents(fromBlock: number, toBlock: number) {
    // HospitalRegistered
    const hospitalLogs = await this.userRegistryContract.queryFilter(
      'HospitalRegistered',
      fromBlock,
      toBlock,
    );

    for (const log of hospitalLogs) {
      if ('args' in log) {
        const [hospitalAddress, adminAddress, name, location, timestamp] =
          log.args;
        await this.handleHospitalRegistered(adminAddress, name, location);
      }
    }

    // UserRegistered
    const userLogs = await this.userRegistryContract.queryFilter(
      'UserRegistered',
      fromBlock,
      toBlock,
    );

    for (const log of userLogs) {
      if ('args' in log) {
        const [
          userAddress,
          roleEnum,
          hospitalAdmin,
          profileIpfsHash,
          timestamp,
        ] = log.args;
        await this.handleUserRegistered(userAddress, roleEnum, hospitalAdmin);
      }
    }
  }

  private async handleHospitalRegistered(
    adminAddress: string,
    name: string,
    location: string,
  ) {
    this.logger.log(`🏥 Indexing Hospital: ${name} (admin: ${adminAddress})`);
    try {
      // 1. Upsert the admin user by wallet address (always unique on-chain)
      await this.prisma.user.upsert({
        where: { walletAddress: adminAddress },
        update: {
          role: UserRole.HOSPITAL_ADMIN,
          status: UserStatus.ACTIVE,
          isActive: true,
        },
        create: {
          walletAddress: adminAddress,
          role: UserRole.HOSPITAL_ADMIN,
          status: UserStatus.ACTIVE,
          isActive: true,
          name: name,
        },
      });

      // 2. Check if a hospital already exists for this admin wallet
      const existingByWallet = await this.prisma.hospital.findUnique({
        where: { adminWallet: adminAddress },
      });

      if (existingByWallet) {
        // Hospital already indexed for this admin — update it
        await this.prisma.hospital.update({
          where: { adminWallet: adminAddress },
          data: { name, location, isActive: true },
        });
        this.logger.log(
          `🏥 Updated existing hospital ${existingByWallet.id} for admin ${adminAddress}`,
        );
      } else {
        // 3. Check if a hospital was pre-created (e.g., via invite) with this name
        //    but no adminWallet yet — claim it
        const existingByName = await this.prisma.hospital.findFirst({
          where: { name, adminWallet: null },
        });

        if (existingByName) {
          await this.prisma.hospital.update({
            where: { id: existingByName.id },
            data: { adminWallet: adminAddress, location, isActive: true },
          });
          this.logger.log(
            `🏥 Claimed pre-existing hospital "${name}" (${existingByName.id}) for admin ${adminAddress}`,
          );
        } else {
          // 4. Create a new hospital record
          await this.prisma.hospital.create({
            data: { name, location, adminWallet: adminAddress, isActive: true },
          });
          this.logger.log(
            `🏥 Created new hospital "${name}" for admin ${adminAddress}`,
          );
        }
      }

      // 5. Link the user to the hospital
      const hospital = await this.prisma.hospital.findUnique({
        where: { adminWallet: adminAddress },
      });
      if (hospital) {
        await this.prisma.user.update({
          where: { walletAddress: adminAddress },
          data: { hospitalId: hospital.id },
        });
      }
    } catch (error) {
      const err = error as { code?: string; message?: string };
      // Handle duplicate key errors gracefully (idempotent on re-index)
      if (err.code === 'P2002') {
        this.logger.warn(
          `⚠️ Duplicate constraint during hospital indexing for "${name}" (admin: ${adminAddress}). Skipping — likely duplicate event.`,
        );
      } else {
        this.logger.error(
          `❌ Error handling HospitalRegistered: ${err.message ?? String(error)}`,
        );
      }
    }
  }

  private async handleUserRegistered(
    userAddress: string,
    roleEnum: any,
    hospitalAdmin: string,
  ) {
    const roleIndex = Number(roleEnum);
    this.logger.log(
      `👤 Indexing User: ${userAddress} (Blockchain Role Index: ${roleIndex})`,
    );

    try {
      // Mapping Solidity enum (DataTypes.UserRole) to Prisma enum (UserRole)
      const actualRoleMap: Record<number, UserRole> = {
        1: UserRole.SUPER_ADMIN,
        2: UserRole.HOSPITAL_ADMIN,
        3: UserRole.DOCTOR,
        4: UserRole.PATIENT,
        5: UserRole.IOT_DEVICE,
        6: UserRole.ASSISTANT,
        7: UserRole.GUEST,
      };

      const roleName = actualRoleMap[roleIndex];

      if (!roleName) {
        this.logger.warn(
          `User ${userAddress} has an unmapped or NONE role (${roleIndex}). Mapping to GUEST.`,
        );
      }

      const finalRole = roleName || UserRole.GUEST;
      const normalizedUserAddress = userAddress.toLowerCase();
      const normalizedHospitalAdmin = hospitalAdmin.toLowerCase();

      const user = await this.prisma.user.upsert({
        where: { walletAddress: normalizedUserAddress },
        update: { role: finalRole, status: UserStatus.ACTIVE },
        create: {
          walletAddress: normalizedUserAddress,
          role: finalRole,
          status: UserStatus.ACTIVE,
        },
      });

      if (roleName === UserRole.DOCTOR) {
        const hospital = await this.prisma.hospital.findUnique({
          where: { adminWallet: normalizedHospitalAdmin },
        });

        if (hospital) {
          await this.prisma.doctor.upsert({
            where: { userId: user.id },
            update: { hospitalId: hospital.id },
            create: {
              name: `Dr. ${userAddress.slice(0, 6)}`,
              specialization: 'General',
              hospitalId: hospital.id,
              userId: user.id,
            },
          });
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Error handling UserRegistered: ${message}`);
    }
  }

  private async indexMedicalRecordEvents(fromBlock: number, toBlock: number) {
    this.logger.log(
      `🔎 Querying RecordCreated events from block ${fromBlock} to ${toBlock}...`,
    );

    let recordLogs;
    try {
      recordLogs = await this.medicalRecordsContract.queryFilter(
        'RecordCreated',
        fromBlock,
        toBlock,
      );
    } catch (queryError) {
      const message =
        queryError instanceof Error ? queryError.message : String(queryError);
      this.logger.error(
        `❌ Failed to query RecordCreated events: ${message}`,
      );
      return;
    }

    this.logger.log(
      `📊 Found ${recordLogs.length} RecordCreated event(s) in block range ${fromBlock}-${toBlock}`,
    );

    for (const log of recordLogs) {
      if (!('args' in log)) continue;

      const [
        recordId,
        patientProfileIdHash,
          patientWallet,
          addedBy,
          ipfsCid,
          encryptionHash,
          timestamp,
        ] = log.args;

        try {
          const encHashStr =
            typeof encryptionHash === 'string'
              ? encryptionHash
              : encryptionHash.toString();
          const recordIdStr =
            typeof recordId === 'string' ? recordId : recordId.toString();

          const doctor = await this.prisma.doctor.findFirst({
            where: {
              OR: [
                { user: { walletAddress: addedBy.toLowerCase() } },
              ],
            },
          });

        let existingRecord = await this.prisma.recordMetadata.findFirst({
          where: { ipfsCid: ipfsCid },
        });

        if (!existingRecord) {
          await new Promise((resolve) => setTimeout(resolve, 3000));
          existingRecord = await this.prisma.recordMetadata.findFirst({
            where: { ipfsCid: ipfsCid },
          });
        }

        if (existingRecord) {
          await this.prisma.recordMetadata.update({
            where: { id: existingRecord.id },
            data: { recordHash: log.transactionHash },
          });
          this.logger.log(
            `✅ Linked Blockchain Record ${recordIdStr} to DB entry ${existingRecord.id}`,
          );
        } else if (doctor) {
          const patientUser = await this.prisma.user.findFirst({
            where: { walletAddress: patientWallet.toLowerCase() },
          });

          if (patientUser) {
            try {
              const patientProfile = await this.prisma.patientProfile.findUnique({
                where: { userId: patientUser.id },
              });

              if (!patientProfile) {
                this.logger.warn(
                  `Skipping fallback record creation for ${recordIdStr}: patient profile not found for user ${patientUser.id}`,
                );
                return;
              }

              await this.prisma.recordMetadata.create({
                data: {
                  recordHash: log.transactionHash,
                  ipfsCid: ipfsCid,
                  encryptionHash: encHashStr,
                  doctorName: doctor.name || 'Unknown',
                  specialization: doctor.specialization || 'Unknown',
                  visitDate: new Date(Number(timestamp) * 1000),
                  diagnosis: 'Imported from Blockchain',
                  doctor: { connect: { id: doctor.id } },
                  patientProfile: { connect: { id: patientProfile.id } },
                },
              });
              this.logger.log(
                `🆕 Created fallback RecordMetadata for on-chain record ${recordIdStr}`,
              );
            } catch (createError) {
              const message =
                createError instanceof Error ? createError.message : String(createError);
              this.logger.error(
                `❌ Failed to create fallback record: ${message}`,
              );
            }
          }
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(
          `❌ Error handling RecordCreated event: ${message}`,
        );
      }
    }
  }
}
