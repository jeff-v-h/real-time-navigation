#include "sensors.hpp"
#include <cmath>
#include <random>

namespace nav {

SensorModel::SensorModel(const SensorConfig& cfg)
    : cfg_(cfg)
{}

float SensorModel::gaussian(float sigma) {
    // Deterministic seed for reproducible demo.
    static std::mt19937 rng(42);
    static std::normal_distribution<float> dist(0.0f, 1.0f);
    return dist(rng) * sigma;
}

// ZYX rotation matrix: v_body = R * v_NED
// R = Rz(yaw) * Ry(pitch) * Rx(roll)
static void buildRotationMatrix(double roll, double pitch, double yaw, double R[3][3]) {
    double cr = std::cos(roll),  sr = std::sin(roll);
    double cp = std::cos(pitch), sp = std::sin(pitch);
    double cy = std::cos(yaw),   sy = std::sin(yaw);

    R[0][0] =  cp*cy;          R[0][1] =  cp*sy;          R[0][2] = -sp;
    R[1][0] =  sr*sp*cy-cr*sy; R[1][1] =  sr*sp*sy+cr*cy; R[1][2] =  sr*cp;
    R[2][0] =  cr*sp*cy+sr*sy; R[2][1] =  cr*sp*sy-sr*cy; R[2][2] =  cr*cp;
}

NavState SensorModel::synthesize(const TrueState& s, uint64_t timestamp_us, uint16_t seq) {
    NavState out{};
    out.timestamp_us = timestamp_us;
    out.sequence     = seq;

    double R[3][3];
    buildRotationMatrix(s.roll, s.pitch, s.yaw, R);

    // Accelerometer: specific force = -gravity rotated into body frame.
    // With no linear acceleration (smooth trajectory), sf_NED = {0, 0, -9.81}.
    // In NED: gravity points Down (+D), so -gravity_NED = {0, 0, -9.81}.
    // Result: accel_z ≈ +9.81 when level (body Z points down, measures reaction to gravity).
    double sf_NED[3] = {0.0, 0.0, -9.81};
    double a_body[3];
    for (int i = 0; i < 3; i++)
        a_body[i] = R[i][0]*sf_NED[0] + R[i][1]*sf_NED[1] + R[i][2]*sf_NED[2];

    out.accel_x = static_cast<float>(a_body[0]) + cfg_.accel_bias[0] + gaussian(cfg_.accel_noise);
    out.accel_y = static_cast<float>(a_body[1]) + cfg_.accel_bias[1] + gaussian(cfg_.accel_noise);
    out.accel_z = static_cast<float>(a_body[2]) + cfg_.accel_bias[2] + gaussian(cfg_.accel_noise);

    // Gyroscope: angular rates in body frame.
    // server.cpp computes true rates from consecutive TrueStates and injects them here via
    // the SensorModel; for the initial pass we output noise + bias only (rates set by server).
    out.gyro_x = cfg_.gyro_bias[0] + gaussian(cfg_.gyro_noise);
    out.gyro_y = cfg_.gyro_bias[1] + gaussian(cfg_.gyro_noise);
    out.gyro_z = cfg_.gyro_bias[2] + gaussian(cfg_.gyro_noise);

    // Magnetometer: Earth field in NED, rotated to body frame.
    double mag_NED[3] = {cfg_.mag_north, cfg_.mag_east, cfg_.mag_down};
    double mag_body[3];
    for (int i = 0; i < 3; i++)
        mag_body[i] = R[i][0]*mag_NED[0] + R[i][1]*mag_NED[1] + R[i][2]*mag_NED[2];

    out.mag_x = static_cast<float>(mag_body[0]) + gaussian(cfg_.mag_noise);
    out.mag_y = static_cast<float>(mag_body[1]) + gaussian(cfg_.mag_noise);
    out.mag_z = static_cast<float>(mag_body[2]) + gaussian(cfg_.mag_noise);

    // Quaternion: true state, no noise (it represents the ground-truth orientation).
    out.quat_w = static_cast<float>(s.qw);
    out.quat_x = static_cast<float>(s.qx);
    out.quat_y = static_cast<float>(s.qy);
    out.quat_z = static_cast<float>(s.qz);

    // GNSS: true position + small noise.
    out.latitude  = s.latitude  + static_cast<double>(gaussian(cfg_.gnss_h_noise)) / 111320.0;
    out.longitude = s.longitude + static_cast<double>(gaussian(cfg_.gnss_h_noise)) / 111320.0;
    out.altitude  = s.altitude  + gaussian(cfg_.gnss_v_noise);
    out.fix_status = 3;

    return out;
}

} // namespace nav
