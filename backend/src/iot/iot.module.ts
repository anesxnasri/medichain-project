import { Module, forwardRef } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { IotService } from './iot.service';
import { IotGateway } from './iot.gateway';
import { AuditLogService } from './audit-log.service';
import { ReadingStorageService } from './reading-storage.service';
import { AnomalyDetectionService } from './anomaly-detection.service';
import { HardRulesService } from './hard-rules.service';
import { BaselineService } from './baseline.service';
import { PatternDetectionService } from './pattern-detection.service';
import { AntiNoiseFilterService } from './anti-noise-filter.service';
import { AlertService } from './alert.service';
import { DoctorGateway } from './doctor.gateway';
import { PrismaModule } from '../prisma/prisma.module';
import { Web3Service } from './web3.service';
import { AlertsController } from './alerts.controller';
import { SessionRegistryService } from './session-registry.service';
import { SessionDurableLogService } from './session-durable-log.service';
import { SessionReconciliationService } from './session-reconciliation.service';
import { BlockchainBatchService } from './blockchain-batch.service';

@Module({
  imports: [PrismaModule, forwardRef(() => StorageModule)],
  controllers: [AlertsController],
  providers: [
    IotService,
    IotGateway,
    AuditLogService,
    ReadingStorageService,
    AnomalyDetectionService,
    HardRulesService,
    BaselineService,
    PatternDetectionService,
    AntiNoiseFilterService,
    AlertService,
    DoctorGateway,
    Web3Service,
    SessionRegistryService,
    SessionDurableLogService,
    SessionReconciliationService,
    BlockchainBatchService,
  ],
  exports: [IotService, Web3Service, SessionRegistryService, SessionDurableLogService],
})
export class IotModule { }
