import { IsNotEmpty, IsString, IsNumber, IsEnum, IsISO8601, IsHexadecimal, IsUUID } from 'class-validator';

export enum DeviceType {
    HEART_RATE = 'heart_rate',
    SPO2 = 'spo2',
    BLOOD_PRESSURE = 'blood_pressure',
    TEMPERATURE = 'temperature',
    RESPIRATORY_RATE = 'respiratory_rate',
}

export class IotPayloadDto {
    @IsString()
    @IsNotEmpty()
    deviceId: string;

    @IsEnum(DeviceType)
    @IsNotEmpty()
    deviceType: DeviceType;

    @IsNumber()
    value: number;

    @IsString()
    @IsNotEmpty()
    unit: string;

    @IsISO8601()
    timestamp: string;

    @IsString()
    @IsHexadecimal()
    @IsNotEmpty()
    signature: string;
}
