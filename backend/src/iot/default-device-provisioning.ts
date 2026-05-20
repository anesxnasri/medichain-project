import { Logger } from '@nestjs/common';
import { generateKeyPairSync } from 'crypto';
import { access, mkdir, readFile, writeFile } from 'fs/promises';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';

export interface RoomTelemetrySeed {
  id: string;
  roomCode: string;
}

export interface ProvisionedDevice {
  id: string;
  deviceId: string;
  deviceName: string;
  deviceType: string;
  roomId: string;
  isActive: boolean;
}

const SIMULATOR_KEYS_DIR = path.resolve(process.cwd(), '..', 'iot_simulation', 'keys');

const DEFAULT_DEVICE_BLUEPRINTS = [
  { suffix: 'HEART_RATE_MONITOR', deviceType: 'heart_rate', label: 'Heart Rate Monitor' },
  { suffix: 'PULSE_OXIMETER', deviceType: 'spo2', label: 'Pulse Oximeter' },
  { suffix: 'THERMOMETER', deviceType: 'temperature', label: 'Thermometer' },
] as const;

function sanitizeSeed(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_');
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function ensureSimulatorKeyPair(deviceId: string): Promise<string> {
  await mkdir(SIMULATOR_KEYS_DIR, { recursive: true });

  const privateKeyPath = path.join(SIMULATOR_KEYS_DIR, `${deviceId}_private.pem`);
  const publicKeyPath = path.join(SIMULATOR_KEYS_DIR, `${deviceId}_public.pem`);

  if ((await fileExists(privateKeyPath)) && (await fileExists(publicKeyPath))) {
    return await readFile(publicKeyPath, 'utf8');
  }

  const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
    publicKeyEncoding: {
      format: 'pem',
      type: 'spki',
    },
    privateKeyEncoding: {
      format: 'pem',
      type: 'pkcs8',
    },
  });

  await writeFile(privateKeyPath, privateKey, 'utf8');
  await writeFile(publicKeyPath, publicKey, 'utf8');
  return publicKey;
}

export function buildDefaultDeviceSpecs(room: RoomTelemetrySeed): Array<{
  deviceId: string;
  deviceName: string;
  deviceType: string;
  isActive: boolean;
}> {
  const roomSeed = sanitizeSeed(room.roomCode);

  return DEFAULT_DEVICE_BLUEPRINTS.map((blueprint) => ({
    deviceId: `${roomSeed}-${blueprint.suffix}`,
    deviceName: `${room.roomCode} ${blueprint.label}`,
    deviceType: blueprint.deviceType,
    isActive: true,
  }));
}

/**
 * Standard device types that every room should have.
 * The IotService.openSession() uses this same set to check completeness.
 */
export const STANDARD_DEVICE_TYPES = new Set(['heart_rate', 'spo2', 'temperature']);

export async function provisionDefaultTelemetryDevices(
  prisma: PrismaService,
  room: RoomTelemetrySeed,
  logger?: Logger,
): Promise<ProvisionedDevice[]> {
  const existingDevices = await prisma.device.findMany({
    where: { roomId: room.id },
    orderBy: { createdAt: 'asc' },
  });

  const existingTypes = new Set(existingDevices.map(d => d.deviceType));
  const missingTypes = [...DEFAULT_DEVICE_BLUEPRINTS].filter(
    bp => !existingTypes.has(bp.deviceType),
  );

  // All standard types present — return existing as-is
  if (missingTypes.length === 0) {
    return existingDevices as ProvisionedDevice[];
  }

  const allDevices: ProvisionedDevice[] = existingDevices as ProvisionedDevice[];
  const specs = buildDefaultDeviceSpecs(room);
  const createdDevices: ProvisionedDevice[] = [];

  for (const spec of specs) {
    // Skip if this type already exists in the room
    if (existingTypes.has(spec.deviceType)) {
      continue;
    }

    const duplicate = await prisma.device.findUnique({
      where: { deviceId: spec.deviceId },
    });

    if (duplicate) {
      if (duplicate.roomId === room.id) {
        logger?.warn(
          `[AUTO-SEED] roomId=${room.id} roomCode=${room.roomCode} deviceId=${spec.deviceId} already exists in this room; leaving as-is`,
        );
      } else {
        logger?.warn(
          `[AUTO-SEED] roomId=${room.id} roomCode=${room.roomCode} deviceId=${spec.deviceId} already exists in roomId=${duplicate.roomId}; skipping legacy duplicate`,
        );
      }
      continue;
    }

    const publicKey = await ensureSimulatorKeyPair(spec.deviceId);
    const device = await prisma.device.create({
      data: {
        deviceId: spec.deviceId,
        deviceName: spec.deviceName,
        deviceType: spec.deviceType,
        roomId: room.id,
        publicKey,
        isActive: spec.isActive,
      },
    });

    const provisioned: ProvisionedDevice = {
      id: device.id,
      deviceId: device.deviceId,
      deviceName: device.deviceName,
      deviceType: device.deviceType,
      roomId: device.roomId,
      isActive: device.isActive,
    };
    createdDevices.push(provisioned);
    allDevices.push(provisioned);
    logger?.log(
      `[AUTO-SEED] roomId=${room.id} roomCode=${room.roomCode} deviceId=${device.deviceId} deviceType=${device.deviceType} (missing type provisioned)`,
    );
  }

  logger?.log(
    `[AUTO-SEED] roomId=${room.id} roomCode=${room.roomCode} total=${allDevices.length} provisioned=${createdDevices.length} existing=${existingDevices.length}`,
  );

  return allDevices;
}
