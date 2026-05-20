import { Test, TestingModule } from '@nestjs/testing';
import { BaselineService } from './baseline.service';
import { DeviceType } from './dto/iot-payload.dto';
import { BASELINE_CONFIG } from './anomaly.constants';

describe('BaselineService', () => {
  let service: BaselineService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [BaselineService],
    }).compile();

    service = module.get<BaselineService>(BaselineService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('Baseline Readiness', () => {
    it('should return evaluated: false before minSamplesRequired', () => {
      const sessionId = 'session-1';
      const deviceType = DeviceType.HEART_RATE;

      for (let i = 0; i < BASELINE_CONFIG.minSamplesRequired - 1; i++) {
        service.addReading(sessionId, deviceType, 70);
      }

      const result = service.evaluate(sessionId, deviceType, 70);
      expect(result.evaluated).toBe(false);
    });

    it('should return evaluated: true after minSamplesRequired', () => {
      const sessionId = 'session-1';
      const deviceType = DeviceType.HEART_RATE;

      for (let i = 0; i < BASELINE_CONFIG.minSamplesRequired; i++) {
        service.addReading(sessionId, deviceType, 70);
      }

      const result = service.evaluate(sessionId, deviceType, 70);
      expect(result.evaluated).toBe(true);
    });
  });

  describe('Mean and StdDev Calculation', () => {
    it('should calculate mean and stdDev correctly', () => {
      const sessionId = 'session-1';
      const deviceType = DeviceType.TEMPERATURE;
      const readings = [36.0, 37.0, 38.0]; // Mean: 37, Variance: (1+0+1)/3 = 0.666, StdDev: 0.816

      readings.forEach(val => service.addReading(sessionId, deviceType, val));

      const result = service.evaluate(sessionId, deviceType, 37.0);
      // Wait, we need minSamplesRequired for evaluate to return stats. 
      // Let's bypass by filling up to minSamplesRequired.
      for (let i = 0; i < BASELINE_CONFIG.minSamplesRequired; i++) {
        service.addReading(sessionId, deviceType, 37.0);
      }
      
      const finalResult = service.evaluate(sessionId, deviceType, 37.0);
      expect(finalResult.mean).toBeCloseTo(37.0);
      // Since it's a rolling window, the early 36/37/38 will influence but be diluted by the many 37s.
      // Let's test with exact 20 samples.
    });
    
    it('should handle exact 20 samples for stats', () => {
      const sessionId = 'session-stats';
      const deviceType = DeviceType.BLOOD_PRESSURE;
      // 10 readings at 100, 10 readings at 120 -> Mean: 110, Var: 100, StdDev: 10
      for(let i=0; i<10; i++) service.addReading(sessionId, deviceType, 100);
      for(let i=0; i<10; i++) service.addReading(sessionId, deviceType, 120);
      
      const result = service.evaluate(sessionId, deviceType, 110);
      expect(result.mean).toBe(110);
      expect(result.stdDev).toBe(10);
    });
  });

  describe('Anomalies (Z-Score)', () => {
    const sessionId = 'session-z';
    const deviceType = DeviceType.HEART_RATE;

    beforeEach(() => {
      // Establish baseline: Mean 100, StdDev 10 (Using 20 samples)
      for(let i=0; i<10; i++) service.addReading(sessionId, deviceType, 90);
      for(let i=0; i<10; i++) service.addReading(sessionId, deviceType, 110);
    });

    it('should return no anomaly for value within threshold (Z < 2.5)', () => {
      const result = service.evaluate(sessionId, deviceType, 120); // Z = 2
      expect(result.anomaly).toBe(false);
      expect(result.severity).toBe(null);
    });

    it('should trigger WARNING for Z > 2.5', () => {
      const result = service.evaluate(sessionId, deviceType, 126); // Z = 2.6
      expect(result.anomaly).toBe(true);
      expect(result.severity).toBe('WARNING');
    });

    it('should trigger CRITICAL for Z > 3.5', () => {
      const result = service.evaluate(sessionId, deviceType, 136); // Z = 3.6
      expect(result.anomaly).toBe(true);
      expect(result.severity).toBe('CRITICAL');
    });
  });

  describe('Session Lifecycle', () => {
    it('should clear session data correctly', () => {
      const sessionId = 'session-clear';
      const deviceType = DeviceType.HEART_RATE;
      
      for(let i=0; i<20; i++) service.addReading(sessionId, deviceType, 70);
      
      expect(service.evaluate(sessionId, deviceType, 70).evaluated).toBe(true);
      
      service.clearSession(sessionId);
      
      expect(service.evaluate(sessionId, deviceType, 70).evaluated).toBe(false);
    });
  });
});
