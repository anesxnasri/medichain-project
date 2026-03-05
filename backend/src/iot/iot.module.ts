import { Module } from '@nestjs/common';
import { IotService } from './iot.service';
import { IotGateway } from './iot.gateway';

@Module({
  providers: [IotService, IotGateway],
  exports: [IotService],
})
export class IotModule {}
