import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { UserManagementService } from './user-management.service';
import { SuperAdminController } from './super-admin.controller';
import { BlockchainModule } from '../blockchain/blockchain.module';
import { JwtModule } from '@nestjs/jwt';
import { IdentityResolverService } from './identity-resolver.service';
import { PatientsModule } from '../patients/patients.module';

@Module({
  imports: [
    BlockchainModule,
    PatientsModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'medichain-secret-key-2026',
      signOptions: { expiresIn: '7d' },
    }),
  ],
  controllers: [AuthController, SuperAdminController],
  providers: [AuthService, UserManagementService, IdentityResolverService],
  exports: [AuthService, UserManagementService, IdentityResolverService, JwtModule],
})
export class AuthModule { }
