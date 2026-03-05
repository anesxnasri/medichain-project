import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Observable } from 'rxjs';

@Injectable()
export class WalletVerifiedGuard implements CanActivate {
  canActivate(
    context: ExecutionContext,
  ): boolean | Promise<boolean> | Observable<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('User session not found.');
    }

    if (!user.walletAddress || user.walletAddress === '') {
      throw new ForbiddenException(
        'This action requires a linked and verified Ethereum wallet.',
      );
    }

    return true;
  }
}
