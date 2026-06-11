#include "packet.hpp"
#include <cmath>
#include <cstdio>
#include <cstdlib>

using namespace nav;

static int g_failures = 0;

#define CHECK(cond) do { \
    if (!(cond)) { \
        fprintf(stderr, "  FAIL: %s  (line %d)\n", #cond, __LINE__); \
        g_failures++; \
    } \
} while (0)

static void test_magic_bytes() {
    NavState s{};
    s.timestamp_us = 123456;
    s.accel_z      = 9.81f;
    s.quat_w       = 1.0f;
    s.latitude     = 37.7749;
    s.longitude    = -122.4194;
    s.fix_status   = 3;

    auto buf = pack(s);
    CHECK(buf[0] == MAGIC_0);
    CHECK(buf[1] == MAGIC_1);
    CHECK(buf[2] == PACKET_TYPE);
    CHECK(buf[3] == VERSION);
    printf("  test_magic_bytes\n");
}

static void test_round_trip() {
    NavState s{};
    s.timestamp_us = 999888777666ULL;
    s.accel_x = 0.12f;  s.accel_y = -0.34f; s.accel_z = 9.81f;
    s.gyro_x  = 0.01f;  s.gyro_y  = -0.02f; s.gyro_z  = 0.15f;
    s.mag_x   = 20.0f;  s.mag_y   =   5.0f; s.mag_z   = -45.0f;
    s.quat_w  = 0.9998f; s.quat_x = 0.01f; s.quat_y = 0.005f; s.quat_z = 0.002f;
    s.latitude  =  37.7749;
    s.longitude = -122.4194;
    s.altitude  = 10.5f;
    s.fix_status = 3;
    s.sequence   = 42;

    auto buf = pack(s);
    NavState out{};
    bool ok = unpack(buf.data(), out);

    CHECK(ok == true);
    CHECK(out.timestamp_us == s.timestamp_us);
    CHECK(std::fabs(out.accel_x - s.accel_x) < 1e-5f);
    CHECK(std::fabs(out.accel_z - s.accel_z) < 1e-5f);
    CHECK(std::fabs(out.gyro_z  - s.gyro_z)  < 1e-5f);
    CHECK(std::fabs(out.quat_w  - s.quat_w)  < 1e-5f);
    CHECK(std::fabs(out.latitude  - s.latitude)  < 1e-9);
    CHECK(std::fabs(out.longitude - s.longitude) < 1e-9);
    CHECK(std::fabs(out.altitude  - s.altitude)  < 1e-5f);
    CHECK(out.fix_status == s.fix_status);
    CHECK(out.sequence   == s.sequence);
    printf("  test_round_trip\n");
}

static void test_crc_reject() {
    NavState s{};
    s.quat_w    = 1.0f;
    s.latitude  = 37.0;
    s.longitude = -122.0;

    auto buf = pack(s);
    buf[10] ^= 0xFF;  // corrupt timestamp byte

    NavState out{};
    bool ok = unpack(buf.data(), out);
    CHECK(ok == false);
    printf("  test_crc_reject\n");
}

static void test_stationary_gravity() {
    NavState s{};
    s.accel_z   = 9.81f;
    s.quat_w    = 1.0f;
    s.latitude  = 37.7749;
    s.longitude = -122.4194;

    auto buf = pack(s);
    NavState out{};
    bool ok = unpack(buf.data(), out);
    CHECK(ok == true);
    CHECK(std::fabs(out.accel_z - 9.81f) < 0.01f);
    CHECK(std::fabs(out.gyro_x) < 1e-5f);
    CHECK(std::fabs(out.gyro_y) < 1e-5f);
    CHECK(std::fabs(out.gyro_z) < 1e-5f);
    printf("  test_stationary_gravity\n");
}

int main() {
    printf("Running packet tests...\n");
    test_magic_bytes();
    test_round_trip();
    test_crc_reject();
    test_stationary_gravity();

    if (g_failures == 0) {
        printf("ALL TESTS PASSED\n");
        return 0;
    } else {
        fprintf(stderr, "%d TEST(S) FAILED\n", g_failures);
        return 1;
    }
}
