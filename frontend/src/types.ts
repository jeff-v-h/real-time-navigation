// Mirrors gateway/src/types.ts — keep in sync manually.

export type FixStatus = 0 | 1 | 2 | 3;

export interface TelemetryPacket {
  type: number;
  version: number;
  timestamp_us: number;

  accel_x: number;
  accel_y: number;
  accel_z: number;

  gyro_x: number;
  gyro_y: number;
  gyro_z: number;

  mag_x: number;
  mag_y: number;
  mag_z: number;

  quat_w: number;
  quat_x: number;
  quat_y: number;
  quat_z: number;

  latitude:   number;
  longitude:  number;
  altitude:   number;
  fix_status: FixStatus;

  sequence: number;
}

export type ConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'stale'
  | 'disconnected';
