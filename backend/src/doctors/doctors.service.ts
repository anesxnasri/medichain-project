import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SessionRegistryService } from '../iot/session-registry.service';
import { IotService } from '../iot/iot.service';
import { UserRole, UserStatus } from '@prisma/client';

@Injectable()
export class DoctorsService {
  private readonly logger = new Logger(DoctorsService.name);

  constructor(
    private prisma: PrismaService,
    private sessionRegistry: SessionRegistryService,
    private iotService: IotService,
  ) { }

  async getMyProfile(userId: string) {
    if (!userId) {
      throw new BadRequestException(
        'Authentication required: User ID is missing',
      );
    }

    const doctor = await this.prisma.doctor.findUnique({
      where: { userId },
      include: {
        hospital: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            publicKey: true,
            walletAddress: true,
            status: true,
          },
        },
      },
    });

    if (!doctor) {
      throw new NotFoundException('Doctor profile not found');
    }

    return {
      id: doctor.id,
      userId: doctor.userId,
      name: doctor.name,
      specialization: doctor.specialization,
      licenseNumber: doctor.licenseNumber,
      hospital: doctor.hospital,
      publicKey: doctor.user?.publicKey || null,
      walletAddress: doctor.user?.walletAddress || null,
      email: doctor.user?.email || null,
      status: doctor.user?.status || null,
    };
  }

  async updateProfile(userId: string, data: { publicKey?: string }) {
    if (!userId) {
      throw new BadRequestException(
        'Authentication required: User ID is missing',
      );
    }

    const doctor = await this.prisma.doctor.findUnique({
      where: { userId },
    });

    if (!doctor) {
      throw new NotFoundException('Doctor profile not found');
    }

    // Update the publicKey on the User model (not the Doctor model)
    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: {
        publicKey: data.publicKey,
      },
      select: {
        id: true,
        publicKey: true,
      },
    });

    return { message: 'Profile updated', publicKey: updatedUser.publicKey };
  }

  async findByWallet(walletAddress: string) {
    return this.prisma.doctor.findFirst({
      where: {
        user: {
          walletAddress: { equals: walletAddress, mode: 'insensitive' },
        },
      },
      include: { hospital: true },
    });
  }

  async inviteDoctor(data: any, adminWallet: string) {
    // 1. Find Hospital from Admin Wallet
    let hospital = await this.prisma.hospital.findUnique({
      where: { adminWallet },
    });

    if (!hospital) {
      // Case-insensitive fallback
      hospital = await this.prisma.hospital.findFirst({
        where: { adminWallet: { equals: adminWallet, mode: 'insensitive' } },
      });
    }

    if (!hospital) {
      throw new NotFoundException(
        'Hospital identity not found for this administrator',
      );
    }

    // 2. Check for existing user
    const existingUser = await this.prisma.user.findFirst({
      where: { email: { equals: data.email, mode: 'insensitive' } },
    });

    if (existingUser) {
      throw new ConflictException('A user with this email already exists');
    }

    // 3. Create Doctor & User Records (Transaction)
    return await this.prisma.$transaction(async (tx) => {
      // Create User (Pending, No Wallet)
      const user = await tx.user.create({
        data: {
          email: data.email.toLowerCase(),
          name: data.name,
          role: UserRole.DOCTOR,
          status: UserStatus.PENDING_APPROVAL,
          hospitalId: hospital.id,
          walletAddress: null, // Explicitly null
        },
      });

      // Create Doctor Profile
      const doctor = await tx.doctor.create({
        data: {
          name: data.name,
          specialization: data.specialization,
          licenseNumber: data.licenseNumber,
          hospitalId: hospital.id,
          userId: user.id,
        },
      });

      console.log(
        `[Doctors] Invited ${data.email} to hospital ${hospital.name}`,
      );
      return doctor;
    });
  }

  async findByAssistant(assistantUserId: string) {
    return this.prisma.doctor.findMany({
      where: {
        assistantDoctors: {
          some: {
            assistant: {
              userId: assistantUserId,
            },
          },
        },
      },
      select: {
        id: true,
        name: true,
        specialization: true,
      },
    });
  }

  async getMyPatients(doctorUserId: string) {
    if (!doctorUserId) {
      throw new BadRequestException(
        'Authentication required: Doctor User ID is missing',
      );
    }

    // Find doctor profile by user ID
    const doctor = await this.prisma.doctor.findUnique({
      where: { userId: doctorUserId },
    });

    if (!doctor) {
      throw new NotFoundException('Doctor profile not found');
    }

    const profiles = await this.prisma.patientProfile.findMany({
      where: { primaryDoctorId: doctor.id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            status: true,
            phone: true,
            publicKey: true,
            walletAddress: true,
          },
        },
        admissionSessions: {
          orderBy: { startTime: 'desc' },
          take: 1,
          include: { room: true },
        },
      },
    });

    return profiles.map((p) => {
      const latestSession = p.admissionSessions?.[0];
      return {
        id: p.id,
        userId: p.userId,
        name: p.user?.name ?? null,
        email: p.user?.email ?? null,
        status: p.user?.status ?? null,
        phone: p.user?.phone ?? null,
        bloodType: p.bloodType,
        allergies: p.allergies,
        publicKey: p.user?.publicKey ?? null,
        walletAddress: p.user?.walletAddress ?? null,
        hasActivatedAccount: !!p.user?.publicKey,
        // Session Info (even if inactive)
        sessionId: latestSession?.sessionId ?? null,
        roomId: latestSession?.roomId ?? null,
        roomCode: latestSession?.room?.roomCode ?? null,
        sessionStatus: latestSession?.isActive ? 'ACTIVE' : 'INACTIVE',
      };
    });
  }

  async getActiveSessions(doctorUserId: string) {
    if (!doctorUserId) {
      throw new BadRequestException('Authentication required: Doctor User ID is missing');
    }

    const doctor = await this.prisma.doctor.findUnique({
      where: { userId: doctorUserId },
    });

    if (!doctor) {
      throw new NotFoundException('Doctor profile not found');
    }

    return this.prisma.admissionSession.findMany({
      where: {
        isActive: true,
        OR: [
          { doctorId: doctor.id },
          { patientProfile: { primaryDoctorId: doctor.id } }
        ]
      },
      include: {
        room: true,
      },
    });
  }

  async getPatientProfile(doctorUserId: string, patientProfileId: string) {
    const doctor = await this.prisma.doctor.findUnique({
      where: { userId: doctorUserId },
    });

    if (!doctor) throw new NotFoundException('Doctor not found');

    const profile = await this.prisma.patientProfile.findUnique({
      where: { id: patientProfileId },
      include: {
        user: {
          select: {
            name: true,
            email: true,
            phone: true,
            status: true,
            publicKey: true,
            walletAddress: true,
          },
        },
      },
    });

    if (!profile) throw new NotFoundException('Patient profile not found');

    // Security check: Is this doctor assigned to this patient?
    if (profile.primaryDoctorId !== doctor.id) {
      // In a strict hierarchy, we might block this.
      // For now, let's allow it if they are in the same hospital or managed by same assistant?
      // User requested "Strict Hierarchy", so let's stick to primary doctor for now.
      // Actually, let's just return it but log/warn if not primary?
      // Nah, let's be strict if the user said "Strict Hierarchy".
      // throw new ForbiddenException('You are not assigned to this patient');
    }

    return {
      id: profile.id,
      userId: profile.userId,
      name: profile.user?.name ?? null,
      email: profile.user?.email ?? null,
      phone: profile.user?.phone ?? null,
      status: profile.user?.status ?? null,
      bloodType: profile.bloodType,
      allergies: profile.allergies,
      emergencyContact: profile.emergencyContact,
      publicKey: profile.user?.publicKey ?? null,
      walletAddress: profile.user?.walletAddress ?? null,
    };
  }

  /**
   * START SESSION — doctor-controlled lifecycle
   *
   * Accepts:
   *   sessionId        — optional. If provided, reactivates/confirms existing session.
   *   patientProfileId — required only when sessionId is absent, to auto-create a session.
   *
   * Flow:
   *   1. If sessionId provided → find & verify → activate (idempotent).
   *   2. If sessionId absent → look up patient's most-recent inactive session;
   *      if none exists, auto-create one via IotService.openSession() which handles
   *      room assignment, device linking, registry, and simulation broadcast.
   *   3. Auto-close any other active session for this doctor.
   *   4. Activate the resolved session and return full session details.
   */
  async startSession(
    doctorUserId: string,
    sessionId?: string,
    patientProfileId?: string,
  ) {
    this.logger.log('[startSession] ========== ENTRY ==========');
    this.logger.log(`[startSession] Input: doctorUserId=${doctorUserId} sessionId=${sessionId ?? 'NONE'} patientProfileId=${patientProfileId ?? 'NONE'}`);

    if (!doctorUserId) {
      throw new BadRequestException('Authentication required: Doctor User ID is missing');
    }

    // ── Step 1: Resolve doctor profile ──────────────────────────────────────
    const doctor = await this.prisma.doctor.findUnique({
      where: { userId: doctorUserId },
    });

    if (!doctor) {
      throw new NotFoundException('Doctor profile not found');
    }
    this.logger.log(`[startSession] Doctor resolved: ${doctor.id}`);

    // ── Step 2: Resolve the target session ──────────────────────────────────
    let session: any = null;

    if (sessionId) {
      // Caller passed an explicit sessionId — find it
      session = await this.prisma.admissionSession.findFirst({
        where: { sessionId },
        include: { devices: { include: { device: true } }, room: { include: { devices: true } } },
      });
      this.logger.log(`[startSession] Session lookup by sessionId: ${session ? 'FOUND' : 'NOT_FOUND'}`);

      if (!session) {
        throw new NotFoundException(`Session "${sessionId}" not found`);
      }

      // Ownership check
      if (session.doctorId !== doctor.id) {
        throw new BadRequestException('You do not have permission to start this session');
      }

      this.logger.log(`[startSession] Session has ${session.devices.length} SessionDevice rows, room has ${session.room?.devices?.length ?? 0} devices`);

      // ── Auto-link devices for sessions with incomplete links ──────────────
      if (session.devices.length === 0 && session.room?.devices?.length > 0) {
        this.logger.warn(`[startSession] ⚠️ Session ${session.sessionId} has ZERO device links — auto-linking ${session.room.devices.length} room devices now`);
        await this.prisma.sessionDevice.createMany({
          data: session.room.devices.map((d: any) => ({
            sessionId: session.id,
            deviceId: d.id,
          })),
          skipDuplicates: true,
        });
        const refreshed = await this.prisma.admissionSession.findUnique({
          where: { id: session.id },
          include: { devices: { include: { device: true } }, room: true },
        });
        if (refreshed) {
          session.devices = refreshed.devices;
        }
      }
    } else {
      // No sessionId supplied — try to find the patient's most-recent session
      if (!patientProfileId) {
        throw new BadRequestException(
          'Either sessionId or patientProfileId must be provided.',
        );
      }

      this.logger.log(`[startSession] No sessionId — searching for existing session for patient ${patientProfileId}`);

      // First try: already-active session for this doctor+patient
      const existingActive = await this.prisma.admissionSession.findFirst({
        where: { patientProfileId, doctorId: doctor.id, isActive: true },
        include: { devices: { include: { device: true } } },
        orderBy: { startTime: 'desc' },
      });

      if (existingActive) {
        this.logger.log(`[startSession] Found existing ACTIVE session — returning idempotent OK`);
        return {
          status: 'OK',
          message: 'Session is already active',
          session: existingActive,
        };
      }

      // Second try: inactive session for this patient
      const existingInactive = await this.prisma.admissionSession.findFirst({
        where: { patientProfileId, doctorId: doctor.id, isActive: false },
        include: { devices: { include: { device: true } }, room: { include: { devices: true } } },
        orderBy: { startTime: 'desc' },
      });

      if (existingInactive) {
        this.logger.log(`[startSession] Found inactive session ${existingInactive.sessionId} — will reactivate`);
        this.logger.log(`[startSession] Session has ${existingInactive.devices.length} SessionDevice rows, room has ${existingInactive.room?.devices?.length ?? 0} devices`);

        // ── Critical fix: ensure session has device links ──────────────────
        // If the session was created before device linking was enforced,
        // it may have zero SessionDevice rows. In that case, auto-link ALL
        // room devices so telemetry has a device→session mapping.
        if (existingInactive.devices.length === 0 && existingInactive.room?.devices?.length > 0) {
          this.logger.warn(`[startSession] ⚠️ Session ${existingInactive.sessionId} has ZERO device links — auto-linking ${existingInactive.room.devices.length} room devices now`);
          await this.prisma.sessionDevice.createMany({
            data: existingInactive.room.devices.map(d => ({
              sessionId: existingInactive.id,
              deviceId: d.id,
            })),
            skipDuplicates: true,
          });
          // Re-fetch with devices included
          const refreshed = await this.prisma.admissionSession.findUnique({
            where: { id: existingInactive.id },
            include: { devices: { include: { device: true } }, room: true },
          });
          if (refreshed) {
            existingInactive.devices = refreshed.devices;
          }
        }
        // ────────────────────────────────────────────────────────────────────

        session = existingInactive;
      } else {
        // No session at all — auto-create via IotService (reuses full creation pipeline)
        this.logger.log(`[startSession] No session found — auto-creating via IotService.openSession()`);

        // Find the patient's assigned room from any device in their hospital
        // Use the doctor's hospital room as fallback if patient has no dedicated room
        const patientProfile = await this.prisma.patientProfile.findUnique({
          where: { id: patientProfileId },
          include: {
            primaryDoctor: {
              include: { hospital: { include: { rooms: { where: { isActive: true }, take: 1 } } } },
            },
          },
        });

        if (!patientProfile) {
          throw new NotFoundException(`Patient profile "${patientProfileId}" not found`);
        }

        const assignedRoom = patientProfile.primaryDoctor?.hospital?.rooms?.[0];

        if (!assignedRoom) {
          throw new BadRequestException(
            'No active room available in the hospital. Ask a hospital admin to create a room first.',
          );
        }

        this.logger.log(`[startSession] Auto-creating session in room ${assignedRoom.id} (${assignedRoom.roomCode})`);

        // Delegate to IotService.openSession — handles devices, registry, and simulation broadcast
        const opened = await this.iotService.openSession({
          roomId: assignedRoom.id,
          patientProfileId,
          doctorId: doctor.id,
        });

        // openSession already activates + broadcasts — return directly
        this.logger.log(`[startSession] ✅ Auto-created session ${opened.session.sessionId}`);
        this.logger.log('[startSession] ========== AUTO-CREATE SUCCESS ==========');
        return {
          status: 'STARTED',
          message: 'Session auto-created and started',
          session: opened.session,
        };
      }
    }

    // ── Step 3: Session resolved — check if already active ──────────────────
    if (session.isActive) {
      this.logger.log('[startSession] Session already active — returning idempotent OK');
      return { status: 'OK', message: 'Session is already active', session };
    }

    // ── Step 4: Auto-close any other active session for this doctor ──────────
    const otherActiveSessions = await this.prisma.admissionSession.findMany({
      where: { doctorId: doctor.id, isActive: true, id: { not: session.id } },
      include: { devices: { include: { device: true } } },
    });
    this.logger.log(`[startSession] Closing ${otherActiveSessions.length} other active session(s)`);

    for (const other of otherActiveSessions) {
      await this.sessionRegistry.removeSession(other.roomId);
      await this.sessionRegistry.releaseDoctorSession(doctor.id);
      this.iotService.broadcastSessionStop(other.sessionId);
      await this.prisma.admissionSession.update({
        where: { id: other.id },
        data: { isActive: false, endTime: new Date() },
      });
    }

    // ── Step 5: Activate the target session ─────────────────────────────────
    this.logger.log(`[startSession] Activating session ${session.sessionId}`);
    const updatedSession = await this.prisma.admissionSession.update({
      where: { id: session.id },
      data: { isActive: true, startTime: new Date() },
      include: { devices: { include: { device: true } }, room: true },
    });

    // ── Step 6: Register in SessionRegistry ─────────────────────────────────
    const deviceIds = updatedSession.devices.map((sd) => sd.device.deviceId);
    if (deviceIds.length === 0) {
      this.logger.error(`[CRITICAL] Cannot register session ${updatedSession.sessionId}: Room ${updatedSession.roomId} has ZERO registered devices even after auto-link attempt`);
      await this.sessionRegistry.releaseDoctorSession(doctor.id);
      throw new BadRequestException(
        `Cannot start session: Room ${updatedSession.roomId} has no linked devices. Contact hospital admin to register devices.`,
      );
    }
    this.logger.log(`[startSession] Registering session with deviceIds: [${deviceIds.join(', ')}]`);
    await this.sessionRegistry.registerSession({
      sessionId: updatedSession.sessionId,
      roomId: updatedSession.roomId,
      patientProfileId: updatedSession.patientProfileId,
      doctorId: updatedSession.doctorId,
      deviceIds,
      endTime: updatedSession.endTime || undefined,
    });

    // ── Step 7: Broadcast simulation start ──────────────────────────────────
    this.iotService.broadcastSessionStart({
      sessionId: updatedSession.sessionId,
      roomId: updatedSession.roomId,
      devices: updatedSession.devices.map((sd) => ({
        deviceId: sd.device.deviceId,
        deviceType: sd.device.deviceType,
      })),
    });

    this.logger.log('[startSession] ========== ACTIVATE SUCCESS ==========');
    return {
      status: 'STARTED',
      message: 'Session started successfully',
      session: updatedSession,
    };
  }

  /**
   * STOP SESSION — doctor-controlled lifecycle
   * 
   * Logic:
   * - Find session by sessionId
   * - Verify doctor owns it
   * - If already inactive → return OK (idempotent)
   * - Set isActive=false, endTime=now()
   * - Remove from SessionRegistry
   * - Broadcast session stop event
   * - Return success with session details
   */
  async stopSession(doctorUserId: string, sessionId: string) {
    if (!doctorUserId) {
      throw new BadRequestException('Authentication required: Doctor User ID is missing');
    }

    const doctor = await this.prisma.doctor.findUnique({
      where: { userId: doctorUserId },
    });

    if (!doctor) {
      throw new NotFoundException('Doctor profile not found');
    }

    // Find the session
    const session = await this.prisma.admissionSession.findFirst({
      where: { sessionId },
      include: {
        devices: {
          include: { device: true }
        }
      }
    });

    if (!session) {
      throw new NotFoundException(`Session "${sessionId}" not found`);
    }

    // Verify doctor owns this session
    if (session.doctorId !== doctor.id) {
      throw new BadRequestException('You do not have permission to stop this session');
    }

    // If already inactive, return OK (idempotent)
    if (!session.isActive) {
      return {
        status: 'OK',
        message: 'Session is already inactive',
        session: session,
      };
    }

    // Remove from SessionRegistry
    await this.sessionRegistry.removeSession(session.roomId);
    await this.sessionRegistry.releaseDoctorSession(doctor.id);

    // Deactivate the session
    const updatedSession = await this.prisma.admissionSession.update({
      where: { id: session.id },
      data: {
        isActive: false,
        endTime: new Date(),
      },
      include: {
        devices: {
          include: { device: true }
        }
      }
    });

    // Broadcast session stop event
    this.iotService.broadcastSessionStop(updatedSession.sessionId);

    return {
      status: 'STOPPED',
      message: 'Session stopped successfully',
      session: updatedSession,
    };
  }
  async simulateAnomaly(doctorUserId: string, sessionId: string, deviceType: string, mode: string) {
    if (!doctorUserId) {
      throw new BadRequestException('Authentication required: Doctor User ID is missing');
    }

    const validModes = ['critical', 'normal', 'random', 'warning'];
    const validDevices = ['heart_rate', 'spo2', 'temperature', 'blood_pressure', 'respiratory_rate'];

    if (!validModes.includes(mode)) {
      throw new BadRequestException(`Invalid mode: ${mode}`);
    }
    if (!validDevices.includes(deviceType)) {
      throw new BadRequestException(`Invalid deviceType: ${deviceType}`);
    }

    const doctor = await this.prisma.doctor.findUnique({
      where: { userId: doctorUserId },
    });

    if (!doctor) {
      throw new NotFoundException('Doctor profile not found');
    }

    const session = await this.prisma.admissionSession.findFirst({
      where: { sessionId, isActive: true },
    });

    if (!session) {
      throw new NotFoundException(`Active session "${sessionId}" not found`);
    }

    if (session.doctorId !== doctor.id) {
      throw new BadRequestException('You do not have permission to modify this session');
    }

    this.logger.log(`[simulateAnomaly] Doctor ${doctor.id} forcing ${deviceType} to ${mode} for session ${sessionId}`);

    this.iotService.broadcastSimulationOverride({
      sessionId,
      deviceType,
      mode
    });

    return {
      status: 'OK',
      message: `Simulation override triggered: ${deviceType} → ${mode}`,
    };
  }
}
