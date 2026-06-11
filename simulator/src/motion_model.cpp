#include "motion_model.hpp"
#include <cmath>
#include <tuple>

namespace nav {

static constexpr double PI       = 3.14159265358979323846;
static constexpr double DEG2RAD  = PI / 180.0;
// Meters per degree of latitude (approximately constant).
static constexpr double M_PER_DEG_LAT = 111320.0;

MotionModel::MotionModel(double amplitude_m, double period_s,
                         double lat0, double lon0, double alt0)
    : amp_(amplitude_m)
    , omega_(2.0 * PI / period_s)
    , lat0_(lat0)
    , lon0_(lon0)
    , alt0_(alt0)
    , t_(0.0)
{}

// Lemniscate of Bernoulli parametric equations:
//
//   E(t) = a * cos(ωt) / (1 + sin²(ωt))
//   N(t) = a * sin(ωt) * cos(ωt) / (1 + sin²(ωt))
//
// Analytic derivatives (chain rule):
//   let u = ωt,  D = 1 + sin²(u)
//   E'(t) = ω * a * (-sin(u)*D - cos(u)*sin(2u)) / D²
//   N'(t) = ω * a * ( cos(2u)*D - sin(u)*cos(u)*sin(2u)) / D²
//
// The figure-8 traces two loops; the vehicle speed is realistic for a small aircraft
// at the default amplitude=200m, period=60s (peak speed ~20 m/s).
std::tuple<double,double,double,double> MotionModel::lemniscate(double t) const {
    double u   = omega_ * t;
    double su  = std::sin(u);
    double cu  = std::cos(u);
    double s2u = std::sin(2.0 * u);
    double c2u = std::cos(2.0 * u);
    double D   = 1.0 + su * su;
    double D2  = D * D;

    double E  = amp_ * cu / D;
    double N  = amp_ * su * cu / D;
    double dE = omega_ * amp_ * (-su * D - cu * s2u) / D2;
    double dN = omega_ * amp_ * (c2u * D - su * cu * s2u) / D2;

    return {E, N, dE, dN};
}

std::pair<double,double> MotionModel::toWGS84(double N_m, double E_m) const {
    double lat = lat0_ + N_m / M_PER_DEG_LAT;
    double lon = lon0_ + E_m / (M_PER_DEG_LAT * std::cos(lat0_ * DEG2RAD));
    return {lat, lon};
}

void MotionModel::eulerToQuat(double roll, double pitch, double yaw,
                               double& qw, double& qx, double& qy, double& qz) {
    // ZYX convention: rotate by yaw, then pitch, then roll.
    double cr = std::cos(roll  * 0.5);
    double sr = std::sin(roll  * 0.5);
    double cp = std::cos(pitch * 0.5);
    double sp = std::sin(pitch * 0.5);
    double cy = std::cos(yaw   * 0.5);
    double sy = std::sin(yaw   * 0.5);

    qw = cr*cp*cy + sr*sp*sy;
    qx = sr*cp*cy - cr*sp*sy;
    qy = cr*sp*cy + sr*cp*sy;
    qz = cr*cp*sy - sr*sp*cy;
}

TrueState MotionModel::step(double dt) {
    t_ += dt;

    auto [E, N, vE, vN] = lemniscate(t_);

    // Yaw = heading = direction of travel in NED.
    double yaw = std::atan2(vE, vN);

    // Centripetal acceleration estimate for bank angle:
    // a_c = v² / r ≈ (vN²+vE²) * dYaw/dt; we approximate via numerical diff.
    auto [E1, N1, vE1, vN1] = lemniscate(t_ + 1e-3);
    double yaw1 = std::atan2(vE1, vN1);
    double dyaw_dt = (yaw1 - yaw) / 1e-3;
    double speed   = std::sqrt(vN*vN + vE*vE);
    double a_c     = speed * dyaw_dt; // centripetal = v * omega_turn
    // Roll is the bank angle the vehicle makes to generate centripetal force.
    // Capped at ±45° for visual clarity.
    double roll = std::atan2(a_c, 9.81);
    if (roll >  PI/4.0) roll =  PI/4.0;
    if (roll < -PI/4.0) roll = -PI/4.0;

    // Small sinusoidal pitch wobble (±2°) for visual interest on the attitude indicator.
    double pitch = 0.035 * std::sin(omega_ * 3.0 * t_);

    double qw, qx, qy, qz;
    eulerToQuat(roll, pitch, yaw, qw, qx, qy, qz);

    auto [lat, lon] = toWGS84(N, E);

    TrueState st{};
    st.t     = t_;
    st.N     = N;   st.E = E;  st.D = 0.0;
    st.vN    = vN;  st.vE = vE;
    st.roll  = roll;
    st.pitch = pitch;
    st.yaw   = yaw;
    st.qw = qw; st.qx = qx; st.qy = qy; st.qz = qz;
    st.latitude  = lat;
    st.longitude = lon;
    st.altitude  = alt0_;
    return st;
}

} // namespace nav
