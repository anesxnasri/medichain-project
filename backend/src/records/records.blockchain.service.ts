import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ethers } from 'ethers';
import { ConfigService } from '@nestjs/config';
import * as MedicalRecordsABI from '../blockchain/abis/MedicalRecords.json';
import * as DeployedAddresses from '../blockchain/deployed-addresses.json';

@Injectable()
export class RecordsBlockchainService {
  private readonly logger = new Logger(RecordsBlockchainService.name);
  private provider: ethers.JsonRpcProvider;
  private wallet: ethers.Wallet;
  private medicalRecordsContract: ethers.Contract;

  constructor(private configService: ConfigService) {
    const rpcUrl =
      this.configService.get<string>('RPC_URL') || 'http://localhost:8545';
    const privateKey =
      this.configService.get<string>('ADMIN_PRIVATE_KEY') ||
      '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';

    this.provider = new ethers.JsonRpcProvider(rpcUrl);
    this.wallet = new ethers.Wallet(privateKey, this.provider);

    const medicalRecordsAddress =
      (DeployedAddresses as any).medicalRecords ||
      (DeployedAddresses as any)['MedicalRecords'];
    if (!medicalRecordsAddress) {
      this.logger.error(
        'MedicalRecords address not found in deployed-addresses.json',
      );
    }

    this.medicalRecordsContract = new ethers.Contract(
      medicalRecordsAddress,
      MedicalRecordsABI.abi,
      this.wallet,
    );
  }

  /**
   * Verify the integrity of a medical record by comparing IPFS hashes
   * @param recordId - The unique identifier of the record (bytes32 hash)
   * @param expectedIpfsHash - The IPFS hash to verify against
   * @returns true if the stored hash matches the expected hash
   */
  async verifyRecordIntegrity(
    recordId: string,
    expectedIpfsHash: string,
  ): Promise<{
    isValid: boolean;
    storedHash?: string;
    expectedHash: string;
    timestamp?: number;
    addedBy?: string;
  }> {
    this.logger.log(`Verifying record integrity for ID: ${recordId}`);

    try {
      // Convert recordId to bytes32 if it's not already
      const recordIdBytes = recordId.startsWith('0x')
        ? recordId
        : ethers.id(recordId);

      // Fetch record from blockchain
      const record =
        await this.medicalRecordsContract.getMedicalRecord(recordIdBytes);

      // The record is returned as a tuple: [ipfsCid, encryptionHash, timestamp, addedBy, patientProfileIdHash]
      const storedIpfsHash = record.ipfsCid || record[0];

      if (!storedIpfsHash || storedIpfsHash === '') {
        this.logger.warn(`Record ${recordId} not found on-chain`);
        throw new NotFoundException(
          `Medical record ${recordId} not found on blockchain`,
        );
      }

      const isValid = storedIpfsHash === expectedIpfsHash;

      this.logger.log(
        `Verification result for ${recordId}: ${isValid ? '✓ VALID' : '✗ MISMATCH'}`,
      );

      return {
        isValid,
        storedHash: storedIpfsHash,
        expectedHash: expectedIpfsHash,
        timestamp: Number(record.timestamp || record[2]),
        addedBy: record.addedBy || record[3],
      };
    } catch (error) {
      this.logger.error(`Failed to verify record integrity: ${error.message}`);
      throw error;
    }
  }

  /**
   * Retrieve a full medical record from the blockchain
   * @param recordId - The unique identifier of the record
   * @returns The medical record data including IPFS CID, encryption hash, timestamp, doctor, and patient ID hash
   */
  async getMedicalRecord(recordId: string): Promise<{
    ipfsCid: string;
    encryptionHash: string;
    timestamp: number;
    addedBy: string;
    patientProfileIdHash: string;
  }> {
    this.logger.log(`Fetching medical record: ${recordId}`);

    try {
      const recordIdBytes = recordId.startsWith('0x')
        ? recordId
        : ethers.id(recordId);
      const record =
        await this.medicalRecordsContract.getMedicalRecord(recordIdBytes);

      if (!record.ipfsCid || record.ipfsCid === '') {
        throw new NotFoundException(`Medical record ${recordId} not found`);
      }

      return {
        ipfsCid: record.ipfsCid || record[0],
        encryptionHash: record.encryptionHash || record[1],
        timestamp: Number(record.timestamp || record[2]),
        addedBy: record.addedBy || record[3],
        patientProfileIdHash: record.patientProfileIdHash || record[4],
      };
    } catch (error) {
      this.logger.error(`Failed to fetch medical record: ${error.message}`);
      throw error;
    }
  }

  /**
   * Syncs one or more patient record hashes to the MedicalRecords contract.
   * The contract method is plural, but this wrapper preserves the requested
   * singular service API name for callers that sync a single record.
   */
  async syncPatientRecord(
    patientAddress: string,
    patientIdHash: string | string[],
  ): Promise<void> {
    this.logger.log(`Syncing patient record(s) for ${patientAddress}`);

    const patientIdHashes = Array.isArray(patientIdHash)
      ? patientIdHash
      : [patientIdHash];

    const normalizedHashes = patientIdHashes.map((hash) =>
      hash.startsWith('0x') ? hash : ethers.id(hash),
    );

    try {
      const tx = await this.medicalRecordsContract.syncPatientRecords(
        patientAddress,
        normalizedHashes,
      );
      await tx.wait();
      this.logger.log(
        `Synced ${normalizedHashes.length} patient record hash(es) for ${patientAddress}`,
      );
    } catch (error) {
      this.logger.error(`Failed to sync patient record(s): ${error.message}`);
      throw error;
    }
  }

  /**
   * Get all record IDs for a specific patient
   * @param patientAddress - The patient's wallet address
   * @returns Array of record ID hashes
   */
  async getPatientRecords(patientAddress: string): Promise<string[]> {
    this.logger.log(`Fetching records for patient: ${patientAddress}`);

    try {
      if (!ethers.isAddress(patientAddress)) {
        throw new Error(`Invalid patient address: ${patientAddress}`);
      }

      const recordIds =
        await this.medicalRecordsContract.getPatientRecords(patientAddress);

      this.logger.log(
        `Found ${recordIds.length} records for patient ${patientAddress}`,
      );

      return recordIds.map((id: any) => id.toString());
    } catch (error) {
      this.logger.error(`Failed to fetch patient records: ${error.message}`);
      throw error;
    }
  }

  /**
   * Check if a doctor has access to a patient's records
   * @param doctorAddress - The doctor's wallet address
   * @param patientAddress - The patient's wallet address
   * @returns true if the doctor has access
   */
  async hasAccess(
    doctorAddress: string,
    patientAddress: string,
  ): Promise<boolean> {
    this.logger.log(
      `Checking access: Doctor ${doctorAddress} -> Patient ${patientAddress}`,
    );

    try {
      const hasAccess = await this.medicalRecordsContract.hasAccess(
        doctorAddress,
        patientAddress,
      );

      this.logger.log(
        `Access check result: ${hasAccess ? '✓ GRANTED' : '✗ DENIED'}`,
      );

      return hasAccess;
    } catch (error) {
      this.logger.error(`Failed to check access: ${error.message}`);
      return false;
    }
  }

  /**
   * Get the count of records for a patient
   * @param patientAddress - The patient's wallet address
   * @returns Number of records
   */
  async getRecordCount(patientAddress: string): Promise<number> {
    try {
      if (!ethers.isAddress(patientAddress)) {
        throw new Error(`Invalid patient address: ${patientAddress}`);
      }

      const count =
        await this.medicalRecordsContract.getRecordCount(patientAddress);
      return Number(count);
    } catch (error) {
      this.logger.error(`Failed to get record count: ${error.message}`);
      throw error;
    }
  }
}
