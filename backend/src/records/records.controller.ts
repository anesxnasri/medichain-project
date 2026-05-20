import {
  Controller,
  Get,
  Param,
  Delete,
  Post,
  Body,
  Request,
  Query,
  UseGuards,
} from '@nestjs/common';
import { RecordsService } from './records.service';
import { RecordsBlockchainService } from './records.blockchain.service';
import { CreateRecordDto } from './dto/create-record.dto';
import { WalletVerifiedGuard } from '../auth/wallet-verified.guard';
import { RelayerThrottlerGuard } from '../auth/relayer-throttler.guard';

@Controller('records')
export class RecordsController {
  constructor(
    private readonly recordsService: RecordsService,
    private readonly blockchainService: RecordsBlockchainService,
  ) {}

  @Get()
  async findAll(@Request() req: any) {
    return this.recordsService.findAll(req.user?.id);
  }

  @Get('verify/:id')
  async verifyRecord(
    @Param('id') id: string,
    @Query('ipfsHash') ipfsHash: string,
  ) {
    return this.blockchainService.verifyRecordIntegrity(id, ipfsHash);
  }

  @Get('patient/:patientProfileId')
  async getByPatient(@Param('patientProfileId') patientProfileId: string) {
    return this.recordsService.findByPatientProfileId(patientProfileId);
  }

  @Get('doctor/:doctorId')
  async getByDoctor(@Param('doctorId') doctorId: string) {
    return this.recordsService.findByDoctor(doctorId);
  }

  @Delete(':recordHash/:patientProfileId')
  async deleteRecord(
    @Param('recordHash') recordHash: string,
    @Param('patientProfileId') patientProfileId: string,
  ) {
    return this.recordsService.deleteRecord(recordHash, patientProfileId);
  }

  @Post()
  @UseGuards(WalletVerifiedGuard, RelayerThrottlerGuard)
  async createRecord(@Body() dto: CreateRecordDto, @Request() req: any) {
    console.log(
      '[DEBUG] POST /records hit. User:',
      req.user?.email,
      'ID:',
      req.user?.id,
    );
    const result = await this.recordsService.createRecord(req.user, dto);
    console.log('[DEBUG] POST /records returning:', { 
      recordId: result?.record?.id, 
      syncSuccess: result?.sync?.success,
      txId: result?.sync?.txId 
    });
    return result;
  }
}
