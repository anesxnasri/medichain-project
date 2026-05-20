import { IsNotEmpty, IsString, IsUUID } from 'class-validator';

export class OpenSessionDto {
  /**
   * Must be a valid UUID v4 — the Room's database primary key.
   * Legacy roomCode strings (e.g. "ICU-A") are rejected.
   */
  @IsUUID('4', { message: 'roomId must be a valid UUID v4. Legacy room codes are not accepted.' })
  roomId: string;

  /**
   * Must be a valid UUID v4 — maps to PatientProfile.id (relational FK).
   * Legacy string-based patient identifiers are rejected.
   */
  @IsUUID('4', { message: 'patientProfileId must be a valid UUID v4.' })
  patientProfileId: string;

  /**
   * Must be a valid UUID v4 — maps to Doctor.id (relational FK).
   */
  @IsUUID('4', { message: 'doctorId must be a valid UUID v4.' })
  doctorId: string;
}
