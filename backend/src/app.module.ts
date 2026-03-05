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
import configuration from './utils/configuration';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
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
        { path: 'auth/register-pending', method: RequestMethod.POST },
        { path: 'auth/claim-credentials/:idHash', method: RequestMethod.GET },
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
      );
  }
}
