import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class IdentityResolverService {
    private readonly logger = new Logger(IdentityResolverService.name);

    constructor(private prisma: PrismaService) { }

    /**
     * Resolves a canonical User.id from either a User.id or a walletAddress.
     * Useful for handling legacy wallet-based systems alongside new ID-centric architecture.
     * 
     * @param input - The identity string (could be a UUID or a wallet address)
     * @returns Promise<string | null> - The canonical User.id if found, otherwise null
     */
    async resolveUserIdentity(input: string): Promise<string | null> {
        if (!input) return null;

        // 1. Try to find by ID (Direct match)
        // We attempt a findUnique. If the string is not a valid UUID, Prisma might throw an error 
        // depending on the connector settings, so we wrap it in a try-catch for safety.
        try {
            const userById = await this.prisma.user.findUnique({
                where: { id: input },
                select: { id: true },
            });
            if (userById) return userById.id;
        } catch (error) {
            this.logger.debug(`Input "${input}" is not a valid UUID format, skipping direct ID match.`);
        }

        // 2. Fallback: Try to find by walletAddress
        const userByWallet = await this.prisma.user.findUnique({
            where: { walletAddress: input },
            select: { id: true },
        });

        if (userByWallet) {
            this.logger.warn(
                `Resolved user identity via legacy walletAddress fallback for: ${input}`,
            );
            return userByWallet.id;
        }

        this.logger.error(`Could not resolve user identity for input: ${input}`);
        return null;
    }
}
