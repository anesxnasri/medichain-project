export type AlertSeverity = 'WARNING' | 'CRITICAL' | 'CODE';

export interface DoctorAlertPayload {
  alertId: string;
  roomId: string;
  sessionId: string;
  patientProfileId: string;
  deviceType: string;
  value: number;
  unit: string;
  severity: AlertSeverity;
  timestamp: string;
  message: string;
  anomalyId: string;
  department?: string;
  roomCode?: string;
}

export interface AlertAnomalyInput {
  id: string;
  deviceId?: string;
  anomalyType?: string;
  severity?: string;
  value?: number | null;
  timestamp?: Date | string;
  deviceType?: string;
  unit?: string;
  message?: string;
}

export interface AlertSessionInput {
  sessionId: string;
  roomId: string;
  patientProfileId: string;
  roomCode?: string;
}
