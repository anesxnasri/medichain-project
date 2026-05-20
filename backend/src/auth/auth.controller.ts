import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Patch,
  Request,
  UseGuards,
  Req,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { PatientsService } from '../patients/patients.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly patientsService: PatientsService,
  ) { }

  @Post('claim-account')
  async claimAccount(
    @Body()
    body: {
      claimCode: string;
      email: string;
      fullName: string;
      password?: string;
      walletAddress?: string;
      publicKey?: string;
    },
  ) {
    const user = await this.patientsService.claimPatientAccount(body.claimCode, {
      email: body.email,
      fullName: body.fullName,
      password: body.password,
      walletAddress: body.walletAddress,
      publicKey: body.publicKey,
    });

    // Provide JWT for the newly claimed account
    const token = await this.authService.generateJwt(user);

    return {
      message: 'Account claimed successfully',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        walletAddress: user.walletAddress,
      },
    };
  }

  // FIX 2: Secure canonical endpoint — returns masterKey (AES key) with authorization
  @Get('patient-profiles/:patientProfileId/master-key')
  async getMasterKey(@Param('patientProfileId') patientProfileId: string, @Req() req: any) {
    if (!req.user?.id) {
      throw new ForbiddenException('Authentication required');
    }
    const key = await this.authService.getPatientMasterKey(req.user.id, patientProfileId);
    if (!key) return { masterKey: null, publicKey: null };
    return { masterKey: key, publicKey: key }; // dual-field for backward compat
  }

  // LEGACY: kept for backward compatibility — delegates to master-key logic
  @Get('patient-profiles/:patientProfileId/public-key')
  async getPublicKey(@Param('patientProfileId') patientProfileId: string, @Req() req: any) {
    return this.authService.getPatientPublicKey(req.user?.id, patientProfileId);
  }

  /**
   * Support for SIWE off-chain login: get a one-time nonce.
   */
  @Get('nonce')
  async getNonce() {
    return this.authService.generateNonce();
  }

  /**
   * Verify signature using the SIWE off-chain strategy.
   * This is part 2 of the login flow.
   */
  @Post('verify')
  async verifySignature(
    @Body()
    body: {
      walletAddress: string;
      signature: string;
      nonce: string;
      email?: string;
    },
  ) {
    if (!body.walletAddress || !body.signature || !body.nonce) {
      throw new BadRequestException('walletAddress, signature, and nonce are required');
    }

    // 1. Verify off-chain signature (this marks nonce as used and verifies the owner)
    await this.authService.verifyWalletSignature(body.walletAddress, body.signature, body.nonce);

    // 2. We now trust the walletAddress. Fetch the user.
    // In our model we map walletAddress or create a new user.
    const user = await this.authService.validateUser(
      body.email || 'guest@example.com',
      body.walletAddress,
      body.signature,
      body.nonce
    );

    // 3. Issue JWT
    const token = await this.authService.generateJwt(user);

    return {
      message: 'Login successful via SIWE',
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        walletAddress: user.walletAddress,
        name: user.name,
        publicKey: user.publicKey,
        status: user.status,
      },
    };
  }

  /**
   * Generates a cryptographic challenge for wallet signature.
   */
  @Get('challenge/:address')
  async getChallenge(@Param('address') address: string) {
    if (!address) throw new BadRequestException('Wallet address is required');
    return this.authService.generateChallenge(address);
  }

  @Post('validate-session')
  async validateSession(
    @Body()
    body: {
      email: string;
      walletAddress: string;
      signature?: string;
      nonce?: string;
    },
  ) {
    if (!body.email || !body.walletAddress) {
      throw new BadRequestException('Email and Wallet Address are required');
    }

    // If signature is provided, do full crypto verification
    if (body.signature && body.nonce) {
      const user = await this.authService.validateUser(
        body.email,
        body.walletAddress,
        body.signature,
        body.nonce,
      );

      const token = await this.authService.generateJwt(user);

      return {
        message: 'Session validated',
        token,
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          walletAddress: user.walletAddress,
          name: user.name,
          publicKey: user.publicKey,
          status: user.status,
        },
      };
    }

    // Without signature: lightweight session — find or create user, link wallet
    const user = await this.authService.validateSessionLight(
      body.email,
      body.walletAddress,
    );

    const token = await this.authService.generateJwt(user);

    return {
      message: 'Session validated',
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        walletAddress: user.walletAddress,
        name: user.name,
        publicKey: user.publicKey,
        status: user.status,
      },
    };
  }

  @Post('validate-wallet-session')
  async validateWalletSession(
    @Body()
    body: {
      walletAddress: string;
    },
  ) {
    if (!body.walletAddress) {
      throw new BadRequestException('Wallet Address is required');
    }

    const user = await this.authService.validateWalletSession(body.walletAddress);
    const token = await this.authService.generateJwt(user);

    return {
      message: 'Wallet session validated',
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        walletAddress: user.walletAddress,
        name: user.name,
        publicKey: user.publicKey,
        status: user.status,
      },
    };
  }

  @Post('register-pending')
  async registerPending(
    @Body()
    body: {
      idHash: string;
      fullName: string;
      encryptedPrivateKey: string;
    },
  ) {
    return this.authService.storePendingCredentials(
      body.idHash,
      body.fullName,
      body.encryptedPrivateKey,
    );
  }

  @Get('claim-credentials/:idHash')
  async claimCredentials(@Param('idHash') idHash: string) {
    return this.authService.getPendingCredentials(idHash);
  }

  @Patch('public-key')
  async updatePublicKey(
    @Body() body: { publicKey: string },
    @Request() req: any,
  ) {
    if (!body.publicKey) {
      throw new BadRequestException('Public key is required');
    }

    // Primary: use authenticated user ID from middleware
    let userId = req.user?.id;

    // Fallback: look up by wallet header if middleware didn't populate req.user
    if (!userId) {
      const walletAddress = req.headers['x-wallet-address'] as string;
      if (walletAddress) {
        const user = await this.authService.findByWallet(walletAddress);
        userId = user?.id;
      }
    }

    if (!userId) {
      throw new BadRequestException('User ID required — please login again');
    }

    return this.authService.updatePublicKey(userId, body.publicKey);
  }

  @Get('me')
  async getMe(@Request() req: any) {
    // If middleware already set req.user, use it
    if (req.user) {
      return {
        id: req.user.id,
        email: req.user.email,
        role: req.user.role,
        masterKey: req.user.masterKey,  // FIX 2: canonical field
        publicKey: req.user.publicKey,  // LEGACY: kept for backward compat
        walletAddress: req.user.walletAddress,
        hospitalId: req.user.hospitalId,
      };
    }

    // Fallback: lookup by x-wallet-address header (for excluded middleware routes)
    const walletAddress = req.headers['x-wallet-address'] as string;
    if (!walletAddress) {
      throw new BadRequestException('User not identified');
    }

    const user = await this.authService.findByWallet(walletAddress);
    if (!user) {
      throw new NotFoundException('User not found for this wallet');
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      masterKey: (user as any).masterKey,  // FIX 2: canonical field
      publicKey: user.publicKey,           // LEGACY: kept for backward compat
      walletAddress: user.walletAddress,
      hospitalId: user.hospitalId,
    };
  }

  @Post('ensure-onchain')
  async ensureOnChain(@Request() req: any) {
    let userId = req.user?.id;

    if (!userId) {
      const walletAddress = req.headers['x-wallet-address'] as string;
      if (walletAddress) {
        const user = await this.authService.findByWallet(walletAddress);
        userId = user?.id;
      }
    }

    if (!userId) {
      throw new BadRequestException('User ID required — please login again');
    }

    return this.authService.ensureUserOnChain(userId);
  }

  /**
   * Securely links an Ethereum wallet to an existing user account.
   */
  @Post('link-wallet')
  async linkWallet(
    @Body() body: { walletAddress: string; signature: string; nonce: string },
    @Request() req: any,
  ) {
    if (!req.user) {
      throw new BadRequestException('You must be logged in via email to link a wallet.');
    }

    if (!body.walletAddress || !body.signature || !body.nonce) {
      throw new BadRequestException('WalletAddress, signature, and nonce are required.');
    }

    const updatedUser = await this.authService.linkWallet(
      req.user.id,
      body.walletAddress,
      body.signature,
      body.nonce,
    );

    // Provide a fresh JWT with the newly linked wallet
    const newToken = await this.authService.generateJwt(updatedUser);

    return {
      message: 'Wallet linked successfully!',
      token: newToken,
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        walletAddress: updatedUser.walletAddress,
        role: updatedUser.role,
      },
    };
  }
}
