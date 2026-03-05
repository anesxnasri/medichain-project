import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { BlockchainService } from './blockchain.service';
import { BlockchainSyncTask, SyncStatus } from '@prisma/client';
import * as os from 'os';
import * as crypto from 'crypto';
import { MetricsService } from '../relayer/metrics.service';

@Injectable()
export class BlockchainSyncService implements OnModuleInit {
  private readonly logger = new Logger(BlockchainSyncService.name);
  private instanceId: string;

  constructor(
    private prisma: PrismaService,
    private blockchain: BlockchainService,
    private metrics: MetricsService,
  ) {
    this.instanceId = `${os.hostname()}-${crypto.randomBytes(4).toString('hex')}`;
  }

  async onModuleInit() {
    this.logger.log(
      `BlockchainSyncService initialized. instanceId=${this.instanceId}`,
    );
    this.processQueue().catch((err) =>
      this.logger.error('Startup queue failure', err),
    );
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async handleQueueCron() {
    await this.processQueue();
  }

  /**
   * Horizontally Scalable Queue Processor.
   * Uses "Claiming" strategy with SKIP LOCKED to ensure one worker per task.
   */
  async processQueue() {
    try {
      while (true) {
        const claimedTasks: BlockchainSyncTask[] = await this.prisma.$queryRaw`
          UPDATE "blockchain_sync_tasks"
          SET status = 'PROCESSING', "attempts" = "attempts" + 1, "instanceId" = ${this.instanceId}, "updatedAt" = NOW()
          WHERE id = (
            SELECT id
            FROM "blockchain_sync_tasks"
            WHERE status IN ('PENDING', 'FAILED') AND "attempts" < 10
            ORDER BY "createdAt" ASC
            LIMIT 1
            FOR UPDATE SKIP LOCKED
          )
          RETURNING *
        `;

        if (!claimedTasks || claimedTasks.length === 0) break;
        await this.executeTask(claimedTasks[0]);
      }
    } catch (error: any) {
      this.logger.error(
        `[SYNC-QUEUE] Error on instance=${this.instanceId}: ${error.message}`,
      );
    }
  }

  private async executeTask(task: BlockchainSyncTask) {
    this.logger.log(
      `[SYNC-EXEC] task=${task.id} type=${task.taskType} entity=${task.entityId}`,
    );

    try {
      let result: any;
      switch (task.taskType) {
        case 'USER_REGISTRATION':
          result = await this.syncUserRegistration(task.entityId);
          break;
        default:
          throw new Error(`Unsupported task type: ${task.taskType}`);
      }

      await this.prisma.blockchainSyncTask.update({
        where: { id: task.id },
        data: {
          status: SyncStatus.SYNCED,
          relayerTransactionId: result?.transactionId || null,
          chainTxHash:
            result?.txHash && result.txHash.startsWith('0x')
              ? result.txHash
              : null,
          error: null,
        },
      });

      this.metrics.recordStatus('sync_success', 1);
    } catch (error: any) {
      this.logger.error(`[SYNC-FAIL] task=${task.id} Error: ${error.message}`);
      this.metrics.recordSyncRetry(task.id, task.attempts + 1);

      await this.prisma.blockchainSyncTask.update({
        where: { id: task.id },
        data: {
          status: SyncStatus.FAILED,
          error: error.message,
        },
      });
    }
  }

  private async syncUserRegistration(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { hospital: true },
    });

    if (!user || !user.walletAddress)
      throw new Error('User data incomplete for sync');

    const roleId = this.blockchain.mapRoleToNumber(user.role);

    // Idempotency check
    const isRegistered = await this.blockchain.isUserRegistered(
      user.walletAddress,
    );
    if (isRegistered) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { onChainStatus: SyncStatus.SYNCED },
      });
      return { success: true, alreadySynced: true };
    }

    const result = await this.blockchain.registerUserOnChain(
      user.walletAddress,
      roleId,
      user.hospital?.adminWallet || '',
    );

    await this.prisma.user.update({
      where: { id: userId },
      data: { onChainStatus: SyncStatus.SYNCED },
    });

    return result;
  }

  @Cron(CronExpression.EVERY_HOUR)
  async reconcileUsers() {
    this.logger.log('[RECONCILE] Scanning for identity/permission drift...');

    const desynced = await this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        walletAddress: { not: null },
        onChainStatus: { not: SyncStatus.SYNCED },
      },
      take: 100,
    });

    for (const user of desynced) {
      const existing = await this.prisma.blockchainSyncTask.findFirst({
        where: {
          entityId: user.id,
          taskType: 'USER_REGISTRATION',
          status: { not: SyncStatus.SYNCED },
        },
      });

      if (!existing) {
        await this.prisma.blockchainSyncTask.create({
          data: {
            taskType: 'USER_REGISTRATION',
            entityId: user.id,
            status: SyncStatus.PENDING,
          },
        });
        this.logger.warn(
          `[RECONCILE] Recovered missing sync task for user=${user.id}`,
        );
      }
    }
  }
}
