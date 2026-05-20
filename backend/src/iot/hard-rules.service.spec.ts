import { Test, TestingModule } from '@nestjs/testing';
import { HardRulesService } from './hard-rules.service';
import { DeviceType, IotPayloadDto } from './dto/iot-payload.dto';
import { HARD_RULES, CODE_BLUE_LIMITS } from './anomaly.constants';

describe('HardRulesService', () => {
  let service: HardRulesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [HardRulesService],
    }).compile();

    service = module.get<HardRulesService>(HardRulesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('Threshold Breaches', () => {
    it('should trigger HEART_RATE_LOW for value below min (40)', () => {
      const payload: IotPayloadDto = {
        deviceId: 'dev1',
        deviceType: DeviceType.HEART_RATE,
        value: 35,
        unit: 'bpm',
        timestamp: new Date().toISOString(),
        signature: 'mock-sig',
      };
      const result = service.evaluate(payload);
      expect(result.triggered).toBe(true);
      expect(result.anomalyType).toBe('HEART_RATE_LOW');
      expect(result.severity).toBe('CRITICAL');
    });

    it('should trigger HEART_RATE_HIGH for value above max (150)', () => {
      const payload: IotPayloadDto = {
        deviceId: 'dev1',
        deviceType: DeviceType.HEART_RATE,
        value: 160,
        unit: 'bpm',
        timestamp: new Date().toISOString(),
        signature: 'mock-sig',
      };
      const result = service.evaluate(payload);
      expect(result.triggered).toBe(true);
      expect(result.anomalyType).toBe('HEART_RATE_HIGH');
      expect(result.severity).toBe('CRITICAL');
    });

    it('should trigger SPO2_LOW for value below min (88)', () => {
      const payload: IotPayloadDto = {
        deviceId: 'dev2',
        deviceType: DeviceType.SPO2,
        value: 87,
        unit: '%',
        timestamp: new Date().toISOString(),
        signature: 'mock-sig',
      };
      const result = service.evaluate(payload);
      expect(result.triggered).toBe(true);
      expect(result.anomalyType).toBe('SPO2_LOW');
      expect(result.severity).toBe('CRITICAL');
    });

    it('should trigger TEMPERATURE_HIGH for value above max (41)', () => {
      const payload: IotPayloadDto = {
        deviceId: 'dev3',
        deviceType: DeviceType.TEMPERATURE,
        value: 41.5,
        unit: '°C',
        timestamp: new Date().toISOString(),
        signature: 'mock-sig',
      };
      const result = service.evaluate(payload);
      expect(result.triggered).toBe(true);
      expect(result.anomalyType).toBe('TEMPERATURE_HIGH');
      expect(result.severity).toBe('CRITICAL');
    });
  });

  describe('CODE Severity', () => {
    it('should trigger CODE for SPO2 < 85%', () => {
      const payload: IotPayloadDto = {
        deviceId: 'dev2',
        deviceType: DeviceType.SPO2,
        value: 84,
        unit: '%',
        timestamp: new Date().toISOString(),
        signature: 'mock-sig',
      };
      const result = service.evaluate(payload);
      expect(result.triggered).toBe(true);
      expect(result.severity).toBe('CODE');
    });

    it('should trigger CODE for extreme Heart Rate (< 30)', () => {
      const payload: IotPayloadDto = {
        deviceId: 'dev1',
        deviceType: DeviceType.HEART_RATE,
        value: 25,
        unit: 'bpm',
        timestamp: new Date().toISOString(),
        signature: 'mock-sig',
      };
      const result = service.evaluate(payload);
      expect(result.triggered).toBe(true);
      expect(result.severity).toBe('CODE');
    });

    it('should trigger CODE for extreme Respiratory Rate (> 50)', () => {
      const payload: IotPayloadDto = {
        deviceId: 'dev4',
        deviceType: DeviceType.RESPIRATORY_RATE,
        value: 55,
        unit: 'breaths/min',
        timestamp: new Date().toISOString(),
        signature: 'mock-sig',
      };
      const result = service.evaluate(payload);
      expect(result.triggered).toBe(true);
      expect(result.severity).toBe('CODE');
    });
  });

  describe('Device Silence', () => {
    it('should detect device silence after 60 seconds', async () => {
      const deviceId = 'silent-dev';
      const payload: IotPayloadDto = {
        deviceId,
        deviceType: DeviceType.TEMPERATURE,
        value: 36.5,
        unit: '°C',
        timestamp: new Date().toISOString(),
        signature: 'mock-sig',
      };

      // First reading
      service.evaluate(payload);

      // Fast forward time by 61 seconds
      jest.useFakeTimers();
      jest.setSystemTime(Date.now() + 61000);

      const result = service.evaluate(payload);
      expect(result.triggered).toBe(true);
      expect(result.anomalyType).toBe('DEVICE_SILENCE');
      expect(result.severity).toBe('CRITICAL');

      jest.useRealTimers();
    });

    it('should escalate DEVICE_SILENCE to CODE if last reading was CRITICAL', () => {
      const deviceId = 'critical-then-silent';
      const criticalPayload: IotPayloadDto = {
        deviceId,
        deviceType: DeviceType.HEART_RATE,
        value: 160, // BREACH
        unit: 'bpm',
        timestamp: new Date().toISOString(),
        signature: 'mock-sig',
      };

      // First reading (CRITICAL)
      service.evaluate(criticalPayload);

      // Fast forward time
      jest.useFakeTimers();
      jest.setSystemTime(Date.now() + 61000);

      const result = service.evaluate(criticalPayload);
      expect(result.triggered).toBe(true);
      expect(result.anomalyType).toBe('DEVICE_SILENCE');
      expect(result.severity).toBe('CODE');

      jest.useRealTimers();
    });
  });

  describe('No Breach', () => {
    it('should return triggered: false for normal readings', () => {
      const payload: IotPayloadDto = {
        deviceId: 'dev1',
        deviceType: DeviceType.HEART_RATE,
        value: 70,
        unit: 'bpm',
        timestamp: new Date().toISOString(),
        signature: 'mock-sig',
      };
      const result = service.evaluate(payload);
      expect(result.triggered).toBe(false);
      expect(result.severity).toBe(null);
    });
  });
});
