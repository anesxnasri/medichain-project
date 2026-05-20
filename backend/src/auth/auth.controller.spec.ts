import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PatientsService } from '../patients/patients.service';

describe('AuthController', () => {
  let controller: AuthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: {
            generateJwt: jest.fn(),
            getPatientMasterKey: jest.fn(),
            getPatientPublicKey: jest.fn(),
            generateNonce: jest.fn(),
            verifyWalletSignature: jest.fn(),
            validateUser: jest.fn(),
            generateChallenge: jest.fn(),
            validateSessionLight: jest.fn(),
            validateWalletSession: jest.fn(),
            storePendingCredentials: jest.fn(),
            getPendingCredentials: jest.fn(),
            updatePublicKey: jest.fn(),
            findByWallet: jest.fn(),
            ensureUserOnChain: jest.fn(),
            linkWallet: jest.fn(),
          },
        },
        {
          provide: PatientsService,
          useValue: {
            claimPatientAccount: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
