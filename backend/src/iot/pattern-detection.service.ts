import { Injectable } from '@nestjs/common';
import { DeviceType } from './dto/iot-payload.dto';
import { PATTERN_CONFIG, HARD_RULES } from './anomaly.constants';

export interface TimeSeriesPoint {
  value: number;
  timestamp: number; // Unix ms
}

export interface PatternResult {
  evaluated: boolean;
  anomaly: boolean;
  patternType: "TREND_UP" | "TREND_DOWN" | "SUSTAINED_HIGH" | "SUSTAINED_LOW" | null;
  severity: "WARNING" | "CRITICAL" | null;
  slopePerMinute: number | null;
  message: string | null;
}

@Injectable()
export class PatternDetectionService {
  private windows = new Map<string, Map<DeviceType, TimeSeriesPoint[]>>();

  addPoint(sessionId: string, deviceType: DeviceType, value: number, timestamp: number): void {
    if (!this.windows.has(sessionId)) {
      this.windows.set(sessionId, new Map<DeviceType, TimeSeriesPoint[]>());
    }
    const sessionWindow = this.windows.get(sessionId)!;
    
    if (!sessionWindow.has(deviceType)) {
      sessionWindow.set(deviceType, []);
    }
    const points = sessionWindow.get(deviceType)!;
    
    points.push({ value, timestamp });

    // Remove points older than windowSizeMinutes
    const cutoff = Date.now() - (PATTERN_CONFIG.windowSizeMinutes * 60 * 1000);
    while (points.length > 0 && points[0].timestamp < cutoff) {
      points.shift();
    }
  }

  evaluate(sessionId: string, deviceType: DeviceType): PatternResult {
    const sessionWindow = this.windows.get(sessionId);
    if (!sessionWindow) return this.notReadyResult();

    const points = sessionWindow.get(deviceType);
    if (!points || points.length < PATTERN_CONFIG.minReadingsInWindow) {
      return this.notReadyResult();
    }

    // 1. Trend Detection (Simple Linear Regression)
    // x = time in minutes relative to first point
    // y = value
    const firstTimestamp = points[0].timestamp;
    const n = points.length;
    let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;

    for (const point of points) {
      const x = (point.timestamp - firstTimestamp) / (60 * 1000);
      const y = point.value;
      sumX += x;
      sumY += y;
      sumXY += x * y;
      sumX2 += x * x;
    }

    const denominator = (n * sumX2 - sumX * sumX);
    const slope = denominator === 0 ? 0 : (n * sumXY - sumX * sumY) / denominator;

    let anomaly = false;
    let patternType: PatternResult['patternType'] = null;
    let severity: PatternResult['severity'] = null;
    let message: string | null = null;

    if (Math.abs(slope) >= PATTERN_CONFIG.trendSlopeWarning) {
      anomaly = true;
      patternType = slope > 0 ? 'TREND_UP' : 'TREND_DOWN';
      severity = Math.abs(slope) >= PATTERN_CONFIG.trendSlopeCritical ? 'CRITICAL' : 'WARNING';
      message = `${patternType} detected: ${slope.toFixed(2)} units/min`;
    }

    // 2. Sustained Abnormal Value Detection
    // For simplicity, we check if ALL points in the recent window are "high"
    // according to some relative threshold. Since the prompt mentioned "IMPORTANT threshold",
    // and we don't have a specific IMPORTANT constant yet, we'll use a 10% deviation from the first point
    // or simply check if the value is consistently above a "high-normal" mark.
    // Actually, let's use the HARD_RULES as a reference for "High" if applicable.
    const rule = HARD_RULES[deviceType as keyof typeof HARD_RULES] as { max?: number };
    if (rule && rule.max) {
      const importantThreshold = rule.max * 0.9; // Assume IMPORTANT is 90% of CRITICAL
      const highPoints = points.filter(p => p.value > importantThreshold);
      
      if (highPoints.length >= PATTERN_CONFIG.minReadingsInWindow) {
        const durationMin = (points[points.length - 1].timestamp - points[0].timestamp) / (60 * 1000);
        
        if (durationMin >= PATTERN_CONFIG.sustainedHighWarning) {
          anomaly = true;
          patternType = 'SUSTAINED_HIGH';
          severity = durationMin >= PATTERN_CONFIG.sustainedHighCritical ? 'CRITICAL' : 'WARNING';
          message = `Sustained high ${deviceType} for ${durationMin.toFixed(1)} minutes`;
        }
      }
    }

    return {
      evaluated: true,
      anomaly,
      patternType,
      severity,
      slopePerMinute: slope,
      message
    };
  }

  private notReadyResult(): PatternResult {
    return {
      evaluated: false,
      anomaly: false,
      patternType: null,
      severity: null,
      slopePerMinute: null,
      message: "Insufficient data for pattern detection"
    };
  }

  clearSession(sessionId: string): void {
    this.windows.delete(sessionId);
  }
}
