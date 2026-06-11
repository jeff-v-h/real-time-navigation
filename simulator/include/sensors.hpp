#pragma once
#include "motion_model.hpp"
#include "packet.hpp"

namespace nav {

struct SensorConfig {
    // IMU noise standard deviations
    float accel_noise = 0.05f;   // m/s²
    float gyro_noise  = 0.005f;  // rad/s
    float mag_noise   = 0.5f;    // μT

    // Per-axis biases (constant, simulates sensor imperfection)
    float accel_bias[3] = {0.02f, -0.01f, 0.03f};
    float gyro_bias[3]  = {0.001f, -0.001f, 0.002f};

    // GNSS position noise
    float gnss_h_noise = 2.0f;  // meters, horizontal
    float gnss_v_noise = 3.0f;  // meters, vertical

    // Earth's magnetic field at origin (NED frame, μT)
    // Approximate values for San Francisco.
    float mag_north =  22.0f;  // horizontal component
    float mag_east  =   5.0f;
    float mag_down  =  43.0f;  // vertical component (down = positive in NED)
};

class SensorModel {
public:
    explicit SensorModel(const SensorConfig& cfg = SensorConfig{});

    // Synthesize a NavState (for packing) from the true vehicle state.
    // Adds noise, biases, and rotates into the body frame.
    NavState synthesize(const TrueState& true_state, uint64_t timestamp_us, uint16_t seq);

private:
    SensorConfig cfg_;
    float gaussian(float sigma);
};

} // namespace nav
