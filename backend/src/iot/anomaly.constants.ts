export const HARD_RULES = {
  heart_rate: { min: 40, max: 150 }, // bpm
  spo2: { min: 88 }, // %
  blood_pressure: { min: 70, max: 200 }, // mmHg systolic
  respiratory_rate: { min: 6, max: 40 }, // breaths/min
  temperature: { min: 34, max: 41 }, // °C
  device_silence_ms: 60000, // 60 seconds
};

export const BASELINE_CONFIG = {
  minSamplesRequired: 20, // readings before baseline is ready
  rollingWindowSize: 50, // max readings kept in memory
  zScoreThreshold: 2.5, // deviation threshold for WARNING
  zScoreThresholdCritical: 3.5, // deviation threshold for CRITICAL
  minStdDev: 0.1, // floor to avoid division by zero
};

export const PATTERN_CONFIG = {
  windowSizeMinutes: 60, // look back 60 minutes
  minReadingsInWindow: 5, // minimum readings to evaluate
  trendSlopeWarning: 0.5, // value change per minute → WARNING
  trendSlopeCritical: 1.0, // value change per minute → CRITICAL
  sustainedHighWarning: 10, // minutes above IMPORTANT threshold
  sustainedHighCritical: 20, // minutes above IMPORTANT threshold
};

export const ANTI_NOISE_CONFIG = {
  minSustainedSeconds: 10, // anomaly must last 10s before alerting
  correlationWindowMs: 30000, // 30s window for multi-sensor check
  deduplicationWindowMs: 300000, // suppress duplicate alerts for 5min
};

export const CODE_BLUE_LIMITS = {
  spo2: 85,
  heart_rate: { min: 30, max: 180 },
  respiratory_rate: { min: 4, max: 50 },
};
