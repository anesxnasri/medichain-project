import { Test, TestingModule } from '@nestjs/testing';
import { PatternDetectionService } from './pattern-detection.service';
import { DeviceType } from './dto/iot-payload.dto';
import { PATTERN_CONFIG } from './anomaly.constants';

describe('PatternDetectionService', () => {
  let service: PatternDetectionService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PatternDetectionService],
    }).compile();

    service = module.get<PatternDetectionService>(PatternDetectionService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('Condition: Insufficient data', () => {
    it('should return evaluated: false if not enough points', () => {
      const sessionId = 'session-1';
      const deviceType = DeviceType.HEART_RATE;
      const now = Date.now();

      for (let i = 0; i < PATTERN_CONFIG.minReadingsInWindow - 1; i++) {
        service.addPoint(sessionId, deviceType, 70, now + i * 60000);
      }

      const result = service.evaluate(sessionId, deviceType);
      expect(result.evaluated).toBe(false);
    });
  });

  describe('Trend Detection', () => {
    it('should detect a rising trend (TREND_UP) with CRITICAL severity', () => {
      const sessionId = 'session-trend';
      const deviceType = DeviceType.HEART_RATE;
      const now = Date.now();

      // Slope of 1.2 bpm/min
      for (let i = 0; i < 10; i++) {
        service.addPoint(sessionId, deviceType, 70 + (i * 1.2), now + i * 60000);
      }

      const result = service.evaluate(sessionId, deviceType);
      expect(result.anomaly).toBe(true);
      expect(result.patternType).toBe('TREND_UP');
      expect(result.severity).toBe('CRITICAL');
      expect(result.slopePerMinute).toBeCloseTo(1.2);
    });

    it('should detect a falling trend (TREND_DOWN) with WARNING severity', () => {
      const sessionId = 'session-trend-down';
      const deviceType = DeviceType.HEART_RATE;
      const now = Date.now();

      // Slope of -0.6 bpm/min
      for (let i = 0; i < 10; i++) {
        service.addPoint(sessionId, deviceType, 100 - (i * 0.6), now + i * 60000);
      }

      const result = service.evaluate(sessionId, deviceType);
      expect(result.anomaly).toBe(true);
      expect(result.patternType).toBe('TREND_DOWN');
      expect(result.severity).toBe('WARNING');
      expect(result.slopePerMinute).toBeCloseTo(-0.6);
    });
  });

  describe('Sustained High Value Detection', () => {
    it('should detect SUSTAINED_HIGH for values above IMPORTANT mark', () => {
      const sessionId = 'session-sustained';
      const deviceType = DeviceType.HEART_RATE; // CRITICAL MAX is 150, IMPORTANT ~135
      const now = Date.now();

      // 25 minutes of sustained high values (140)
      for (let i = 0; i < 25; i++) {
        service.addPoint(sessionId, deviceType, 140, now + i * 60000);
      }

      const result = service.evaluate(sessionId, deviceType);
      expect(result.anomaly).toBe(true);
      expect(result.patternType).toBe('SUSTAINED_HIGH');
      expect(result.severity).toBe('CRITICAL'); // > 20 mins
    });
  });

  describe('Sliding Window', () => {
    it('should remove points older than windowSizeMinutes', () => {
      const sessionId = 'session-window';
      const deviceType = DeviceType.HEART_RATE;
      const now = Date.now();
      const sixtyOneMinsAgo = now - (61 * 60000);

      service.addPoint(sessionId, deviceType, 70, sixtyOneMinsAgo);
      service.addPoint(sessionId, deviceType, 70, now);

      // Access private field for verification
      const points = (service as any).windows.get(sessionId).get(deviceType);
      expect(points.length).toBe(1);
      expect(points[0].timestamp).toBe(now);
    });
  });
});
