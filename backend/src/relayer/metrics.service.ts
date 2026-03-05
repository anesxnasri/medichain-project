import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class MetricsService {
  private readonly logger = new Logger('Monitoring');

  // Stub for Prometheus or CloudWatch metrics
  recordNonceChange(address: string, newNonce: number) {
    this.logger.log(
      `[METRIC] NonceUpdated address=${address} nonce=${newNonce}`,
    );
  }

  recordTransactionSubmission(id: string, success: boolean) {
    this.logger.log(
      `[METRIC] TransactionSubmitted id=${id} success=${success}`,
    );
  }

  recordSyncRetry(taskId: string, attempts: number) {
    this.logger.log(`[METRIC] SyncRetry id=${taskId} attempt=${attempts}`);
  }

  recordStatus(name: string, value: number) {
    // e.g., queue_depth, active_relay_workers
  }
}
