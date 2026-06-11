#pragma once
#include <array>
#include <cstdint>

namespace nav {

static constexpr uint8_t  MAGIC_0     = 0xAD;
static constexpr uint8_t  MAGIC_1     = 0x7E;
static constexpr uint8_t  PACKET_TYPE = 0x01;
static constexpr uint8_t  VERSION     = 0x01;
static constexpr size_t   PACKET_SIZE = 89;

// The "true state" that drives all sensor synthesis.
struct NavState {
    uint64_t timestamp_us;

    float accel_x, accel_y, accel_z;   // m/s², body frame
    float gyro_x,  gyro_y,  gyro_z;    // rad/s, body frame
    float mag_x,   mag_y,   mag_z;     // μT, body frame

    float quat_w, quat_x, quat_y, quat_z; // NED-to-body, ZYX convention

    double latitude;   // degrees WGS-84
    double longitude;  // degrees WGS-84
    float  altitude;   // meters above ellipsoid
    uint8_t fix_status; // 0=none 1=2D 2=3D 3=RTK

    uint16_t sequence;
};

// On-wire layout — must match docs/wire-format.md exactly.
// #pragma pack suppresses compiler padding so sizeof == PACKET_SIZE.
#pragma pack(push, 1)
struct RawPacket {
    uint8_t  magic[2];
    uint8_t  type;
    uint8_t  version;
    uint64_t timestamp_us;
    float    accel[3];
    float    gyro[3];
    float    mag[3];
    float    quat[4];       // w, x, y, z
    double   latitude;
    double   longitude;
    float    altitude;
    uint8_t  fix_status;
    uint16_t sequence;
    uint16_t crc16;
};
#pragma pack(pop)

static_assert(sizeof(RawPacket) == PACKET_SIZE,
    "RawPacket size mismatch — check docs/wire-format.md");

// CRC-16/CCITT-XMODEM: poly=0x1021, init=0x0000, no reflection.
// Covers bytes [0..86] of the packet (everything except the crc16 field).
uint16_t crc16_ccitt(const uint8_t* data, size_t len);

// Serialize a NavState into a 89-byte packet (including CRC).
std::array<uint8_t, PACKET_SIZE> pack(const NavState& state);

// Deserialize 89 bytes into a NavState. Returns false if CRC fails.
bool unpack(const uint8_t* buf, NavState& out);

} // namespace nav
