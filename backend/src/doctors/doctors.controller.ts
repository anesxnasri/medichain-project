import {
  Controller,
  Get,
  Param,
  Post,
  Patch,
  Body,
  Headers,
  Request,
} from '@nestjs/common';
import { DoctorsService } from './doctors.service';

@Controller('doctors')
export class DoctorsController {
  constructor(private readonly doctorsService: DoctorsService) {}

  @Get('profile/me')
  async getMyProfile(@Request() req: any) {
    return this.doctorsService.getMyProfile(req.user?.id);
  }

  @Patch('profile')
  async updateProfile(
    @Body() body: { publicKey?: string },
    @Request() req: any,
  ) {
    return this.doctorsService.updateProfile(req.user?.id, body);
  }

  @Get('my-patients')
  async getMyPatients(@Request() req: any) {
    return this.doctorsService.getMyPatients(req.user?.id);
  }

  @Get('patient/:userId')
  async getPatientProfile(
    @Param('userId') patientUserId: string,
    @Request() req: any,
  ) {
    return this.doctorsService.getPatientProfile(req.user?.id, patientUserId);
  }

  @Get(':wallet')
  async getByWallet(@Param('wallet') wallet: string) {
    return this.doctorsService.findByWallet(wallet);
  }

  @Post('invite')
  async invite(@Body() data: any, @Headers('x-wallet-address') wallet: string) {
    // Fallback for getting admin wallet from headers if not in body
    return this.doctorsService.inviteDoctor(data, wallet);
  }
}
