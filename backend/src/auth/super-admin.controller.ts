import {
  Controller,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { UserManagementService } from './user-management.service';
import { UserRole } from '@prisma/client';

@Controller('super-admin/users')
export class SuperAdminController {
  constructor(private readonly userManagementService: UserManagementService) {}

  @Patch('reassign-role')
  async reassignRole(
    @Body() body: { email: string; newRole: UserRole; extraDetails?: any },
  ) {
    return this.userManagementService.reassignRole(
      body.email,
      body.newRole,
      body.extraDetails,
    );
  }

  @Delete(':email')
  async deactivateUser(@Param('email') email: string) {
    return this.userManagementService.deactivateUser(email);
  }
}
