import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Query,
  Param,
  UseGuards,
  Request,
} from '@nestjs/common';
import { AppointmentRequestsService } from '../appointments/appointment-requests.service';
import { AppointmentsService } from '../appointments/appointments.service';
import { PatientsService } from '../patients/patients.service';
import { AssistantService } from './assistant.service';

@Controller('assistant')
export class AssistantController {
  constructor(
    private requestService: AppointmentRequestsService,
    private appointmentService: AppointmentsService,
    private patientService: PatientsService,
    private assistantService: AssistantService,
  ) {}

  // FEATURE 1: TASKS
  @Get('tasks')
  async getTasks(@Request() req: any) {
    return this.assistantService.getTasks(req.user?.id);
  }

  @Post('tasks/:id/complete')
  async completeTask(@Param('id') id: string) {
    return this.assistantService.completeTask(id);
  }

  // FEATURE 2: CONFIRMATION LIST
  @Get('appointments/tomorrow')
  async getTomorrowAppointments(@Request() req: any) {
    // We'll update the AppointmentsService to handle req.user.id if needed
    // but for now let's assume we can get assistantId from req.user
    return this.appointmentService.getTomorrowAppointments(req.user?.id);
  }

  // NEW: Get Doctors managed by this assistant
  @Get('doctors')
  async getMyDoctors(@Request() req: any) {
    return this.assistantService.getManagedDoctors(req.user?.id);
  }

  // NEW: Get all patients managed by doctors under this assistant
  @Get('all-patients')
  async getAllPatients(@Request() req: any) {
    return this.patientService.getPatientsForAssistant(req.user?.id);
  }

  // FEATURE 3: INVITE PATIENT
  @Post('invite')
  async invitePatient(
    @Body()
    body: {
      email: string;
      fullName: string;
      phone: string;
      hospitalId?: string;
      doctorId: string;
    },
    @Request() req: any,
  ) {
    const hId = body.hospitalId || req.user?.hospitalId;
    return this.patientService.invitePatient(
      body.email,
      body.fullName,
      hId,
      body.doctorId,
      body.phone,
    );
  }
}
