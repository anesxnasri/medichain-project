import {
  Injectable,
  NestMiddleware,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';

/**
 * WalletAuthMiddleware
 *
 * Secure Authentication Logic:
 * 1. Checks for Bearer Token (JWT) OR x-wallet-address header.
 * 2. Extracts the wallet address.
 * 3. CRITICAL: Validates against the Database to ensure Role/HospitalID are correct.
 */
@Injectable()
export class WalletAuthMiddleware implements NestMiddleware {
  private readonly logger = new Logger(WalletAuthMiddleware.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async use(req: Request & { user?: any }, res: Response, next: NextFunction) {
    let walletAddress: string | null = null;
    let authMethod = 'Header';
    const requestPath = req.originalUrl || req.url;
    const requestMethod = req.method;

    const authHeader = req.headers['authorization'];
    
    // 1. Try Extracting from JWT (Priority)
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const decoded = this.jwtService.verify(token);
        if (decoded && decoded.walletAddress) {
          walletAddress = decoded.walletAddress;
          authMethod = 'JWT';
        } else if (decoded && decoded.id) {
          // If we have a user ID but no wallet, we can still auth them
          const user = await this.prisma.user.findUnique({
            where: { id: decoded.id },
            include: { hospital: true },
          });
          if (user) {
            req.user = user;
            return next();
          }
        }
      } catch (err) {
        this.logger.warn(
          `[Auth] JWT decode failed on ${requestMethod} ${requestPath}: ${err.message}`,
        );
        throw new UnauthorizedException('Invalid or expired token');
      }
    } else {
      // 2. Reject insecure legacy auth
      throw new UnauthorizedException('Authentication strictly requires a valid Bearer JWT. Legacy wallet headers are not accepted.');
    }

    // 3. User Lookup (CRITICAL STEP)
    if (walletAddress) {
      try {
        // Normalize for consistency
        const safeWallet = walletAddress.toLowerCase();

        // Find user by wallet, checking casing-insensitive if needed (though we store mostly lowercase)
        // We use findFirst with manual filter if we suspected casing issues, but findUnique is faster.
        // Assumption: DB stores wallet addresses in lowercase.
        const user = await this.prisma.user.findFirst({
          where: {
            walletAddress: { equals: safeWallet, mode: 'insensitive' },
          },
          include: {
            hospital: true, // Ensure we have hospital context
          },
        });

        if (user) {
          req.user = user;
          const safeEmail = user.email || 'unknown-email';
          const safePath = req.originalUrl || req.url;
          this.logger.log(
            `[Auth] User Authenticated via ${authMethod}: userId=${user.id} email=${safeEmail} role=${user.role} path=${safePath}`,
          );
        } else {
          this.logger.warn(
            `[Auth] No DB user found for wallet: ${walletAddress}`,
          );
          // Ensure req.user is undefined so we can block if needed
        }
      } catch (error) {
        this.logger.error(`[Auth] DB Lookup failed: ${error.message}`);
      }
    }

    // 4. Validation Gate
    if (!req.user) {
      // Optional: for public endpoints, we might not want to throw immediately,
      // but this middleware is usually applied to protected routes.
      // If applied globally, we might need an exclusion list in AppModule or here.

      // For now, only throw if the route expects auth, but this middleware is applied vaguely.
      // Best practice: Just verify, if no user, next() without user. Guards handle 401.
      // BUT user prompt says: "When I call ... req.user.id MUST be correct".
      // So if I fail to find user, I should probably throw if it's an API call.

      this.logger.error(
        `[Auth] Authentication Failed on ${requestMethod} ${requestPath}. authHeader=${Boolean(authHeader)}`,
      );
      throw new UnauthorizedException(
        'Invalid Credentials. Please login again.',
      );
    }

    next();
  }
}
