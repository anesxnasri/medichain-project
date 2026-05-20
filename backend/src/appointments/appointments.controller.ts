import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  Put,
  UseGuards,
  Query,
  Request,
  InternalServerErrorException,
  BadRequestException,
} from '@nestjs/common';
import { AppointmentsService } from './appointments.service';

@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  // 0. Doctor creates instant walk-in consultation
  @Post('walk-in')
  async createWalkIn(@Request() req: any, @Body() body: { patientProfileId: string }) {
    const doctorWallet = req.user?.walletAddress;
    return this.appointmentsService.createWalkIn(doctorWallet, body.patientProfileId);
  }

  // 1. Doctor requests follow-up
  @Post('request')
  async requestFollowUp(
    @Request() req: any,
    @Body()
    body: {
      patientProfileId: string;
      suggestedDate: string;
      priority?: string;
      timeframe?: string;
      notes?: string;
    },
  ) {
    // The doctor identity is derived from the authenticated session (wallet address)
    const doctorWallet = req.user?.walletAddress;

    return this.appointmentsService.requestFollowUp(
      doctorWallet,
      body.patientProfileId,
      body.suggestedDate,
      body.notes,
      body.priority,
      body.timeframe,
    );
  }

  // 2. Assistant gets tasks
  @Get('tasks')
  async getDepartmentTasks(@Query('assistantId') assistantId: string) {
    return this.appointmentsService.getDepartmentTasks(assistantId);
  }

  // 3. Assistant schedules appointment
  @Put(':id/schedule')
  async scheduleAppointment(
    @Param('id') id: string,
    @Body() body: { appointment_date: string; assistantId?: string },
    @Request() req: any,
  ) {
    try {
      // 1. Validation
      if (!body.appointment_date) {
        throw new BadRequestException('Appointment date is required');
      }

      const selectedDate = new Date(body.appointment_date);
      if (isNaN(selectedDate.getTime())) {
        throw new BadRequestException('Invalid date format provided');
      }

      if (selectedDate < new Date()) {
        throw new BadRequestException('Appointment date cannot be in the past');
      }

      // 2. Identity extraction
      const assistantWallet = req.user?.walletAddress || body.assistantId;

      if (!assistantWallet) {
        throw new BadRequestException(
          'Assistant or Doctor identity missing from session',
        );
      }

      // 3. Execution
      return await this.appointmentsService.scheduleAppointment(
        assistantWallet,
        id,
        body.appointment_date,
      );
    } catch (err) {
      const error = err as { message?: string; status?: number };
      console.error(
        '[Schedule] Validation or Finalization failed:',
        error.message ?? String(err),
      );
      // Re-throw Nest exceptions so they return correct status (e.g., 404)
      if (error.status) throw err;
      throw new InternalServerErrorException(
        'Server Error during appointment scheduling',
      );
    }
  }

  // 4. Assistant confirms attendance
  @Put('confirm/:id')
  async confirmAttendance(
    @Param('id') id: string,
    @Body() body: { assistantId: string },
  ) {
    return this.appointmentsService.confirmAttendance(body.assistantId, id);
  }

  // 5. Doctor gets their appointments
  @Get('my-appointments')
  async getMyAppointments(@Request() req: any, @Query('status') status?: any) {
    return this.appointmentsService.getMyAppointments(
      req.user?.walletAddress,
      status,
    );
  }

  // 6. General query: GET /appointments?patientProfileId=...&status=...&doctorId=...
  @Get()
  async findAll(
    @Query() query: Record<string, string | undefined>,
    @Query('patientProfileId') patientProfileId?: string,
    @Query('status') status?: string,
    @Query('doctorId') doctorId?: string,
  ) {
    return this.appointmentsService.findAll(patientProfileId, status, doctorId);
  }

  // 7. Get appointment by ID
  @Get(':id')
  async getAppointmentById(@Param('id') id: string) {
    return this.appointmentsService.getAppointmentById(id);
  }

  // 7. Complete appointment
  @Put(':id/complete')
  async completeAppointment(@Param('id') id: string) {
    return this.appointmentsService.completeAppointment(id);
  }
}
