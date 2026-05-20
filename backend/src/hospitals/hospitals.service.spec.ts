import { Test, TestingModule } from '@nestjs/testing';
import { HospitalsService } from './hospitals.service';
import { PrismaService } from '../prisma/prisma.service';
import { BlockchainService } from '../blockchain/blockchain.service';

describe('HospitalsService', () => {
  let service: HospitalsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HospitalsService,
        {
          provide: PrismaService,
          useValue: {
            hospital: { create: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), update: jest.fn(), delete: jest.fn() },
          },
        },
        {
          provide: BlockchainService,
          useValue: {
            registerHospitalOnChain: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<HospitalsService>(HospitalsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
