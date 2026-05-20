import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bull';
import { AnomalyDetectionService } from './anomaly-detection.service';
import { HardRulesService } from './hard-rules.service';
import { BaselineService } from './baseline.service';
import { PatternDetectionService } from './pattern-detection.service';
import { AntiNoiseFilterService } from './anti-noise-filter.service';
import { AlertService } from './alert.service';
import { PrismaService } from '../prisma/prisma.service';
import { DeviceType, IotPayloadDto } from './dto/iot-payload.dto';
import { ANTI_NOISE_CONFIG, BASELINE_CONFIG } from './anomaly.constants';

describe('Phase 3: Anomaly Engine Integration Tests', () => {
  let service: AnomalyDetectionService;
  let hardRules: HardRulesService;
  let baseline: BaselineService;
  let pattern: PatternDetectionService;
  let filter: AntiNoiseFilterService;
  let alertService: AlertService;
  let prisma: PrismaService;

  const sessionId = 'test-session-p3';
  const roomId = 'room-101';
  const deviceId = 'hr-sensor-001';

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnomalyDetectionService,
        HardRulesService,
        BaselineService,
        PatternDetectionService,
        AntiNoiseFilterService,
        {
          provide: AlertService,
          useValue: { dispatchAlert: jest.fn().mockResolvedValue(undefined) },
        },
        {
          provide: getQueueToken('ipfs-upload'),
          useValue: { add: jest.fn().mockResolvedValue(undefined) },
        },
        {
          provide: PrismaService,
          useValue: {
            anomaly: { create: jest.fn().mockImplementation((args) => ({ id: 'new-anomaly-id', ...args.data })) },
          },
        },
      ],
    }).compile();

    service = module.get<AnomalyDetectionService>(AnomalyDetectionService);
    hardRules = module.get<HardRulesService>(HardRulesService);
    baseline = module.get<BaselineService>(BaselineService);
    pattern = module.get<PatternDetectionService>(PatternDetectionService);
    filter = module.get<AntiNoiseFilterService>(AntiNoiseFilterService);
    alertService = module.get<AlertService>(AlertService);
    prisma = module.get<PrismaService>(PrismaService);

    jest.clearAllMocks();
  });

  const createPayload = (value: number, type: DeviceType, ts?: string): IotPayloadDto => ({
    deviceId,
    deviceType: type,
    value,
    unit: type === DeviceType.HEART_RATE ? 'bpm' : '%',
    timestamp: ts || new Date().toISOString(),
    signature: 'mock-sig',
  });

  describe('3.5.1 — Hard Rule Immediate Trigger', () => {
    it('should trigger Layer 1 and STOP before L2/L3', async () => {
      const payload = createPayload(160, DeviceType.HEART_RATE); // Breach > 150
      
      const spyL2 = jest.spyOn(baseline, 'evaluate');
      const spyL3 = jest.spyOn(pattern, 'evaluate');
      
      // We bypass filter for Hard Rule bypass check in our logic or if bypass is true.
      // But 160 is not a bypass (bypass is <30 or >180).
      // So it will hit filter. Let's make filter allow it.
      jest.spyOn(filter, 'shouldAlert').mockReturnValue({ allow: true, reason: 'ALLOWED' });

      await service.analyze(payload, { sessionId, roomId, patientProfileId: 'test-patient-profile-id' }, 'CRITICAL');

      expect(prisma.anomaly.create).toHaveBeenCalled();
      expect(alertService.dispatchAlert).toHaveBeenCalled();
      expect(spyL2).not.toHaveBeenCalled();
      expect(spyL3).not.toHaveBeenCalled();
    });
  });

  describe('3.5.2 — Baseline Anomaly Detection', () => {
    it('should pass L1 and trigger L2 when baseline is ready', async () => {
      // Seed baseline
      for (let i = 0; i < BASELINE_CONFIG.minSamplesRequired; i++) {
        baseline.addReading(sessionId, DeviceType.HEART_RATE, 75);
      }

      const payload = createPayload(110, DeviceType.HEART_RATE); // High Z-score, but L1 is 150
      const spyL3 = jest.spyOn(pattern, 'evaluate');

      jest.spyOn(filter, 'shouldAlert').mockReturnValue({ allow: true, reason: 'ALLOWED' });

      await service.analyze(payload, { sessionId, roomId, patientProfileId: 'test-patient-profile-id' }, 'CRITICAL');

      expect(prisma.anomaly.create).toHaveBeenCalled();
      expect(alertService.dispatchAlert).toHaveBeenCalled();
      expect(spyL3).not.toHaveBeenCalled();
    });
  });

  describe('3.5.3 — Pattern Trend Detection', () => {
    it('should pass L1/L2 and trigger L3 for rising slope', async () => {
      // Setup: L1=150
      // We need to bypass L2. A value that is high but within 2.5 Z-scores.
      // Mean 80. Value 90. (Diff 10). If mean is 80 and we have enough variation, Z-score < 2.5
      for (let i = 0; i < 20; i++) {
        baseline.addReading(sessionId, DeviceType.HEART_RATE, i % 2 === 0 ? 95 : 65); // Mean 80, StdDev ~15. 
      }
      
      const now = Date.now();
      // rising slope 70 -> 90 over 10 mins (2 bpm/min)
      for (let i = 0; i < 10; i++) {
        pattern.addPoint(sessionId, DeviceType.HEART_RATE, 70 + (i * 2), now + i * 60000);
      }

      const payload = createPayload(90, DeviceType.HEART_RATE);
      jest.spyOn(filter, 'shouldAlert').mockReturnValue({ allow: true, reason: 'ALLOWED' });

      await service.analyze(payload, { sessionId, roomId, patientProfileId: 'test-patient-profile-id' }, 'CRITICAL');

      expect(prisma.anomaly.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
            anomalyType: 'L3_TREND_UP'
        })
      }));
      expect(alertService.dispatchAlert).toHaveBeenCalled();
    });
  });

  describe('3.5.4 — Spike Suppression', () => {
    it('should suppress isolated critical reading alert', async () => {
      const payload = createPayload(160, DeviceType.HEART_RATE);
      
      // Filter logic: first time is spike
      const result = await service.analyze(payload, { sessionId, roomId, patientProfileId: 'test-patient-profile-id' }, 'CRITICAL');

      expect(prisma.anomaly.create).toHaveBeenCalled(); // Still saved to DB
      expect(alertService.dispatchAlert).not.toHaveBeenCalled();
    });
  });

  describe('3.5.5 — Sustained Anomaly Allowed', () => {
    it('should allow alert if anomaly is sustained > 10s', async () => {
      const payload = createPayload(160, DeviceType.HEART_RATE);
      
      // First hit (spike suppressed)
      await service.analyze(payload, { sessionId, roomId, patientProfileId: 'test-patient-profile-id' }, 'CRITICAL');
      
      // Manipulate buffer for sustain
      const bufferKey = `${sessionId}:${DeviceType.HEART_RATE}`;
      (filter as any).anomalyBuffer.get(bufferKey)[0].detectedAt = Date.now() - 11000;

      await service.analyze(payload, { sessionId, roomId, patientProfileId: 'test-patient-profile-id' }, 'CRITICAL');

      expect(alertService.dispatchAlert).toHaveBeenCalled();
    });
  });

  describe('3.5.6 — Duplicate Alert Suppression', () => {
    it('should suppress duplicate alerts within 5 mins', async () => {
      const payload = createPayload(160, DeviceType.HEART_RATE);
      
      // 1. Dispatch first alert (Mocking bypass to speed up)
      jest.spyOn(filter, 'shouldAlert').mockReturnValue({ allow: true, reason: 'ALLOWED' });
      await service.analyze(payload, { sessionId, roomId, patientProfileId: 'test-patient-profile-id' }, 'CRITICAL');
      expect(alertService.dispatchAlert).toHaveBeenCalledTimes(1);

      // Record alert in filter (happens in analyze)
      // filter.recordAlert(sessionId, 'HEART_RATE_HIGH', Date.now());

      // 2. Second hit immediately
      jest.spyOn(filter, 'shouldAlert').mockRestore(); // Use real logic now
      // Re-seed buffer for sustain but hit deduplication
      const bufferKey = `${sessionId}:${DeviceType.HEART_RATE}`;
      (filter as any).anomalyBuffer.set(bufferKey, [{ detectedAt: Date.now() - 11000, severity: 'CRITICAL', anomalyType: 'HEART_RATE_HIGH', value: 160 }]);
      
      await service.analyze(payload, { sessionId, roomId, patientProfileId: 'test-patient-profile-id' }, 'CRITICAL');

      expect(alertService.dispatchAlert).toHaveBeenCalledTimes(1); // Still 1
    });
  });

  describe('3.5.7 — Hard Rule Bypass Filter', () => {
    it('should bypass filter for SPO2 < 85%', async () => {
      const payload = createPayload(83, DeviceType.SPO2);
      
      await service.analyze(payload, { sessionId, roomId, patientProfileId: 'test-patient-profile-id' }, 'CRITICAL');

      expect(alertService.dispatchAlert).toHaveBeenCalled();
      // Should not have checked sustain (first hit would be spike if not for bypass)
    });
  });
});
