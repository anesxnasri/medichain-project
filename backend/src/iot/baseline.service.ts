import { Injectable } from '@nestjs/common';
import { DeviceType } from './dto/iot-payload.dto';
import { BASELINE_CONFIG } from './anomaly.constants';

export interface BaselineStats {
  readings: number[];
  mean: number;
  stdDev: number;
  sampleCount: number;
  isReady: boolean;
}

export interface BaselineResult {
  evaluated: boolean;
  anomaly: boolean;
  severity: 'WARNING' | 'CRITICAL' | null;
  zScore: number | null;
  mean: number | null;
  stdDev: number | null;
  message: string | null;
}

@Injectable()
export class BaselineService {
  private sessionBaselines = new Map<string, Map<DeviceType, BaselineStats>>();

  initSession(sessionId: string): void {
    if (!this.sessionBaselines.has(sessionId)) {
      this.sessionBaselines.set(sessionId, new Map<DeviceType, BaselineStats>());
    }
  }

  clearSession(sessionId: string): void {
    this.sessionBaselines.delete(sessionId);
  }

  addReading(sessionId: string, deviceType: DeviceType, value: number): void {
    this.initSession(sessionId);
    const deviceBaselines = this.sessionBaselines.get(sessionId)!;

    let stats = deviceBaselines.get(deviceType);
    if (!stats) {
      stats = {
        readings: [],
        mean: 0,
        stdDev: 0,
        sampleCount: 0,
        isReady: false,
      };
      deviceBaselines.set(deviceType, stats);
    }

    stats.readings.push(value);
    if (stats.readings.length > BASELINE_CONFIG.rollingWindowSize) {
      stats.readings.shift();
    }

    stats.sampleCount = stats.readings.length;
    
    // Recalculate mean
    const sum = stats.readings.reduce((a, b) => a + b, 0);
    stats.mean = sum / stats.sampleCount;

    // Recalculate stdDev
    if (stats.sampleCount > 1) {
      const variance = stats.readings.reduce((a, b) => a + Math.pow(b - stats.mean, 2), 0) / stats.sampleCount;
      stats.stdDev = Math.sqrt(variance);
    } else {
      stats.stdDev = 0;
    }

    if (!stats.isReady && stats.sampleCount >= BASELINE_CONFIG.minSamplesRequired) {
      stats.isReady = true;
    }
  }

  evaluate(sessionId: string, deviceType: DeviceType, value: number): BaselineResult {
    const deviceBaselines = this.sessionBaselines.get(sessionId);
    if (!deviceBaselines) {
      return this.notReadyResult();
    }

    const stats = deviceBaselines.get(deviceType);
    if (!stats || !stats.isReady) {
      return this.notReadyResult();
    }

    const effectiveStdDev = Math.max(stats.stdDev, BASELINE_CONFIG.minStdDev);
    const zScore = Math.abs(value - stats.mean) / effectiveStdDev;

    let anomaly = false;
    let severity: 'WARNING' | 'CRITICAL' | null = null;
    let message: string | null = null;

    if (zScore > BASELINE_CONFIG.zScoreThresholdCritical) {
      anomaly = true;
      severity = 'CRITICAL';
      message = `Critical Baseline Deviation: ${deviceType} value ${value} (Z-Score: ${zScore.toFixed(2)})`;
    } else if (zScore > BASELINE_CONFIG.zScoreThreshold) {
      anomaly = true;
      severity = 'WARNING';
      message = `Warning Baseline Deviation: ${deviceType} value ${value} (Z-Score: ${zScore.toFixed(2)})`;
    }

    return {
      evaluated: true,
      anomaly,
      severity,
      zScore,
      mean: stats.mean,
      stdDev: stats.stdDev,
      message,
    };
  }

  private notReadyResult(): BaselineResult {
    return {
      evaluated: false,
      anomaly: false,
      severity: null,
      zScore: null,
      mean: null,
      stdDev: null,
      message: 'Baseline not ready',
    };
  }
}
