#pragma once
#include <cstdint>
#include <utility>

namespace nav {

// True vehicle state in the NED (North-East-Down) navigation frame.
struct TrueState {
    double t;          // simulation time, seconds
    double N, E, D;    // position in local NED, meters from origin
    double vN, vE;     // velocity, m/s
    double roll;       // rad, ZYX convention
    double pitch;      // rad
    double yaw;        // rad, 0 = North, increases clockwise
    // Quaternion (NED-to-body, ZYX)
    double qw, qx, qy, qz;
    // WGS-84 position (derived from N/E via flat-earth)
    double latitude;   // degrees
    double longitude;  // degrees
    double altitude;   // meters
};

// Lemniscate-of-Bernoulli figure-8 trajectory in local ENU, then converted to NED.
// Parameters:
//   amplitude_m  — half-size of the figure-8, meters (try 200)
//   period_s     — time for one full loop, seconds (try 60)
//   lat0, lon0   — WGS-84 origin in degrees (default: San Francisco)
//   alt0         — altitude above ellipsoid in meters
class MotionModel {
public:
    MotionModel(double amplitude_m = 200.0, double period_s = 60.0,
                double lat0 = 37.7749, double lon0 = -122.4194, double alt0 = 100.0);

    // Advance time by dt seconds; returns the new true state.
    TrueState step(double dt);

    // Current time (seconds since start).
    double time() const { return t_; }

private:
    double amp_;        // figure-8 amplitude
    double omega_;      // angular frequency = 2π / period
    double lat0_;       // origin latitude, degrees
    double lon0_;       // origin longitude, degrees
    double alt0_;       // origin altitude, meters
    double t_;          // current time, seconds

    // Evaluate Lemniscate position (E, N) and velocity (vE, vN) at time t.
    // Returns {E, N, vE, vN}.
    std::tuple<double,double,double,double> lemniscate(double t) const;

    // Flat-earth conversion: local (N_m, E_m) offset -> WGS-84 degrees.
    std::pair<double,double> toWGS84(double N_m, double E_m) const;

    // Build quaternion from ZYX Euler angles (roll, pitch, yaw) in radians.
    static void eulerToQuat(double roll, double pitch, double yaw,
                            double& qw, double& qx, double& qy, double& qz);
};

} // namespace nav
