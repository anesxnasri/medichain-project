import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class MockBlockchainService {
  private readonly logger = new Logger(MockBlockchainService.name);

  constructor() {
    this.logger.log('🚀 Using Mock Blockchain Service');
  }

  async registerUserOnChain(
    userAddress: string,
    role: number,
    hospitalAddress?: string,
    profileHash: string = '',
  ) {
    this.logger.log(`[MOCK] Registering user ${userAddress} with role ${role} (profile: ${profileHash})`);
    return {
      success: true,
      queued: true,
      transactionId: `mock-tx-${Date.now()}`,
    };
  }

  async isUserRegistered(address: string): Promise<boolean> {
    this.logger.log(`[MOCK] Checking if user ${address} is registered`);
    // Return true for common test addresses or deterministic based on address length
    return address.length % 2 === 0;
  }

  async updateUserRoleOnChain(userAddress: string, newRole: number) {
    this.logger.log(`[MOCK] Updating user ${userAddress} role to ${newRole}`);
    return {
      success: true,
      queued: true,
      transactionId: `mock-tx-role-${Date.now()}`,
    };
  }

  async getHealth() {
    return { status: 'ok', provider: 'mock' };
  }
}
