import { Module, forwardRef } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { PinataService } from './pinata.service';
import { MockIpfsService } from './mock-ipfs.service';
import { IpfsProcessor } from './ipfs.processor';
import { PrismaModule } from '../prisma/prisma.module';
import { IotModule } from '../iot/iot.module';

const IpfsProvider = {
  provide: PinataService,
  useClass: process.env.NODE_ENV === 'test' ? MockIpfsService : PinataService,
};

@Module({
  imports: [
    PrismaModule,
    forwardRef(() => IotModule),
    BullModule.forRoot({
      redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379', 10),
      },
    }),
    BullModule.registerQueue({
      name: 'ipfs-upload',
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: true,
        removeOnFail: false,
      },
    }),
  ],
  providers: [IpfsProvider, IpfsProcessor],
  exports: [PinataService, BullModule],
})
export class StorageModule { }
