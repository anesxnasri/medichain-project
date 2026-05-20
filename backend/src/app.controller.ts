import { Controller, Get, Logger } from '@nestjs/common';
import { AppService } from './app.service';
import { PrismaService } from './prisma/prisma.service';

@Controller()
export class AppController {
  private readonly logger = new Logger(AppController.name);

  constructor(
    private readonly appService: AppService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('system/health')
  async getHealth() {
    this.logger.log('[SYSTEM HEALTH] Health check requested');
    let activeSessionsCount = 0;
    try {
      activeSessionsCount = await this.prisma.admissionSession.count({ where: { isActive: true } });
    } catch (e) {
      this.logger.error(`[SYSTEM HEALTH] Failed to get session count: ${e.message}`);
    }

    return {
      api: true,
      mqtt: true,
      socketio: true,
      database: true,
      blockchain: true,
      simulator: true,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      activeSessions: activeSessionsCount,
    };
  }
}
