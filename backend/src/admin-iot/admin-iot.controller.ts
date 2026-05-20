import { Controller, Post, Patch, Get, Body, Param, UseGuards, Req, Delete } from '@nestjs/common';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { AdminIotService } from './admin-iot.service';
import { RegisterDeviceDto, MoveDeviceDto, OpenSessionDto, CloseSessionDto } from './dto/admin-iot.dto';

// Assumption: @Req() req.user contains the decoded JWT with a 'hospitalId' (e.g. valid for Hospital Admins).
export interface AdminRequest extends Request {
  user: {
    id: string;
    role: string;
    hospitalId: string;
  };
}

@Controller('admin/iot')
@UseGuards(RolesGuard)
@Roles('HOSPITAL_ADMIN', 'ASSISTANT')
export class AdminIotController {
  constructor(private readonly adminIotService: AdminIotService) { }

  @Post('devices/register')
  registerDevice(@Req() req: AdminRequest, @Body() dto: RegisterDeviceDto) {
    return this.adminIotService.registerDevice(req.user.hospitalId, dto);
  }

  @Patch('devices/:id/activate')
  activateDevice(@Req() req: AdminRequest, @Param('id') id: string) {
    return this.adminIotService.activateDevice(req.user.hospitalId, id);
  }

  @Patch('devices/:id/move-room')
  moveDevice(@Req() req: AdminRequest, @Param('id') id: string, @Body() dto: MoveDeviceDto) {
    return this.adminIotService.moveDevice(req.user.hospitalId, id, dto);
  }

  @Delete('devices/:id')
  deleteDevice(@Req() req: AdminRequest, @Param('id') id: string) {
    return this.adminIotService.deleteDevice(req.user.hospitalId, id);
  }

  @Get('devices')
  getDevices(@Req() req: AdminRequest) {
    return this.adminIotService.getDevices(req.user.hospitalId);
  }

  @Post('sessions/open')
  openSession(@Req() req: AdminRequest, @Body() dto: OpenSessionDto) {
    return this.adminIotService.openSession(req.user.hospitalId, dto);
  }

  @Post('sessions/close')
  closeSession(@Req() req: AdminRequest, @Body() dto: CloseSessionDto) {
    return this.adminIotService.closeSession(req.user.hospitalId, dto);
  }

  @Get('sessions/active')
  getActiveSessions(@Req() req: AdminRequest) {
    return this.adminIotService.getActiveSessions(req.user.hospitalId);
  }
}
