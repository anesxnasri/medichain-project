import { Test, TestingModule } from '@nestjs/testing';
import { AntiNoiseFilterService } from './anti-noise-filter.service';
import { DeviceType } from './dto/iot-payload.dto';
import { ANTI_NOISE_CONFIG } from './anomaly.constants';

describe('AntiNoiseFilterService', () => {
  let service: AntiNoiseFilterService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [AntiNoiseFilterService],
    }).compile();

    service = module.get<AntiNoiseFilterService>(AntiNoiseFilterService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('Spike Suppression', () => {
    it('should suppress spike (SPIKE_SUPPRESSED) on first detection', () => {
      const sessionId = 'session-1';
      const anomaly = { severity: 'CRITICAL', anomalyType: 'HR_HIGH', value: 160 };
      
      const result = service.shouldAlert(sessionId, DeviceType.HEART_RATE, anomaly);
      expect(result.allow).toBe(false);
      expect(result.reason).toBe('SPIKE_SUPPRESSED');
    });

    it('should allow sustained anomaly after minSustainedSeconds', async () => {
      const sessionId = 'session-1';
      const anomaly = { severity: 'CRITICAL', anomalyType: 'HR_HIGH', value: 160 };

      jest.useFakeTimers();

      // First detection (spike)
      service.shouldAlert(sessionId, DeviceType.HEART_RATE, anomaly);

      // Fast forward time by 11 seconds
      jest.advanceTimersByTime(11000);

      const result = service.shouldAlert(sessionId, DeviceType.HEART_RATE, anomaly);
      expect(result.allow).toBe(true);
      expect(result.reason).toBe('SUSTAINED');

      jest.useRealTimers();
    });
  });

  describe('Deduplication', () => {
    it('should suppress duplicate alerts within window', () => {
      const sessionId = 'session-1';
      const anomalyType = 'HR_HIGH';
      const now = Date.now();

      service.recordAlert(sessionId, anomalyType, now);

      const anomaly = { severity: 'CRITICAL', anomalyType, value: 160 };
      const result = service.shouldAlert(sessionId, DeviceType.HEART_RATE, anomaly);
      
      expect(result.allow).toBe(false);
      expect(result.reason).toBe('DUPLICATE_SUPPRESSED');
    });
  });

  describe('Hard Rule Bypass', () => {
    it('should bypass filter for SPO2 < 85%', () => {
      const sessionId = 'session-1';
      const anomaly = { severity: 'CODE', anomalyType: 'SPO2_LOW', value: 84 };
      
      const result = service.shouldAlert(sessionId, DeviceType.SPO2, anomaly);
      expect(result.allow).toBe(true);
      expect(result.reason).toBe('HARD_RULE_BYPASS');
    });

    it('should bypass filter for extreme heart rate', () => {
      const sessionId = 'session-1';
      const anomaly = { severity: 'CODE', anomalyType: 'HR_HIGH', value: 181 };
      
      const result = service.shouldAlert(sessionId, DeviceType.HEART_RATE, anomaly);
      expect(result.allow).toBe(true);
      expect(result.reason).toBe('HARD_RULE_BYPASS');
    });

    it('should bypass filter for DEVICE_SILENCE', () => {
      const sessionId = 'session-1';
      const anomaly = { severity: 'CRITICAL', anomalyType: 'DEVICE_SILENCE', value: 0 };
      
      const result = service.shouldAlert(sessionId, DeviceType.HEART_RATE, anomaly);
      expect(result.allow).toBe(true);
      expect(result.reason).toBe('HARD_RULE_BYPASS');
    });
  });

  describe('Multi-Sensor Correlation', () => {
    it('should confirm CODE alert via correlation', () => {
      const sessionId = 'session-code';
      
      jest.useFakeTimers();
      const ts = Date.now();

      // Record a reading for another device
      service.recordReading(sessionId, DeviceType.TEMPERATURE, 37, ts);

      const anomaly = { severity: 'CODE', anomalyType: 'HR_HIGH', value: 160 };
      
      // Sustain it first to avoid SPIKE_SUPPRESSED
      service.shouldAlert(sessionId, DeviceType.HEART_RATE, anomaly);
      
      // Fast forward time by 11 seconds
      jest.advanceTimersByTime(11000);

      const result = service.shouldAlert(sessionId, DeviceType.HEART_RATE, anomaly);
      expect(result.allow).toBe(true);
      expect(result.reason).toBe('CONFIRMED_BY_CORRELATION');

      jest.useRealTimers();
    });
  });
});
