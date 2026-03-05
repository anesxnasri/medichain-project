import { Module } from '@nestjs/common';
import { BlockchainIndexerService } from './blockchain.indexer.service';
import { BlockchainService } from './blockchain.service';
import { BlockchainSyncService } from './blockchain.sync.service';

import { RelayerModule } from '../relayer/relayer.module';

@Module({
  imports: [RelayerModule],
  providers: [
    BlockchainIndexerService,
    BlockchainService,
    BlockchainSyncService,
  ],
  exports: [BlockchainIndexerService, BlockchainService, BlockchainSyncService],
})
export class BlockchainModule {}
