import { ThrottlerGuard } from '@nestjs/throttler';
import { ExecutionContext, Injectable, ForbiddenException } from '@nestjs/common';

@Injectable()
export class RelayerThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    // We use the walletAddress from the user (injected by AuthMiddleware/Guard) as the unique tracker
    const user = req.user;
    
    if (!user || (!user.walletAddress && !user.id)) {
        // Fallback to IP if user not identified, but for relayer we strictly want wallet
        return req.ip; 
    }

    // Prioritize tracking by walletAddress for on-chain resource protection
    return user.walletAddress || user.id;
  }

  // Optional: Custom error message
  protected throwThrottlingException(context: ExecutionContext): Promise<void> {
    throw new ForbiddenException(
      'Spam detected: You have reached the limit of 5 gasless transactions per hour.',
    );
  }
}
