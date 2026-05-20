import { Test, TestingModule } from '@nestjs/testing';
import { RecordsController } from './records.controller';
import { RecordsService } from './records.service';
import { RecordsBlockchainService } from './records.blockchain.service';
import { WalletVerifiedGuard } from '../auth/wallet-verified.guard';
import { RelayerThrottlerGuard } from '../auth/relayer-throttler.guard';
import { ThrottlerStorage } from '@nestjs/throttler';

describe('RecordsController', () => {
  let controller: RecordsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RecordsController],
      providers: [
        {
          provide: RecordsService,
          useValue: {
            createRecord: jest.fn(),
            findByPatientProfileId: jest.fn(),
            findByDoctor: jest.fn(),
            findAll: jest.fn(),
            deleteRecord: jest.fn(),
            verifyIntegrity: jest.fn(),
          },
        },
        {
          provide: RecordsBlockchainService,
          useValue: {
            verifyRecordIntegrity: jest.fn(),
          },
        },
        {
          provide: WalletVerifiedGuard,
          useValue: { canActivate: jest.fn(() => true) },
        },
        {
          provide: RelayerThrottlerGuard,
          useValue: { canActivate: jest.fn(() => true) },
        },
        {
          provide: 'THROTTLER:MODULE_OPTIONS',
          useValue: {},
        },
        {
          provide: ThrottlerStorage,
          useValue: {},
        },
      ],
    }).compile();

    controller = module.get<RecordsController>(RecordsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
