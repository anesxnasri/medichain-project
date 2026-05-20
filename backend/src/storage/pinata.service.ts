import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import pinataSDK from '@pinata/sdk';

@Injectable()
export class PinataService implements OnModuleInit {
  private readonly logger = new Logger(PinataService.name);
  private pinata: any;

  constructor() {
    const pinataJwt = process.env.PINATA_JWT;
    if (!pinataJwt) {
      this.logger.warn('PINATA_JWT is not set. IPFS uploads might fail.');
      // Initialize with undefined or empty to prevent crashing on init
      this.pinata = new pinataSDK({ pinataJWTKey: 'DUMMY_KEY' });
    } else {
      this.pinata = new pinataSDK({ pinataJWTKey: pinataJwt });
    }
  }

  async onModuleInit() {
    try {
      if (process.env.PINATA_JWT) {
        const auth = await this.pinata.testAuthentication();
        this.logger.log(`Pinata authenticated successfully: ${auth.message}`);
      }
    } catch (error) {
      this.logger.error('Failed to authenticate with Pinata', error);
    }
  }

  async uploadReading(payload: any, sessionId: string, tier: string): Promise<string> {
    try {
      const { deviceId, deviceType, value, unit, timestamp } = payload;
      const objectToUpload = {
        sessionId,
        deviceId,
        deviceType,
        value,
        unit,
        tier,
        timestamp,
        uploadedAt: new Date().toISOString(),
      };

      const options = {
        pinataMetadata: {
          name: `medichain-reading-${deviceType}-${timestamp}`,
          keyvalues: {
            sessionId: sessionId || 'unknown',
            tier: tier || 'unknown',
            deviceType: deviceType || 'unknown',
          },
        },
      };

      const result = await this.pinata.pinJSONToIPFS(objectToUpload, options);
      return result.IpfsHash;
    } catch (error) {
      this.logger.error(`Error uploading reading to IPFS`, error);
      throw error;
    }
  }

  async uploadAnomaly(anomaly: any, sessionId: string): Promise<string> {
    try {
      const { anomalyType, severity, deviceType, value, unit, timestamp, detectedByLayer } = anomaly;
      const objectToUpload = {
        sessionId,
        anomalyType,
        severity,
        deviceType,
        value,
        unit,
        timestamp,
        layers: detectedByLayer,
        uploadedAt: new Date().toISOString(),
      };

      const options = {
        pinataMetadata: {
          name: `medichain-anomaly-${severity}-${timestamp}`,
          keyvalues: {
            sessionId: sessionId || 'unknown',
            severity: severity || 'unknown',
            anomalyType: anomalyType || 'unknown',
          },
        },
      };

      const result = await this.pinata.pinJSONToIPFS(objectToUpload, options);
      return result.IpfsHash;
    } catch (error) {
      this.logger.error(`Error uploading anomaly to IPFS`, error);
      throw error;
    }
  }
}
