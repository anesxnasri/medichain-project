import { Module } from '@nestjs/common';
import { RelayerService } from './relayer.service';
import { RelayerController } from './relayer.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { KeyManagementService } from './key.management.service';
import { MetricsService } from './metrics.service';

@Module({
  imports: [PrismaModule],
  providers: [RelayerService, KeyManagementService, MetricsService],
  controllers: [RelayerController],
  exports: [RelayerService, KeyManagementService, MetricsService],
})
export class RelayerModule {}
