# Real-Time Navigation & Telemetry Dashboard

A live ground-station dashboard that mirrors the product surface of a navigation/inertial-sensor system. A C++ sensor simulator streams binary telemetry over TCP; a Node.js gateway reframes and fans out the data over WebSocket; a React dashboard renders it in real-time across three panels: attitude indicator, position track, and live sensor charts.

Built as a portfolio piece for a role at a navigation/inertial-sensor company. Every layer is designed to be walked through in an interview: embedded-style C++ producer, event-driven Node.js bridge, and frontend-depth React with three distinct rendering problems.

---

## Architecture

```
┌───────────────────────┐  binary packets over TCP   ┌──────────────────────┐  JSON over WebSocket   ┌─────────────────────┐
│  C++ sensor simulator  │ ─────────────────────────▶ │  Node.js gateway      │ ─────────────────────▶ │  React dashboard     │
│  (motion model +       │  fixed rate (100 Hz)       │  (TCP client + WS     │  downsampled (30 Hz)   │  (attitude / map /   │
│   IMU/GNSS synthesis)  │                            │   server + parser)    │                        │   charts)            │
└───────────────────────┘                            └──────────────────────┘                        └─────────────────────┘
```

---

## Quick Start

Three terminal tabs:

```bash
# 1. Build and run the C++ simulator (port 5005, 100 Hz)
make build-sim
make run-sim

# 2. Start the Node.js gateway (connects to port 5005, serves WS on port 8080)
cd gateway && npm install && npm run dev

# 3. Start the React dashboard
cd frontend && npm install && npm run dev
# Open http://localhost:5173
```

Or use top-level Makefile targets:

```bash
make build-sim   # compile C++ simulator
make test        # run C++ + gateway tests
make dev         # gateway + frontend together (after make build-sim)
```

---

## Data Flow

### 1 → Simulator (C++)

Runs a [Lemniscate of Bernoulli](https://en.wikipedia.org/wiki/Lemniscate_of_Bernoulli) figure-8 trajectory in local ENU coordinates. For each tick (100 Hz):
- **Motion model** advances position, velocity, and attitude (roll/pitch/yaw → quaternion).
- **Sensor model** synthesizes body-frame IMU readings: gravity is rotated from NED into the body frame via the ZYX rotation matrix; Earth's magnetic field is similarly rotated; configurable Gaussian noise and per-axis biases are added.
- **Server** packs an 89-byte binary packet (see Wire Format) and writes it to the TCP client.

### 2 → Gateway (Node.js / TypeScript)

Bridges the TCP byte stream to WebSocket:
- `TcpClient`: connects with exponential-backoff reconnect. No threads — purely event-driven (`socket.on('data', ...)`, `setTimeout` for reconnect).
- `StreamParser`: the [stream-reframing problem](https://www.rfc-editor.org/rfc/rfc9112#section-7). TCP delivers a byte stream, not messages. The parser scans for the sync word `0xAD 0x7E`, validates CRC-16, and assembles complete 89-byte packets regardless of how TCP fragmented them.
- `WsServer`: fans out decoded packets to all browser clients. A `setInterval(33ms)` broadcasts the latest staged packet at ~30 Hz, decoupling the 100 Hz producer rate from the browser frame rate. Slow clients are skipped via `bufferedAmount` check (backpressure guard).

### 3 → Frontend (React / TypeScript / Vite)

- `useTelemetry`: WebSocket hook with reconnect, stale detection, and a `RingBuffer<TelemetryPacket>` (1800 entries = 60 s history). History lives in a `useRef` — not state — to avoid O(n) re-renders on every 30 Hz packet. Only `latest` (the current packet) and `status` trigger re-renders.
- **AttitudeIndicator**: Canvas artificial horizon. Quaternion → roll/pitch via ZYX formula; sky/ground gradient tilts and shifts; pitch ladder and bank angle scale overlay; yellow aircraft symbol.
- **HeadingCompass**: Rotating heading tape from quaternion yaw; cardinal labels; lubber line; numeric heading readout.
- **PositionMap**: Flat-earth ENU canvas plot. Origin locked on first packet; bounding box auto-scales; trail gradient from grey (old) to blue (current). MapLibre GL can replace this component for a real basemap with no API key — commented in source.
- **TelemetryCharts**: `recharts` LineChart with `isAnimationActive={false}` (critical for smooth real-time updates); subsampled to 200 points; accelerometer and gyroscope panels.

---

## Binary Wire Format

Full specification: [`docs/wire-format.md`](docs/wire-format.md)

**89 bytes, little-endian, fixed-size.**

| Field | Size | Type | Notes |
|-------|------|------|-------|
| magic | 2 | `0xAD 0x7E` | Sync word for reframing |
| type / version | 2 | uint8 | 0x01 / 0x01 |
| timestamp_us | 8 | uint64 LE | µs since sim start |
| accel x/y/z | 12 | float32×3 | m/s², body frame |
| gyro x/y/z | 12 | float32×3 | rad/s, body frame |
| mag x/y/z | 12 | float32×3 | μT, body frame |
| quaternion w/x/y/z | 16 | float32×4 | NED→body, ZYX |
| latitude | 8 | float64 LE | degrees WGS-84 |
| longitude | 8 | float64 LE | degrees WGS-84 |
| altitude | 4 | float32 LE | m above ellipsoid |
| fix_status | 1 | uint8 | 0–3 |
| sequence | 2 | uint16 LE | wraps at 65535 |
| CRC-16 | 2 | uint16 LE | CCITT-XMODEM over [0..86] |

**Why binary instead of JSON?** 89 bytes vs ~300 bytes per packet at 100 Hz. Fixed-size framing makes sync-word scanning simple and robust. This is how real navigation hardware talks.

> *Note:* The project brief stated 85 bytes — an arithmetic error (both lat and lon are `float64`). This document is the source of truth; both implementations derive from this table.

---

## Key Design Decisions

| Decision | Rationale |
|---|---|
| Fixed-rate producer (100 Hz) | Mirrors embedded sensor reality; rate is decoupled from the UI |
| Sync word + CRC reframing | Robust to TCP fragmentation; survives partial reads and line noise |
| Downsampling at the gateway (not the browser) | One place to control fan-out rate; protects DOM regardless of client count |
| NED frame, ZYX quaternion | Aviation standard; avoids gimbal lock; interview-relevant convention |
| POSIX sockets only in C++ | No external deps; builds anywhere with CMake; single-threaded matches embedded device model |
| Flat-earth projection in PositionMap | Accurate to ~1 m for tracks under 50 km; zero external dependency |
| `history` in `useRef` not `useState` | 1800-entry ring buffer: only chart updates need it, not every 30 Hz render |
| `isAnimationActive={false}` on all chart Lines | Recharts animates by default; disabling it is mandatory for smooth real-time updates |

---

## Coordinate Frames

- **NED** (North-East-Down): navigation reference frame. Gravity points along +D.
- **Body frame**: X = forward, Y = right, Z = down. At rest, `accel_z ≈ +9.81 m/s²`.
- **Quaternion `(w, x, y, z)`**: NED → body rotation, ZYX convention (yaw first, then pitch, then roll).
- **Euler extraction**: `roll = atan2(2(wx+yz), 1-2(x²+y²))`, `pitch = asin(2(wy-zx))`, `yaw = atan2(2(wz+xy), 1-2(y²+z²))`.

---

## Limitations & Next Steps

- **Single TCP client** — matches an embedded device (one sensor, one connection). Multiple clients would need a demux layer.
- **No sensor fusion** — the quaternion is the simulator's "true state", not estimated from the noisy IMU. A complementary filter or Kalman filter would be the natural next step (and a strong portfolio addition for a navigation role).
- **Flat-earth diverges beyond ~50 km** — swap in MapLibre GL for real-map display with no API key (open raster tiles or PMTiles).
- **Gyro rates are bias+noise only** — a full implementation would compute true angular velocity from consecutive quaternion states using the kinematic equations.
- **No record/replay** — capturing the stream to a file and replaying it would make the demo deterministic for presentations.

---

*Built with [Claude Code](https://claude.ai/claude-code)*
