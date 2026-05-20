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
  constructor(private readonly doctorsService: DoctorsService) { }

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

  @Get('active-sessions')
  async getActiveSessions(@Request() req: any) {
    return this.doctorsService.getActiveSessions(req.user?.id);
  }

  @Get('patient/:patientProfileId')
  async getPatientProfile(
    @Param('patientProfileId') patientProfileId: string,
    @Request() req: any,
  ) {
    return this.doctorsService.getPatientProfile(req.user?.id, patientProfileId);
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

  @Post('sessions/start')
  async startSession(
    @Body() body: { sessionId?: string; patientProfileId?: string },
    @Request() req: any,
  ) {
    const doctorId = req.user?.id;
    const { sessionId, patientProfileId } = body;

    if (!doctorId) {
      throw new Error('Unauthorized: No doctor ID');
    }

    if (!sessionId && !patientProfileId) {
      throw new Error('Bad request: Either sessionId or patientProfileId must be provided');
    }

    return this.doctorsService.startSession(doctorId, sessionId, patientProfileId);
  }

  @Post('sessions/stop')
  async stopSession(
    @Body() body: { sessionId: string },
    @Request() req: any,
  ) {
    return this.doctorsService.stopSession(req.user?.id, body.sessionId);
  }

  @Post('sessions/simulate-anomaly')
  async simulateAnomaly(
    @Body() body: { sessionId: string; deviceType: string; mode: string },
    @Request() req: any,
  ) {
    if (!body.sessionId || !body.deviceType || !body.mode) {
      throw new Error('Bad request: sessionId, deviceType, and mode are required');
    }
    return this.doctorsService.simulateAnomaly(req.user?.id, body.sessionId, body.deviceType, body.mode);
  }
}
