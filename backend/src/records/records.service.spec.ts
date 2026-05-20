import { Test, TestingModule } from '@nestjs/testing';
import { RecordsService } from './records.service';
import { PrismaService } from '../prisma/prisma.service';
import { RelayerService } from '../relayer/relayer.service';

describe('RecordsService', () => {
  let service: RecordsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RecordsService,
        {
          provide: PrismaService,
          useValue: {
            recordMetadata: { findMany: jest.fn(), findUnique: jest.fn(), delete: jest.fn(), create: jest.fn(), update: jest.fn() },
            doctor: { findUnique: jest.fn() },
            patientProfile: { findUnique: jest.fn() },
          },
        },
        {
          provide: RelayerService,
          useValue: {
            relayTransaction: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<RecordsService>(RecordsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
