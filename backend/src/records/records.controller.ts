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

  @Get('patient/:patientId')
  async getByPatient(@Param('patientId') patientId: string) {
    return this.recordsService.findByPatientId(patientId);
  }

  @Get('doctor/:doctorId')
  async getByDoctor(@Param('doctorId') doctorId: string) {
    return this.recordsService.findByDoctor(doctorId);
  }

  @Delete(':recordHash/:patientId')
  async deleteRecord(
    @Param('recordHash') recordHash: string,
    @Param('patientId') patientId: string,
  ) {
    return this.recordsService.deleteRecord(recordHash, patientId);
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
    // In a real scenario, req.user.id is the doctor's userId
    return this.recordsService.createRecord(req.user, dto);
  }
}
