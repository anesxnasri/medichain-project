import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { randomUUID } from 'crypto';

async function trigger() {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is not defined in environment');
    return;
  }
  const urlParsed = new URL(process.env.DATABASE_URL as string);
  const pool = new Pool({
    user: urlParsed.username,
    password: urlParsed.password,
    host: urlParsed.hostname,
    port: parseInt(urlParsed.port || '5432'),
    database: urlParsed.pathname.substring(1).split('?')[0],
  });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    console.log('🚀 Starting manual anomaly trigger...');

    let hospital = await prisma.hospital.findFirst();
    if (!hospital) {
      hospital = await prisma.hospital.create({
        data: { id: randomUUID(), name: 'Test Hospital', location: 'Main St' }
      });
    }

    let room = await prisma.room.findFirst({ where: { roomCode: 'ICU-101' } });
    if (!room) {
      room = await prisma.room.create({
        data: { id: randomUUID(), roomCode: 'ICU-101', name: 'ICU Room 1', hospitalId: hospital.id }
      });
    }

    let doctor = await prisma.doctor.findFirst({ where: { department: 'ICU' } });
    if (!doctor) {
      const user = await prisma.user.create({
          data: { id: randomUUID(), email: 'testdoctor@medichain.com', name: 'Dr. Test', role: 'DOCTOR' }
      });
      doctor = await prisma.doctor.create({
        data: {
          id: randomUUID(),
          name: 'Dr. Test',
          email: 'testdoctor@medichain.com',
          department: 'ICU',
          specialization: 'ICU',
          userId: user.id,
          hospitalId: hospital.id,
        }
      });
    }

    const now = new Date();
    await prisma.onCallSchedule.create({
      data: {
        id: randomUUID(),
        roomId: room.id,
        doctorId: doctor.id,
        department: 'ICU',
        isActive: true,
        startTime: new Date(now.getTime() - 3600000),
        endTime: new Date(now.getTime() + 3600000)
      }
    });

    let patient = await prisma.patientProfile.findFirst({ include: { user: true } });
    if (!patient) {
        const pUser = await prisma.user.create({
            data: { id: randomUUID(), email: 'patient@medichain.com', name: 'Test Patient', role: 'PATIENT' }
        });
        patient = await prisma.patientProfile.create({
            data: { id: randomUUID(), userId: pUser.id, bloodType: 'O+' },
            include: { user: true }
        });
    }

    const logicalSessionId = 'SESSION-' + randomUUID().substring(0,8);
    const session = await prisma.admissionSession.create({
        data: {
            id: randomUUID(),
            sessionId: logicalSessionId,
            roomId: room.id,
            patientProfileId: patient.id,
            doctorId: doctor.id,
            isActive: true,
            startTime: new Date()
        }
    });

    const alert = await prisma.alertRecord.create({
      data: {
        id: randomUUID(),
        sessionId: session.sessionId,
        roomId: room.id,
        doctorId: doctor.id,
        status: 'SENT',
        patientName: patient.user?.name || 'Unknown',
        patientProfileId: patient.id,
        anomalyType: 'HEART_RATE_MONITOR',
        severity: 'CRITICAL',
        roomCode: room.roomCode,
        value: 120,
        unit: 'bpm',
        sentAt: new Date()
      }
    });

    console.log('🎉 Alert created in DB:', alert.id);
    console.log('Doctor ID:', doctor.id);
    console.log('Session ID:', session.sessionId);

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await prisma.$disconnect();
    pool.end();
  }
}

trigger();
