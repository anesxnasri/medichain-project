import {
  IsString,
  IsUUID,
  IsArray,
  ValidateNested,
  IsOptional,
  IsNumber,
} from 'class-validator';
import { Type } from 'class-transformer';

export class AccessKeyDto {
  @IsUUID()
  userId: string; // Who gets this key?

  @IsString()
  encryptedKey: string; // The wrapped AES key
}

export class CreateRecordDto {
  @IsUUID()
  patientId: string;

  @IsString()
  ipfsCid: string;

  @IsString()
  encryptionHash: string;

  // New Structure: Array of access grants
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AccessKeyDto)
  accessKeys: AccessKeyDto[];

  @IsOptional()
  metadata?: any;

  @IsOptional()
  @IsString()
  recordId?: string;

  @IsOptional()
  @IsString()
  patientIdHash?: string;

  @IsOptional()
  @IsString()
  signature?: string;

  @IsOptional()
  @IsNumber()
  deadline?: number;

  @IsOptional()
  @IsString()
  nonce?: string;
}
