import {
  Controller,
  Post,
  Body,
  HttpException,
  HttpStatus,
  Get,
  UseGuards,
  Req,
} from '@nestjs/common';
import { RelayerService } from './relayer.service';
import type { ForwardRequest } from './relayer.service';
import { RelayerThrottlerGuard } from '../auth/relayer-throttler.guard';

@Controller('relayer')
export class RelayerController {
  constructor(private readonly relayerService: RelayerService) { }

  @Post('forward')
  @UseGuards(RelayerThrottlerGuard)
  async forward(@Body() request: ForwardRequest) {
    try {
      return await this.relayerService.relayTransaction(request);
    } catch (error) {
      throw new HttpException(
        {
          status: HttpStatus.BAD_REQUEST,
          error: error.message,
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Get('status')
  async getStatus() {
    const balance = await this.relayerService.getRelayerBalance();
    return {
      active: true,
      relayerBalance: balance,
      message: 'Relayer is online and ready to pump gas ⛽',
    };
  }

  @Get('my-relayer')
  async getMyRelayer(@Req() req: any) {
    // This will return the relayer address associated with the user's hospital
    const hospitalId = req.user?.hospitalId;
    const relayerAddress = await this.relayerService.getRelayerAddressForHospital(hospitalId);
    return {
      hospitalId,
      relayerAddress,
      isDedicated: !!hospitalId
    };
  }
}
