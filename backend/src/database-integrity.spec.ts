import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from './prisma/prisma.service';
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.join(__dirname, '../.env.test') });

describe('Database Integrity Regressions', () => {
  let prisma: PrismaService;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PrismaService],
    }).compile();

    prisma = module.get<PrismaService>(PrismaService);
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('Orphan Record Checks', () => {
    it('should have no AdmissionSessions with missing or deleted Room', async () => {
      const sessions = await prisma.admissionSession.findMany({
        include: { room: true }
      });
      const orphans = sessions.filter(s => !s.room);
      expect(orphans.length).toBe(0);
    });

    it('should have no Devices with missing Room', async () => {
      const devices = await prisma.device.findMany({
        include: { room: true }
      });
      const orphans = devices.filter(d => !d.room);
      expect(orphans.length).toBe(0);
    });

    it('should have no Readings without an active/existent Session', async () => {
      const readings = await prisma.reading.findMany({
        include: { session: true }
      });
      const orphans = readings.filter(r => !r.session);
      expect(orphans.length).toBe(0);
    });

    it('should have no Anomalies without an active/existent Session', async () => {
      const anomalies = await prisma.anomaly.findMany({
        include: { session: true }
      });
      const orphans = anomalies.filter(a => !a.session);
      expect(orphans.length).toBe(0);
    });

    it('should have no Appointments missing a Doctor or Patient', async () => {
      const appointments = await prisma.appointment.findMany({
        include: { doctor: true, patientProfile: true }
      });
      const orphans = appointments.filter(a => !a.doctor || !a.patientProfile);
      expect(orphans.length).toBe(0);
    });
  });

  describe('Foreign Key & Relation Integrity', () => {
    it('should ensure all PatientProfiles point to valid Users', async () => {
      // In Prisma, required relations are enforced at DB level. 
      // We can check if any exist with a missing relation (theoretical check)
      const profiles = await prisma.patientProfile.findMany({
        include: { user: true }
      });
      const orphans = profiles.filter(p => !p.user);
      expect(orphans.length).toBe(0);
    });

    it('should ensure Doctors are linked to valid Hospitals', async () => {
      const doctors = await prisma.doctor.findMany({
        include: { hospital: true }
      });
      const orphans = doctors.filter(d => !d.hospital);
      expect(orphans.length).toBe(0);
    });
    
    it('should catch cross-hospital data leakage (Room in Hospital A, Session in Room B)', async () => {
        // This checks if a session's room belongs to a different hospital than the session's doctor
        const sessions = await prisma.admissionSession.findMany({
            include: { room: true, doctor: true }
        });
        
        const leaks = sessions.filter(s => s.room.hospitalId !== s.doctor.hospitalId);
        expect(leaks.length).toBe(0);
    });
  });
});
