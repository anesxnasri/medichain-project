const { PrismaClient } = require('@prisma/client');

async function main() {
  const prisma = new PrismaClient();
  try {
    console.log('--- IoT MVP SETUP ---');
    
    // 1. Ensure Hospital
    let hospital = await prisma.hospital.findFirst();
    if (!hospital) {
      console.log('Creating default hospital...');
      hospital = await prisma.hospital.create({
        data: {
          name: 'MVP Hospital',
          location: 'Localhost',
          isActive: true,
        }
      });
    }
    console.log('Hospital ID:', hospital.id);

    // 2. Ensure Room
    let room = await prisma.room.findFirst({ where: { hospitalId: hospital.id } });
    if (!room) {
      console.log('Creating default room...');
      room = await prisma.room.create({
        data: {
          roomCode: 'MVP-01',
          name: 'MVP Room',
          hospitalId: hospital.id,
          isActive: true,
        }
      });
    }
    console.log('Room ID:', room.id);

    // 3. Ensure Device (dev01)
    const publicKey = '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEASEkl8sZXpLPRDbXVWvMGvLnLnYaZWF/UCsYCdmfxxHQ=\n-----END PUBLIC KEY-----';
    const deviceId = 'dev01';
    
    let device = await prisma.device.findUnique({ where: { deviceId } });
    if (!device) {
      console.log('Registering device dev01...');
      device = await prisma.device.create({
        data: {
          deviceId,
          deviceName: 'MVP Device 01',
          deviceType: 'heart_rate',
          roomId: room.id,
          publicKey,
          isActive: true,
        }
      });
    } else {
      console.log('Device dev01 already registered.');
      // Update room to match our room
      await prisma.device.update({
        where: { id: device.id },
        data: { roomId: room.id }
      });
    }
    console.log('Device registered to Room:', room.roomCode);
    console.log('Setup Complete.');
  } catch (e) {
    console.error('Setup failed:', e);
  } finally {
    await prisma.$disconnect();
  }
}

main();
