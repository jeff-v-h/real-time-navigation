#include "server.hpp"
#include "packet.hpp"
#include <cerrno>
#include <cstdio>
#include <cstring>
#include <ctime>
// POSIX socket headers
#include <netinet/in.h>
#include <sys/socket.h>
#include <unistd.h>

namespace nav {

TcpServer::TcpServer(int port)
    : port_(port), listen_fd_(-1), running_(false)
{}

TcpServer::~TcpServer() {
    if (listen_fd_ >= 0) close(listen_fd_);
}

void TcpServer::stop() {
    running_ = false;
}

bool TcpServer::setup() {
    listen_fd_ = socket(AF_INET, SOCK_STREAM, 0);
    if (listen_fd_ < 0) {
        perror("socket");
        return false;
    }
    int opt = 1;
    setsockopt(listen_fd_, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

    sockaddr_in addr{};
    addr.sin_family      = AF_INET;
    addr.sin_port        = htons(static_cast<uint16_t>(port_));
    addr.sin_addr.s_addr = INADDR_ANY;

    if (bind(listen_fd_, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) < 0) {
        perror("bind");
        return false;
    }
    if (listen(listen_fd_, 1) < 0) {
        perror("listen");
        return false;
    }
    return true;
}

void TcpServer::rate_sleep(long nanos_per_tick, struct timespec& next_tick) {
    // Advance the deadline by one tick, then sleep until it.
    // Computing sleep duration = deadline - now avoids drift accumulation.
    next_tick.tv_nsec += nanos_per_tick;
    if (next_tick.tv_nsec >= 1000000000L) {
        next_tick.tv_nsec -= 1000000000L;
        next_tick.tv_sec  += 1;
    }

    struct timespec now;
    clock_gettime(CLOCK_MONOTONIC, &now);

    long diff_ns = (next_tick.tv_sec  - now.tv_sec)  * 1000000000L
                 + (next_tick.tv_nsec - now.tv_nsec);
    if (diff_ns > 0) {
        struct timespec rem = { diff_ns / 1000000000L, diff_ns % 1000000000L };
        nanosleep(&rem, nullptr);
    }
}

void TcpServer::run(MotionModel& model, SensorModel& sensors, double rate_hz) {
    if (!setup()) return;
    running_ = true;

    long nanos_per_tick = static_cast<long>(1e9 / rate_hz);
    double dt = 1.0 / rate_hz;

    printf("[sim] listening on port %d at %.0f Hz\n", port_, rate_hz);

    while (running_) {
        printf("[sim] waiting for client...\n");

        sockaddr_in client_addr{};
        socklen_t client_len = sizeof(client_addr);
        int client_fd = accept(listen_fd_,
                               reinterpret_cast<sockaddr*>(&client_addr),
                               &client_len);
        if (client_fd < 0) {
            if (running_) perror("accept");
            break;
        }
        printf("[sim] client connected\n");

        uint64_t t_us  = 0;
        uint16_t seq   = 0;

        // Initialise absolute timer for the first tick.
        struct timespec next_tick;
        clock_gettime(CLOCK_MONOTONIC, &next_tick);

        while (running_) {
            rate_sleep(nanos_per_tick, next_tick);

            TrueState true_state = model.step(dt);
            NavState  nav_state  = sensors.synthesize(true_state, t_us, seq);


            auto buf = pack(nav_state);
            ssize_t written = write(client_fd, buf.data(), PACKET_SIZE);
            if (written != static_cast<ssize_t>(PACKET_SIZE)) {
                // Client disconnected or write error — go back to accept().
                break;
            }

            t_us += static_cast<uint64_t>(1e6 / rate_hz);
            seq   = static_cast<uint16_t>((seq + 1) & 0xFFFF);
        }

        close(client_fd);
        printf("[sim] client disconnected\n");
    }

    printf("[sim] stopped\n");
}

} // namespace nav
