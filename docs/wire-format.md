# Binary Wire Format — Nav Telemetry Packet

**Version:** 1  
**Total size:** 89 bytes  
**Byte order:** Little-endian for all multi-byte fields  
**Transport:** Raw TCP byte stream (see Framing section)

> **Note on the project brief:** The brief states 85 bytes for the packet. This is an arithmetic
> error — both `latitude` and `longitude` are `float64` (8 bytes each), which yields 89 bytes.
> This document is the single source of truth; the C++ and TypeScript implementations both derive
> from this table. Discovering and correcting this kind of discrepancy is exactly what a
> contract-first approach is for.

---

## Byte Map

| Offset | Size | Type       | Field            | Unit / Notes                                 |
|--------|------|------------|------------------|----------------------------------------------|
| 0      | 1    | uint8      | magic[0]         | `0xAD` — sync word byte 0                    |
| 1      | 1    | uint8      | magic[1]         | `0x7E` — sync word byte 1                    |
| 2      | 1    | uint8      | type             | `0x01` = NAV_PACKET                          |
| 3      | 1    | uint8      | version          | `0x01`                                       |
| 4      | 8    | uint64 LE  | timestamp_us     | Microseconds since simulator start           |
| 12     | 4    | float32 LE | accel_x          | m/s² — body X axis (forward)                 |
| 16     | 4    | float32 LE | accel_y          | m/s² — body Y axis (right)                   |
| 20     | 4    | float32 LE | accel_z          | m/s² — body Z axis (down); reads +9.81 level |
| 24     | 4    | float32 LE | gyro_x           | rad/s — body X (roll rate)                   |
| 28     | 4    | float32 LE | gyro_y           | rad/s — body Y (pitch rate)                  |
| 32     | 4    | float32 LE | gyro_z           | rad/s — body Z (yaw rate)                    |
| 36     | 4    | float32 LE | mag_x            | μT — body X                                  |
| 40     | 4    | float32 LE | mag_y            | μT — body Y                                  |
| 44     | 4    | float32 LE | mag_z            | μT — body Z                                  |
| 48     | 4    | float32 LE | quat_w           | Quaternion scalar component                  |
| 52     | 4    | float32 LE | quat_x           | Quaternion X component                       |
| 56     | 4    | float32 LE | quat_y           | Quaternion Y component                       |
| 60     | 4    | float32 LE | quat_z           | Quaternion Z component                       |
| 64     | 8    | float64 LE | latitude         | Degrees, WGS-84, positive = North            |
| 72     | 8    | float64 LE | longitude        | Degrees, WGS-84, positive = East             |
| 80     | 4    | float32 LE | altitude         | Meters above WGS-84 ellipsoid                |
| 84     | 1    | uint8      | fix_status       | 0=none, 1=2D, 2=3D, 3=RTK                   |
| 85     | 2    | uint16 LE  | sequence         | Packet counter; wraps at 65535               |
| 87     | 2    | uint16 LE  | crc16            | CRC-16/CCITT-XMODEM over bytes [0..86]       |
|        | **89**|           |                  |                                              |

### Group summary

| Group    | Offsets | Size |
|----------|---------|------|
| Header   | 0–3     | 4    |
| Timestamp| 4–11    | 8    |
| IMU      | 12–47   | 36   |
| Quaternion| 48–63  | 16   |
| GNSS     | 64–84   | 21   |
| Trailer  | 85–88   | 4    |
| **Total**|         | **89** |

---

## Framing

TCP is a byte stream — there are no message boundaries. To recover packets:

1. Scan for the two-byte magic sequence `0xAD 0x7E`.
2. Once found, verify there are at least 89 bytes available (including the magic).
3. Compute CRC-16 over bytes [0..86]; compare to the uint16 at bytes [87..88].
4. If CRC matches: the 89 bytes are a valid packet. Advance the read cursor by 89.
5. If CRC fails: advance by 1 byte (not 89) and repeat from step 1 to avoid skipping a
   legitimate sync word that happens to follow a false match.

This approach handles partial reads, concatenated packets, and line noise correctly.

---

## CRC Algorithm

**CRC-16/CCITT-XMODEM**

| Parameter | Value |
|-----------|-------|
| Polynomial | `0x1021` |
| Initial value | `0x0000` |
| Input reflection | No |
| Output reflection | No |
| Final XOR | `0x0000` |

Reference implementation (C++):

```cpp
uint16_t crc16_ccitt(const uint8_t* data, size_t len) {
    uint16_t crc = 0x0000;
    for (size_t i = 0; i < len; i++) {
        crc ^= static_cast<uint16_t>(data[i]) << 8;
        for (int j = 0; j < 8; j++) {
            crc = (crc & 0x8000) ? (crc << 1) ^ 0x1021 : crc << 1;
        }
    }
    return crc;
}
```

---

## Coordinate Frames and Conventions

### NED (North-East-Down)

The navigation reference frame used for position and orientation:

- **X** → North
- **Y** → East
- **Z** → Down

This is standard in aviation and navigation systems. The IMU accelerometer measures specific
force in the body frame; at rest on a flat surface, `accel_z = +9.81 m/s²` (gravity pointing
down into the body Z axis, which points down).

### Body Frame

Attached to the vehicle:

- **X** → forward (nose)
- **Y** → right (starboard)
- **Z** → down (floor)

### Quaternion Convention

The quaternion `(w, x, y, z)` represents the rotation from the **NED navigation frame** to the
**body frame**, using the **ZYX (yaw-pitch-roll) Euler sequence**:

```
R_body_from_NED = R_z(yaw) * R_y(pitch) * R_x(roll)
```

To extract Euler angles from the quaternion:

```
roll  = atan2(2(w*x + y*z),  1 - 2(x² + y²))
pitch = asin( 2(w*y - z*x))
yaw   = atan2(2(w*z + x*y),  1 - 2(y² + z²))
```

All angles in radians. `yaw = 0` points North; increases clockwise (East = π/2).

---

## Units Summary

| Quantity | Unit |
|----------|------|
| Acceleration | m/s² |
| Angular rate | rad/s |
| Magnetic field | μT (microtesla) |
| Angles (Euler) | rad |
| Position | degrees (WGS-84) |
| Altitude | m above ellipsoid |
| Time | μs (microseconds) |
| Distance | m |
