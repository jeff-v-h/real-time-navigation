# Real-Time Navigation & Telemetry Dashboard

> A live ground-station dashboard that mirrors the product surface of a navigation/inertial-sensor system — C++ sensor simulator → Node.js gateway → React dashboard, end-to-end in one repo.

## Architecture

```
┌───────────────────────┐  binary packets over TCP   ┌──────────────────────┐  JSON over WebSocket   ┌─────────────────────┐
│  C++ sensor simulator  │ ─────────────────────────▶ │  Node.js gateway      │ ─────────────────────▶ │  React dashboard     │
│  (motion model +       │  fixed rate (100 Hz)       │  (TCP client + WS     │  downsampled (30 Hz)   │  (attitude / map /   │
│   IMU/GNSS synthesis)  │                            │   server + parser)    │                        │   charts)            │
└───────────────────────┘                            └──────────────────────┘                        └─────────────────────┘
```

<!-- Screenshots placeholder -->

## Quick Start

Three terminal tabs:

```bash
# 1. Build and run the C++ simulator
make run-sim

# 2. Start the Node.js gateway
cd gateway && npm ci && npm run dev

# 3. Start the React frontend
cd frontend && npm ci && npm run dev
# Open http://localhost:5173
```

Or use the top-level convenience targets:

```bash
make build-sim      # compile C++ simulator
make test           # run C++ + gateway tests
make dev            # start gateway + frontend together
```

## Data Flow

1. **Simulator** runs a figure-8 (Lemniscate of Bernoulli) vehicle trajectory at 100 Hz, synthesizes IMU + GNSS readings with configurable Gaussian noise, and streams **89-byte binary packets** over TCP.
2. **Gateway** reads the TCP byte stream, reframes it into discrete packets (sync word + CRC validation), decodes all fields, and broadcasts JSON to browser clients at 30 Hz via WebSocket. The 100→30 Hz downsampling happens here, not in the browser.
3. **Frontend** consumes the WebSocket, keeps a 60-second ring buffer of history, and renders three live panels: attitude indicator (artificial horizon + compass), position track (flat-earth ENU canvas), and telemetry charts (accelerometer + gyroscope).

## Binary Wire Format

See [`docs/wire-format.md`](docs/wire-format.md) for the complete packet specification. Key points:

- **89 bytes**, little-endian, fixed-size (no framing ambiguity once sync is found)
- 2-byte magic sync word `0xAD 0x7E` for stream reframing
- uint64 timestamp, float32 IMU (accel/gyro/mag), float32 quaternion (NED/ZYX), float64 lat/lon, CRC-16

Why binary instead of JSON: 89 bytes vs ~300 bytes JSON per packet; fixed-size framing; embedded-realistic (this is how real navigation hardware talks).

## Key Design Decisions

| Decision | Rationale |
|---|---|
| Fixed-rate producer (100 Hz) | Mirrors embedded sensor reality; decoupled from UI rate |
| Sync word + length gate + CRC | Classic stream-reframing pattern; robust to partial TCP reads |
| Gateway downsamples to 30 Hz | Protects DOM from 100 Hz updates; backpressure awareness |
| NED frame, ZYX quaternion | Standard navigation convention; avoids gimbal lock |
| Flat-earth projection | Sufficient for ≤50 km tracks; no map tile dependency |
| `history` in `useRef` not state | Avoids O(n) re-render on every packet for 1800-entry buffer |
| POSIX sockets, single-threaded | Matches embedded simplicity; fully reviewable |

## Limitations & Next Steps

- Single TCP client at a time (embedded-device model)
- No sensor fusion — quaternion is the "true state" from the simulator, not estimated from IMU
- Flat-earth diverges beyond ~50 km from origin (MapLibre GL swap-in noted in `PositionMap.tsx`)
- **Next steps:** complementary filter / Kalman filter for IMU-only orientation estimate; real phone sensor input via alternate gateway input; record/replay

---

*Built with [Claude Code](https://claude.ai/claude-code)*
