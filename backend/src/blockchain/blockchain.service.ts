import { Injectable, Logger } from '@nestjs/common';
import { ethers } from 'ethers';
import { ConfigService } from '@nestjs/config';
import * as UserRegistryABI from './abis/UserRegistry.json';
import * as DeployedAddresses from './deployed-addresses.json';
import { RelayerService } from '../relayer/relayer.service';

@Injectable()
export class BlockchainService {
  private readonly logger = new Logger(BlockchainService.name);
  private provider: ethers.JsonRpcProvider;
  private userRegistryContract: ethers.Contract;

  constructor(
    private configService: ConfigService,
    private relayer: RelayerService,
  ) {
    const rpcUrl =
      this.configService.get<string>('RPC_URL') || 'http://localhost:8545';
    this.provider = new ethers.JsonRpcProvider(rpcUrl);

    const userRegistryAddress =
      (DeployedAddresses as any).userRegistry ||
      (DeployedAddresses as any)['UserRegistry'];
    if (!userRegistryAddress) {
      this.logger.error(
        'UserRegistry address not found in deployed-addresses.json',
      );
    }

    // We only need the interface here as we'll send via Relayer
    this.userRegistryContract = new ethers.Contract(
      userRegistryAddress,
      UserRegistryABI.abi,
      this.provider,
    );
  }

  async registerUserOnChain(
    userAddress: string,
    role: number,
    hospitalAddress?: string,
    profileHash: string = '',
  ) {
    this.logger.log(
      `Queueing registration for user ${userAddress} with role ${role} on-chain...`,
    );

    try {
      if (!ethers.isAddress(userAddress)) {
        throw new Error(`Invalid Ethereum address: ${userAddress}`);
      }

      // Check if already registered to avoid redundant txs
      const isRegistered = await this.isUserRegistered(userAddress);
      if (isRegistered) {
        this.logger.log(`User ${userAddress} already registered. Skipping.`);
        return { success: true, alreadyRegistered: true };
      }

      const data = this.userRegistryContract.interface.encodeFunctionData(
        'registerUser',
        [userAddress, role, profileHash],
      );

      const fingerprint = `register-user:${userAddress.toLowerCase()}`;

      const txEntry = await this.relayer.sendDirectTransaction(
        this.userRegistryContract.target.toString(),
        data,
        fingerprint,
      );

      return {
        success: true,
        queued: true,
        transactionId: txEntry.id,
      };
    } catch (error) {
      this.logger.error(`Failed to queue user registration: ${error.message}`);
      throw new Error(`Blockchain Queue Error: ${error.message}`);
    }
  }

  async isUserRegistered(address: string): Promise<boolean> {
    try {
      if (!ethers.isAddress(address)) return false;
      const userBytes = await this.userRegistryContract.users(address);
      return userBytes && userBytes[0] !== ethers.ZeroAddress;
    } catch (error) {
      this.logger.warn(
        `Error checking if user is registered: ${error.message}`,
      );
      return false;
    }
  }

  // Other methods would similarly be updated to use the relayer for writing
  async updateUserRoleOnChain(userAddress: string, newRole: number) {
    const data = this.userRegistryContract.interface.encodeFunctionData(
      'updateUserRole',
      [userAddress, newRole],
    );
    const fingerprint = `update-role:${userAddress.toLowerCase()}:${newRole}`;
    return this.relayer.sendDirectTransaction(
      this.userRegistryContract.target.toString(),
      data,
      fingerprint,
    );
  }

  async setUserActiveStatusOnChain(userAddress: string, active: boolean) {
    const data = this.userRegistryContract.interface.encodeFunctionData(
      'updateUserStatus',
      [userAddress, active],
    );
    const fingerprint = `update-status:${userAddress.toLowerCase()}:${active}`;
    return this.relayer.sendDirectTransaction(
      this.userRegistryContract.target.toString(),
      data,
      fingerprint,
    );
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
