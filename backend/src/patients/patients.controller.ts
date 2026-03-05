import {
  Controller,
  Get,
  Request,
  UseGuards,
  Patch,
  Body,
} from '@nestjs/common';
import { PatientsService } from './patients.service';

@Controller('patient')
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @Get('profile')
  async getProfile(@Request() req: any) {
    // In a real scenario, req.user is populated by a JwtAuthGuard
    const userId = req.user?.id;
    return this.patientsService.getProfile(userId);
  }

  @Patch('profile')
  async updateProfile(
    @Request() req: any,
    @Body() body: { publicKey: string },
  ) {
    const userId = req.user?.id;
    return this.patientsService.updateProfile(userId, body);
  }

  @Get('appointments')
  async getAppointments(@Request() req: any) {
    const userId = req.user?.id;
    return this.patientsService.getAppointments(userId);
  }

  @Get('records')
  async getRecords(@Request() req: any) {
    const userId = req.user?.id;
    return this.patientsService.getRecords(userId);
  }
}
