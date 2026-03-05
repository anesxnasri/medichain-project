import { Module } from '@nestjs/common';
import { RecordsService } from './records.service';
import { RecordsController } from './records.controller';
import { RecordsBlockchainService } from './records.blockchain.service';
import { PrismaModule } from '../prisma/prisma.module';
import { RelayerModule } from '../relayer/relayer.module';

@Module({
  imports: [PrismaModule, RelayerModule],
  controllers: [RecordsController],
  providers: [RecordsService, RecordsBlockchainService],
  exports: [RecordsService, RecordsBlockchainService],
})
export class RecordsModule {}
