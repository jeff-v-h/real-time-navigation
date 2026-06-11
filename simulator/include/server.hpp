#pragma once
#include "motion_model.hpp"
#include "sensors.hpp"

namespace nav {

class TcpServer {
public:
    explicit TcpServer(int port);
    ~TcpServer();

    // Blocking: accept one client, run the packet loop at rate_hz, loop back on disconnect.
    void run(MotionModel& model, SensorModel& sensors, double rate_hz);

    // Signal the run loop to exit (safe to call from a signal handler).
    void stop();

private:
    int  port_;
    int  listen_fd_;
    bool running_;

    bool setup();
    void rate_sleep(long nanos_per_tick, struct timespec& next_tick);
};

} // namespace nav
