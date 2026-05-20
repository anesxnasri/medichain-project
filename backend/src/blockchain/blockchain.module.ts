import { Module } from '@nestjs/common';
import { BlockchainIndexerService } from './blockchain.indexer.service';
import { BlockchainService } from './blockchain.service';
import { BlockchainSyncService } from './blockchain.sync.service';
import { MockBlockchainService } from './mock-blockchain.service';

import { RelayerModule } from '../relayer/relayer.module';

@Module({
  imports: [RelayerModule],
  providers: [
    BlockchainIndexerService,
    {
      provide: BlockchainService,
      useClass:
        process.env.NODE_ENV === 'test'
          ? MockBlockchainService
          : BlockchainService,
    },
    BlockchainSyncService,
  ],
  exports: [BlockchainIndexerService, BlockchainService, BlockchainSyncService],
})
export class BlockchainModule {}
