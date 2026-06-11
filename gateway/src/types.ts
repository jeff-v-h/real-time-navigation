// Decoded telemetry packet — mirrors docs/wire-format.md exactly.
// Both gateway and frontend import this interface; keep in sync manually.

export const PACKET_SIZE = 89; // bytes
export const MAGIC_0 = 0xad;
export const MAGIC_1 = 0x7e;

/** GPS fix quality */
export type FixStatus = 0 | 1 | 2 | 3; // none | 2D | 3D | RTK

export interface TelemetryPacket {
  // Header
  type: number;          // 0x01 = NAV_PACKET
  version: number;       // 0x01

  // Timestamp
  timestamp_us: number;  // microseconds since simulator start (JS number handles up to 2^53)

  // IMU — body frame
  accel_x: number;  // m/s²  body X (forward)
  accel_y: number;  // m/s²  body Y (right)
  accel_z: number;  // m/s²  body Z (down); +9.81 when level

  gyro_x: number;   // rad/s body X (roll rate)
  gyro_y: number;   // rad/s body Y (pitch rate)
  gyro_z: number;   // rad/s body Z (yaw rate)

  mag_x: number;    // μT   body X
  mag_y: number;    // μT   body Y
  mag_z: number;    // μT   body Z

  // Orientation — NED-to-body quaternion, ZYX convention
  quat_w: number;
  quat_x: number;
  quat_y: number;
  quat_z: number;

  // GNSS
  latitude:   number;  // degrees WGS-84, positive = North
  longitude:  number;  // degrees WGS-84, positive = East
  altitude:   number;  // meters above ellipsoid
  fix_status: FixStatus;

  // Trailer
  sequence: number;  // 0–65535, wraps
}

/** Connection state between gateway and the C++ simulator */
export type ConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'stale'
  | 'disconnected';
