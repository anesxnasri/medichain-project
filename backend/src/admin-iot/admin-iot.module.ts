import { Module } from '@nestjs/common';
import { AdminIotController } from './admin-iot.controller';
import { AdminIotService } from './admin-iot.service';
import { PrismaModule } from '../prisma/prisma.module';
import { IotModule } from '../iot/iot.module';

@Module({
  imports: [PrismaModule, IotModule], // Ensure auth module/guards are loaded globally or imported here
  controllers: [AdminIotController],
  providers: [AdminIotService],
  exports: [AdminIotService],
})
export class AdminIotModule { }
