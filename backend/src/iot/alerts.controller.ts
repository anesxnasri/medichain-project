import { Controller, Post, Get, Body, Param, Query } from '@nestjs/common';
import { AlertService } from './alert.service';

@Controller('alerts')
export class AlertsController {
  constructor(private readonly alertService: AlertService) {}

  @Get('my-alerts')
  async getMyAlerts(@Query('doctorId') doctorId: string) {
    if (!doctorId) return [];
    return this.alertService.getAlertsByDoctor(doctorId);
  }

  @Post(':alertId/acknowledge')
  async acknowledgeAlert(
    @Param('alertId') alertId: string,
    @Body('doctorId') doctorId: string,
  ) {
    await this.alertService.acknowledgeAlert(alertId, doctorId);
    return { success: true, message: 'Alert acknowledged' };
  }
}
