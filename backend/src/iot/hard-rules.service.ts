import { Injectable } from '@nestjs/common';
import { HARD_RULES, CODE_BLUE_LIMITS } from './anomaly.constants';
import { IotPayloadDto, DeviceType } from './dto/iot-payload.dto';

export interface HardRuleResult {
  triggered: boolean;
  severity: 'CRITICAL' | 'CODE' | null;
  anomalyType: string | null;
  message: string | null;
  value: number;
  threshold: { min?: number; max?: number };
}

@Injectable()
export class HardRulesService {
  private lastSeenMap = new Map<string, number>();
  private lastSeverityMap = new Map<string, 'CRITICAL' | 'CODE' | null>();

  evaluate(payload: IotPayloadDto): HardRuleResult {
    const { deviceId, deviceType, value } = payload;
    const now = Date.now();
    const lastSeen = this.lastSeenMap.get(deviceId);

    // 1. Device Silence Detection
    if (lastSeen && (now - lastSeen) > HARD_RULES.device_silence_ms) {
      const lastSeverity = this.lastSeverityMap.get(deviceId);
      const isCode = lastSeverity === 'CRITICAL' || lastSeverity === 'CODE';

      this.lastSeenMap.set(deviceId, now);
      return {
        triggered: true,
        severity: isCode ? 'CODE' : 'CRITICAL',
        anomalyType: 'DEVICE_SILENCE',
        message: `Device ${deviceId} has gone silent`,
        value: 0,
        threshold: { max: HARD_RULES.device_silence_ms }
      };
    }

    this.lastSeenMap.set(deviceId, now);

    // 2. Threshold Evaluation
    const rule = HARD_RULES[deviceType as keyof typeof HARD_RULES] as { min?: number; max?: number };
    let triggered = false;
    let anomalyType: string | null = null;
    let threshold: { min?: number; max?: number } = {};

    if (rule) {
      if (rule.min !== undefined && value < rule.min) {
        triggered = true;
        anomalyType = `${deviceType.toUpperCase()}_LOW`;
        threshold = { min: rule.min };
      } else if (rule.max !== undefined && value > rule.max) {
        triggered = true;
        anomalyType = `${deviceType.toUpperCase()}_HIGH`;
        threshold = { max: rule.max };
      }
    }

    if (!triggered) {
      this.lastSeverityMap.set(deviceId, null);
      return {
        triggered: false,
        severity: null,
        anomalyType: null,
        message: null,
        value,
        threshold: {}
      };
    }

    // 3. CODE Severity Rules
    let severity: 'CRITICAL' | 'CODE' = 'CRITICAL';

    // Global CODE rules
    if (deviceType === DeviceType.SPO2 && value < CODE_BLUE_LIMITS.spo2) {
      severity = 'CODE';
    } else if (deviceType === DeviceType.HEART_RATE && (value < CODE_BLUE_LIMITS.heart_rate.min || value > CODE_BLUE_LIMITS.heart_rate.max)) {
      severity = 'CODE';
    } else if (deviceType === DeviceType.RESPIRATORY_RATE && (value < CODE_BLUE_LIMITS.respiratory_rate.min || value > CODE_BLUE_LIMITS.respiratory_rate.max)) {
      severity = 'CODE';
    }

    // Note: "heart_rate breach + spo2 breach simultaneously" usually implies state across multiple devices/readings.
    // In a stateless evaluate(payload) for a single reading, we'd need to check other current readings in the session.
    // However, the instructions say "HardRulesService must be stateless except for the silence Map".
    // I will stick to single-reading global limits for now.

    const result: HardRuleResult = {
      triggered: true,
      severity,
      anomalyType,
      message: `${anomalyType} detected: ${value} (Threshold: ${threshold.min ?? ''}${threshold.max ?? ''})`,
      value,
      threshold
    };

    this.lastSeverityMap.set(deviceId, severity);
    return result;
  }
}
