#include "motion_model.hpp"
#include "sensors.hpp"
#include "server.hpp"
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <csignal>

static nav::TcpServer* g_server = nullptr;

static void on_sigint(int) {
    if (g_server) g_server->stop();
}

int main(int argc, char** argv) {
    int    port      = 5005;
    double rate_hz   = 100.0;
    float  noise     = 0.05f;
    double amplitude = 200.0;

    for (int i = 1; i < argc - 1; i++) {
        if (std::strcmp(argv[i], "--port")      == 0) port      = std::atoi(argv[++i]);
        else if (std::strcmp(argv[i], "--rate") == 0) rate_hz   = std::atof(argv[++i]);
        else if (std::strcmp(argv[i], "--noise")== 0) noise     = static_cast<float>(std::atof(argv[++i]));
        else if (std::strcmp(argv[i], "--amplitude") == 0) amplitude = std::atof(argv[++i]);
    }

    printf("[sim] port=%d  rate=%.0fHz  noise=%.3f  amplitude=%.0fm\n",
           port, rate_hz, noise, amplitude);

    nav::SensorConfig cfg{};
    cfg.accel_noise = noise;
    cfg.gyro_noise  = noise * 0.1f;

    nav::MotionModel model(amplitude);
    nav::SensorModel sensors(cfg);
    nav::TcpServer   server(port);

    g_server = &server;
    std::signal(SIGINT, on_sigint);

    server.run(model, sensors, rate_hz);
    return 0;
}
