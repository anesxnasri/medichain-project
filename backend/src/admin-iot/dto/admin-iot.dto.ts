import { IsString, IsNotEmpty, IsOptional, IsBoolean } from 'class-validator';

export class RegisterDeviceDto {
  @IsString()
  @IsNotEmpty()
  deviceId: string;

  @IsString()
  @IsNotEmpty()
  deviceName: string;

  @IsString()
  @IsNotEmpty()
  deviceType: string;

  @IsString()
  @IsNotEmpty()
  roomId: string;

  @IsString()
  @IsNotEmpty()
  publicKey: string;
}

export class MoveDeviceDto {
  @IsString()
  @IsNotEmpty()
  newRoomId: string;
}

export class OpenSessionDto {
  @IsString()
  @IsNotEmpty()
  roomId: string;

  @IsString()
  @IsNotEmpty()
  patientProfileId: string;

  @IsString()
  @IsNotEmpty()
  doctorId: string;

  @IsOptional()
  @IsString()
  endTime?: string;

  @IsOptional()
  @IsString({ each: true })
  deviceIds?: string[];
}

export class CloseSessionDto {
  @IsString()
  @IsNotEmpty()
  roomId: string;
}
