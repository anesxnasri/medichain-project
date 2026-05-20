import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { randomUUID } from 'crypto';

async function trigger() {
  if (!process.env.DATABASE_URL) return;
  const urlParsed = new URL(process.env.DATABASE_URL as string);
  const pool = new Pool({
    user: urlParsed.username, password: urlParsed.password, host: urlParsed.hostname,
    port: parseInt(urlParsed.port || '5432'), database: urlParsed.pathname.substring(1).split('?')[0]
  });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    console.log('🚀 Triggering UNASSIGNED alert...');
    const hospital = await prisma.hospital.findFirst() || await prisma.hospital.create({
        data: { id: randomUUID(), name: 'Test Hosp', location: 'Loc' }
    });

    const room = await prisma.room.create({
       data: { id: randomUUID(), roomCode: 'EMPTY-ROOM-' + randomUUID().substring(0,4), name: 'Empty', hospitalId: hospital.id }
    });

    const docUser = await prisma.user.create({ data: { id: randomUUID(), role: 'DOCTOR' }});
    const doctor = await prisma.doctor.create({
        data: { id: randomUUID(), userId: docUser.id, name: 'Ignored Doc', specialization: 'None', hospitalId: hospital.id }
    });

    const user = await prisma.user.create({ data: { id: randomUUID(), role: 'PATIENT' }});
    const patient = await prisma.patientProfile.create({
        data: { id: randomUUID(), userId: user.id, bloodType: 'O' }
    });

    const session = await prisma.admissionSession.create({
        data: {
            id: randomUUID(), sessionId: 'SESS-' + randomUUID().substring(0,4),
            roomId: room.id, patientProfileId: patient.id, doctorId: doctor.id, 
            isActive: true, startTime: new Date()
        }
    });

    const alert = await prisma.alertRecord.create({
      data: {
        id: randomUUID(), sessionId: session.sessionId, roomId: room.id,
        doctorId: null, status: 'UNASSIGNED', patientName: 'Edge Case Patient',
        patientProfileId: patient.id, anomalyType: 'HEART_RATE_MONITOR',
        severity: 'CRITICAL', roomCode: room.roomCode, value: 0, unit: 'OFFLINE', sentAt: new Date()
      }
    });
    console.log('🎉 UNASSIGNED Alert created:', alert.id);
  } finally {
    await prisma.$disconnect();
    pool.end();
  }
}
trigger();
