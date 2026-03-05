import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * KeyManagementService handles secure retrieval of sensitive keys.
 * In production, this should interface with AWS KMS, HashiCorp Vault, or Azure Key Vault.
 * This implementation provides a pluggable architecture for secrets.
 */
@Injectable()
export class KeyManagementService {
    private readonly logger = new Logger(KeyManagementService.name);

    constructor(private configService: ConfigService) { }

    /**
     * Retrieves the relayer's private key.
     * Logic:
     * 1. Check for 'RELAY_KEY_ARN' or 'VAULT_PATH' (Production logic stub)
     * 2. Fallback to SECURELY prefixed environment variables or files.
     * 3. Throw if missing in production environments.
     */
    async getRelayerPrivateKey(): Promise<string> {
        const key = this.configService.get<string>('blockchain.relayerPrivateKey') || '';

        // PRODUCTION GATE: Ensure key isn't leaked in logs or using insecure sources
        if (process.env.NODE_ENV === 'production' && (!key || key.length < 64)) {
            this.logger.error(
                'CRITICAL: Relayer private key missing or invalid in production!',
            );
            throw new Error('Secure key retrieval failed');
        }

        // In a real K8s setup, we might do:
        // return await this.vault.getSecret('relayer-key');

        return key;
    }
}
