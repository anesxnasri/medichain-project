import {
  Module,
  MiddlewareConsumer,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { BlockchainModule } from './blockchain/blockchain.module';
import { RecordsModule } from './records/records.module';
import { RecordsController } from './records/records.controller';
import { DoctorsController } from './doctors/doctors.controller';
import { DoctorsService } from './doctors/doctors.service';
import { HospitalsController } from './hospitals/hospitals.controller';
import { HospitalsService } from './hospitals/hospitals.service';
import { AuthModule } from './auth/auth.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { IotModule } from './iot/iot.module';
import { StorageModule } from './storage/storage.module';
import { StatsModule } from './stats/stats.module';
import { AssistantModule } from './assistant/assistant.module';
import { PatientsModule } from './patients/patients.module';
import { DoctorsModule } from './doctors/doctors.module';
import { RelayerModule } from './relayer/relayer.module';
import { WalletAuthMiddleware } from './auth/wallet-auth.middleware';
import { AssistantController } from './assistant/assistant.controller';
import { PatientsController } from './patients/patients.controller';
import { AuthController } from './auth/auth.controller';
import { AppointmentsController } from './appointments/appointments.controller';

import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { RoomModule } from './room/room.module';
import { RpcProxyModule } from './rpc-proxy/rpc-proxy.module';
import { AdminIotModule } from './admin-iot/admin-iot.module';
import { AdminIotController } from './admin-iot/admin-iot.controller';
import { RoomController } from './room/room.controller';
import configuration from './utils/configuration';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: process.env.NODE_ENV === 'test' ? '.env.test' : '.env',
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        ttl: 3600000, // 1 hour
        limit: 5,     // 5 requests
      },
    ]),
    PrismaModule,
    BlockchainModule,
    AuthModule,
    AppointmentsModule,
    IotModule,
    StatsModule,
    AssistantModule,
    PatientsModule,
    DoctorsModule,
    RecordsModule,
    RelayerModule,
    RoomModule,
    RpcProxyModule,
    AdminIotModule,
  ],
  controllers: [AppController, HospitalsController],
  providers: [AppService, HospitalsService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Apply wallet auth middleware to all routes that need req.user
    consumer
      .apply(WalletAuthMiddleware)
      .exclude(
        { path: 'auth/validate-session', method: RequestMethod.POST },
        { path: 'auth/validate-wallet-session', method: RequestMethod.POST },
        { path: 'auth/verify', method: RequestMethod.POST },
        { path: 'auth/nonce', method: RequestMethod.GET },
        { path: 'auth/register-pending', method: RequestMethod.POST },
        { path: 'auth/claim-credentials/:idHash', method: RequestMethod.GET },
        { path: 'auth/claim-account', method: RequestMethod.POST },
        { path: 'auth/challenge/:address', method: RequestMethod.GET },
        { path: 'auth/me', method: RequestMethod.GET },
        { path: 'auth/link-wallet', method: RequestMethod.POST },
      )
      .forRoutes(
        DoctorsController,
        PatientsController,
        AssistantController,
        RecordsController,
        AuthController,
        AppointmentsController,
        HospitalsController,
        RoomController,
        AdminIotController,
      );
  }
}
