import {
  Controller,
  Post,
  Body,
  Get,
  UseGuards,
  Req,
  Patch,
  Headers,
} from '@nestjs/common';
import { HospitalsService } from './hospitals.service';

@Controller('hospitals')
export class HospitalsController {
  constructor(private readonly hospitalsService: HospitalsService) {}

  @Post('invite')
  async invite(@Body() data: any, @Req() req: any) {
    const inviterWallet =
      req.user?.walletAddress || '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
    return this.hospitalsService.inviteHospital(data, inviterWallet);
  }

  @Get('staff')
  async getStaff(@Req() req: any, @Headers('x-wallet-address') wallet: string) {
    // Preference: JWT user wallet, fallback to manual header for testing
    const adminWallet = req.user?.walletAddress || wallet;
    return this.hospitalsService.getStaff(adminWallet);
  }

  @Post('invite-doctor')
  async inviteDoctor(
    @Body() data: any,
    @Req() req: any,
    @Headers('x-wallet-address') wallet: string,
  ) {
    const adminWallet = req.user?.walletAddress || wallet || data.adminWallet;
    return this.hospitalsService.inviteDoctor(data, adminWallet);
  }

  @Post('invite-assistant')
  async inviteAssistant(
    @Body() data: any,
    @Req() req: any,
    @Headers('x-wallet-address') wallet: string,
  ) {
    const adminWallet = req.user?.walletAddress || wallet || data.adminWallet;
    return this.hospitalsService.inviteAssistant(data, adminWallet);
  }

  @Patch('assign-assistant')
  async assignAssistant(@Body() data: any) {
    return this.hospitalsService.assignAssistant(data);
  }

  @Get('invitations')
  async getInvitations() {
    return this.hospitalsService.getInvitations();
  }

  @Get('requests')
  async getJoinRequests() {
    return this.hospitalsService.getJoinRequests();
  }

  @Post('approve-request')
  async approveRequest(
    @Body() data: any,
    @Req() req: any,
    @Headers('x-wallet-address') wallet: string,
  ) {
    const adminWallet = req.user?.walletAddress || wallet || data.adminWallet;
    return this.hospitalsService.approveRequest(adminWallet, data);
  }

  @Get()
  async getHospitals() {
    return this.hospitalsService.getRegisteredHospitals();
  }
}
