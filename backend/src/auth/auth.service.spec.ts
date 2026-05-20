import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { JwtService } from '@nestjs/jwt';

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: PrismaService,
          useValue: {
            nonce: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
            user: { findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn(), create: jest.fn() },
            blockchainSyncTask: { create: jest.fn(), findFirst: jest.fn() },
            walletChallenge: { create: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
            hospital: { update: jest.fn(), findUnique: jest.fn() },
            pendingPatient: { upsert: jest.fn(), findUnique: jest.fn(), delete: jest.fn() },
            patientProfile: { findUnique: jest.fn() },
            doctor: { findUnique: jest.fn() },
            $transaction: jest.fn(),
          },
        },
        {
          provide: BlockchainService,
          useValue: {
            isUserRegistered: jest.fn(),
            registerUserOnChain: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
