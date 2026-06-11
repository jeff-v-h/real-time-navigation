#include "packet.hpp"
#include <cstring>

namespace nav {

uint16_t crc16_ccitt(const uint8_t* data, size_t len) {
    uint16_t crc = 0x0000;
    for (size_t i = 0; i < len; i++) {
        crc ^= static_cast<uint16_t>(data[i]) << 8;
        for (int j = 0; j < 8; j++) {
            crc = (crc & 0x8000u) ? (static_cast<uint16_t>(crc << 1) ^ 0x1021u)
                                  : static_cast<uint16_t>(crc << 1);
        }
    }
    return crc;
}

std::array<uint8_t, PACKET_SIZE> pack(const NavState& s) {
    RawPacket raw{};
    raw.magic[0]    = MAGIC_0;
    raw.magic[1]    = MAGIC_1;
    raw.type        = PACKET_TYPE;
    raw.version     = VERSION;
    raw.timestamp_us = s.timestamp_us;
    raw.accel[0]    = s.accel_x;
    raw.accel[1]    = s.accel_y;
    raw.accel[2]    = s.accel_z;
    raw.gyro[0]     = s.gyro_x;
    raw.gyro[1]     = s.gyro_y;
    raw.gyro[2]     = s.gyro_z;
    raw.mag[0]      = s.mag_x;
    raw.mag[1]      = s.mag_y;
    raw.mag[2]      = s.mag_z;
    raw.quat[0]     = s.quat_w;
    raw.quat[1]     = s.quat_x;
    raw.quat[2]     = s.quat_y;
    raw.quat[3]     = s.quat_z;
    raw.latitude    = s.latitude;
    raw.longitude   = s.longitude;
    raw.altitude    = s.altitude;
    raw.fix_status  = s.fix_status;
    raw.sequence    = s.sequence;

    std::array<uint8_t, PACKET_SIZE> buf;
    std::memcpy(buf.data(), &raw, PACKET_SIZE);

    // CRC covers everything except the crc16 field at the end
    raw.crc16 = crc16_ccitt(buf.data(), PACKET_SIZE - 2);
    std::memcpy(buf.data(), &raw, PACKET_SIZE);

    return buf;
}

bool unpack(const uint8_t* buf, NavState& out) {
    // Validate magic
    if (buf[0] != MAGIC_0 || buf[1] != MAGIC_1) return false;

    // Validate CRC
    uint16_t expected = crc16_ccitt(buf, PACKET_SIZE - 2);
    uint16_t actual;
    std::memcpy(&actual, buf + PACKET_SIZE - 2, 2);
    if (expected != actual) return false;

    RawPacket raw;
    std::memcpy(&raw, buf, PACKET_SIZE);

    out.timestamp_us = raw.timestamp_us;
    out.accel_x = raw.accel[0];
    out.accel_y = raw.accel[1];
    out.accel_z = raw.accel[2];
    out.gyro_x  = raw.gyro[0];
    out.gyro_y  = raw.gyro[1];
    out.gyro_z  = raw.gyro[2];
    out.mag_x   = raw.mag[0];
    out.mag_y   = raw.mag[1];
    out.mag_z   = raw.mag[2];
    out.quat_w  = raw.quat[0];
    out.quat_x  = raw.quat[1];
    out.quat_y  = raw.quat[2];
    out.quat_z  = raw.quat[3];
    out.latitude   = raw.latitude;
    out.longitude  = raw.longitude;
    out.altitude   = raw.altitude;
    out.fix_status = raw.fix_status;
    out.sequence   = raw.sequence;

    return true;
}

} // namespace nav
