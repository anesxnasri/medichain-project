import { Injectable, Logger } from '@nestjs/common';
import { IotPayloadDto } from './dto/iot-payload.dto';
import { AlertSessionInput } from './types/doctor-alert-payload';

export interface AnomalyResult {
  severity: 'ROUTINE' | 'MEDIUM' | 'CRITICAL';
  deviceType: string;
  value: number;
  message: string;
  roomId: string;
  sessionId: string;
  patientProfileId?: string;
  timestamp: string;
}

@Injectable()
export class AnomalyDetectionService {
  private readonly logger = new Logger('AnomalyDetectionService');

  /**
   * Evaluates telemetry for safe deterministic thresholds.
   * Does NOT mutate state, manipulate sockets, or depend on frontend logic.
   */
  public analyze(payload: IotPayloadDto, session: AlertSessionInput): AnomalyResult | null {
    try {
      this.logger.log(`[ANOMALY CHECK] Checking deviceType=${payload.deviceType} value=${payload.value}`);
      if (!payload || payload.value == null) return null;

      const { deviceType, value } = payload;
      let severity: 'ROUTINE' | 'MEDIUM' | 'CRITICAL' | null = null;
      let message = '';

      // Normalize device type
      const dType = (deviceType || '').toLowerCase();

      // HEART RATE
      // >120 = MEDIUM, >150 = CRITICAL
      if (dType === 'heart_rate' || dType === 'heart_rate_monitor' || dType === 'hr') {
        if (value > 150) {
          severity = 'CRITICAL';
          message = `Critical Heart Rate: ${value} bpm`;
        } else if (value > 120) {
          severity = 'MEDIUM';
          message = `Elevated Heart Rate: ${value} bpm`;
        }
      }
      
      // SPO2
      // <92 = MEDIUM, <85 = CRITICAL
      else if (dType === 'spo2' || dType === 'pulse_oximeter' || dType === 'o2_level') {
        if (value < 85) {
          severity = 'CRITICAL';
          message = `Critical SpO2: ${value}%`;
        } else if (value < 92) {
          severity = 'MEDIUM';
          message = `Low SpO2: ${value}%`;
        }
      }
      
      // TEMPERATURE
      // >38.5 = MEDIUM, >40 = CRITICAL
      else if (dType === 'temperature' || dType === 'thermometer' || dType === 'temp') {
        if (value > 40) {
          severity = 'CRITICAL';
          message = `Critical Temperature: ${value}°C`;
        } else if (value > 38.5) {
          severity = 'MEDIUM';
          message = `High Temperature: ${value}°C`;
        }
      }

      if (severity === 'CRITICAL' || severity === 'MEDIUM') {
        this.logger.warn(`[ANOMALY DETECTED] roomId=${session.roomId} sessionId=${session.sessionId} deviceType=${payload.deviceType} severity=${severity} value=${value}`);
        return {
          severity,
          deviceType: payload.deviceType,
          value,
          message,
          roomId: session.roomId,
          sessionId: session.sessionId,
          patientProfileId: session.patientProfileId,
          timestamp: payload.timestamp || new Date().toISOString()
        };
      }

      return null;
    } catch (err) {
      this.logger.error(`[ANOMALY ERROR] Failed to analyze telemetry: ${err.message}`);
      // Anomaly failures must NEVER interrupt telemetry
      return null;
    }
  }
}
