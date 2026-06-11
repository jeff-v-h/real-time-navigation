# Project Brief: Real-Time Navigation & Telemetry Dashboard

## 1. What we're building

A **real-time navigation and telemetry dashboard** that mirrors the product surface of a navigation/
inertial-sensor company. It has two halves connected by a streaming link:

1. **A C++ sensor simulator (the "device").** A standalone C++ program that runs a simulated
   vehicle motion model, derives realistic IMU + GNSS sensor readings (with noise), serializes
   them in a compact binary format, and streams them over a socket at a fixed real-time rate.
2. **A TypeScript + React dashboard (the "ground station").** A web UI that ingests the stream
   (via a thin Node.js gateway) and visualizes it live: an **attitude + heading display**
   (artificial horizon + compass), a **position track on a map**, and **live telemetry charts** of
   the raw sensor channels.

The point of the project is to demonstrate, in one coherent artifact: strong React/TypeScript, a
Node.js event-driven backend, **and** the ability to bridge a real-time embedded-style C++ producer
to a polished UI — which is exactly the integration story the target role is about.

**No hardware required.** The C++ simulator stands in for a real sensor. Optionally, the gateway can
also accept input from a phone sensor-logging app as a stretch goal (see §8), but the default
end-to-end demo runs with zero hardware.

---

## 2. Why it's built this way (design intent — keep these in mind)

- The **C++ side is a real differentiator**, not a toy. Treat it as embedded-style code: a fixed
  update loop, an explicit binary wire format, attention to coordinate frames and units. This is
  the part that separates the author from a frontend-only candidate.
- The **Node.js gateway** exists to show understanding of Node's asynchronous, event-driven model:
  it reads a TCP byte stream, reframes/parses binary packets, and fans them out to browser clients
  over WebSockets. Keep it thin and legible.
- The **React app** must show genuine frontend depth across three different rendering problems:
  custom 2D/3D drawing (attitude), mapping (position), and time-series (charts) — plus solid
  real-time state management and graceful handling of connection loss / backpressure.
- **TypeScript everywhere on the JS side**, with real interfaces/types for the decoded packet
  schema shared between gateway and frontend.
- Favor **clarity and explainability** over cleverness — the author needs to be able to walk an
  interviewer through every layer.

---

## 3. Architecture

```
┌───────────────────────┐  binary packets over TCP   ┌──────────────────────┐  JSON over WebSocket   ┌─────────────────────┐
│  C++ sensor simulator  │ ─────────────────────────▶ │  Node.js gateway      │ ─────────────────────▶ │  React dashboard     │
│  (motion model +       │  fixed rate (e.g. 100 Hz)  │  (TCP client + WS     │  downsampled (e.g.     │  (attitude / map /   │
│   IMU/GNSS synthesis)  │                            │   server + parser)    │  20–60 Hz)             │   charts)            │
└───────────────────────┘                            └──────────────────────┘                        └─────────────────────┘
```

- Simulator → gateway: raw, full-rate **binary** (compact, embedded-realistic).
- Gateway → browser: **JSON** (or a typed binary if ambitious), downsampled to a UI-friendly rate,
  fanned out to all connected clients.
- The gateway also exposes a tiny health/status endpoint and handles the device dropping/reconnecting.

---

## 4. Repo structure (target)

```
.
├── README.md                     # architecture, screenshots, design decisions, run instructions
├── PROJECT_BRIEF.md              # this file
├── Makefile                      # top-level: build-sim, run-sim, dev (gateway+frontend), clean
├── docs/
│   └── wire-format.md            # the binary packet spec (single source of truth, see §5)
├── simulator/                    # C++ "device"
│   ├── CMakeLists.txt
│   ├── README.md                 # how to build/run just the simulator
│   ├── include/
│   │   ├── motion_model.hpp      # vehicle kinematics / trajectory generation
│   │   ├── sensors.hpp           # IMU + GNSS synthesis from true state, with noise
│   │   ├── packet.hpp            # binary packet layout, pack/serialize
│   │   └── server.hpp            # TCP server that streams packets at a fixed rate
│   ├── src/
│   │   ├── motion_model.cpp
│   │   ├── sensors.cpp
│   │   ├── packet.cpp
│   │   ├── server.cpp
│   │   └── main.cpp              # arg parsing: rate, port, trajectory, noise level
│   └── tests/                    # lightweight tests (e.g. packet round-trip, model sanity)
│       └── test_packet.cpp
├── gateway/                      # Node.js + TypeScript bridge
│   ├── package.json
│   ├── tsconfig.json
│   ├── src/
│   │   ├── index.ts              # wires TCP client + WS server together
│   │   ├── tcpClient.ts          # connects to simulator, handles reconnect
│   │   ├── parser.ts             # reframes byte stream into packets, decodes per wire-format.md
│   │   ├── wsServer.ts           # WebSocket server, client fan-out, downsampling
│   │   └── types.ts              # shared decoded-packet TypeScript types
│   └── tests/
│       └── parser.test.ts        # decode known byte buffers -> expected objects
├── frontend/                     # React + TypeScript dashboard
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts            # use Vite
│   ├── index.html
│   └── src/
│       ├── main.tsx
│       ├── App.tsx               # layout: attitude | map | charts panels
│       ├── types.ts              # mirrors gateway/src/types.ts (shared packet schema)
│       ├── hooks/
│       │   └── useTelemetry.ts   # WS connection, parsing, buffered state, reconnect/health
│       ├── components/
│       │   ├── AttitudeIndicator.tsx   # artificial horizon (pitch/roll) — canvas or SVG
│       │   ├── HeadingCompass.tsx      # heading/yaw compass
│       │   ├── PositionMap.tsx         # track on a map (see §6 for mapping approach)
│       │   ├── TelemetryCharts.tsx     # live time-series of accel/gyro/etc.
│       │   ├── ConnectionStatus.tsx    # connected / reconnecting / device down
│       │   └── StatPanel.tsx           # numeric readouts (lat/lon/alt, rates, fix status)
│       └── lib/
│           └── ringBuffer.ts           # fixed-size buffer for chart history
└── .gitignore
```

---

## 5. The binary wire format (define this first — it's the contract)

Write `docs/wire-format.md` as the single source of truth, then implement it in both C++
(`packet.hpp/.cpp`) and TypeScript (`gateway/src/parser.ts`). Suggested packet:

- **Header:** a 2-byte sync/magic value (for reframing), 1-byte packet type, 1-byte version.
- **Timestamp:** uint64 microseconds since start.
- **IMU:** 3× float32 accelerometer (m/s²), 3× float32 gyroscope (rad/s), 3× float32 magnetometer.
- **Orientation (true state, for the attitude display):** roll/pitch/yaw as 3× float32 (rad), or a
  quaternion (4× float32) — quaternion is the more "navigation-company" choice; document the
  convention.
- **GNSS:** float64 latitude, float64 longitude, float32 altitude, plus a fix-status byte.
- **Optional:** a uint16 sequence number and/or a checksum (CRC) to show framing/integrity awareness.

Pin **endianness** explicitly (little-endian is fine) and document every field's unit and frame.
This document is gold in an interview — it shows you think in terms of contracts and units.

---

## 6. Component specs

### C++ simulator
- **Motion model:** generate a smooth, plausible trajectory. A good default: a vehicle moving along
  a parameterized path (e.g. a figure-eight or waypoint loop) with realistic velocity/acceleration,
  producing *true* orientation, angular rates, and position over time. Keep the "true state"
  internally; sensors are derived from it.
- **Sensor synthesis:** from the true state, compute what each sensor would read, then add
  configurable Gaussian noise and (bonus) a small constant bias per axis — this realism is a
  talking point. Accelerometer should include gravity in the body frame; document the frame math.
- **Server:** a fixed-rate loop (configurable, default 100 Hz) that packs a packet per tick and
  writes it to a connected TCP client. Handle client connect/disconnect cleanly. Keep it
  single-threaded and simple unless there's a clear reason not to.
- **CLI args:** `--port`, `--rate`, `--trajectory`, `--noise`. Use only the standard library +
  POSIX sockets (or a tiny header-only lib) — avoid heavy deps so it builds anywhere with CMake.
- **Tests:** at minimum a packet pack/parse round-trip and a sanity check on the motion model
  (e.g. a stationary trajectory yields ~1g on the right axis and ~0 angular rate).

### Node.js + TypeScript gateway
- `tcpClient.ts`: connect to the simulator; on disconnect, retry with backoff. Emit raw bytes.
- `parser.ts`: maintain a buffer, find the sync word, validate length/checksum, decode fields per
  the wire format into typed objects. Handle partial packets across chunk boundaries (this is the
  classic Node stream-reframing problem — do it correctly and be ready to explain it).
- `wsServer.ts`: accept browser clients, fan out decoded packets, **downsample** to a UI rate
  (don't push 100 Hz to the DOM), drop/coalesce if a client is slow (basic backpressure awareness).
- `types.ts`: the decoded packet interface — the shared schema with the frontend.
- Be explicit about Node's event-driven model in comments: this code is a showcase of it.

### React + TypeScript frontend (Vite)
- `useTelemetry.ts`: open the WebSocket, decode messages into typed state, keep a rolling history in
  a ring buffer for charts, expose latest sample + connection status, auto-reconnect.
- `AttitudeIndicator.tsx`: an **artificial horizon** driven by pitch/roll — sky/ground split that
  tilts and shifts. Canvas or SVG; smooth at the UI frame rate. This is the visual centerpiece.
- `HeadingCompass.tsx`: a rotating compass/heading tape driven by yaw.
- `PositionMap.tsx`: plot the position track. **Mapping approach:** to keep it dependency-light and
  offline-friendly, default to drawing the track on a simple 2D canvas/SVG plane (local ENU
  coordinates) with a trail. If a real basemap is wanted, MapLibre GL (open, no API key) is the
  preferred option — note this as a swappable choice, don't require a token.
- `TelemetryCharts.tsx`: live time-series of accelerometer/gyro (and others) from the ring buffer.
  A lightweight charting lib is fine; ensure it stays smooth with continuous updates.
- `ConnectionStatus.tsx` + `StatPanel.tsx`: show device/connection health and numeric readouts.
- Handle the unhappy paths visibly: device down, gateway down, stale data.

---

## 7. README.md (write it like a product/portfolio piece)

Sections: a one-paragraph pitch (what it is and why it resembles a real nav-product ground
station); an architecture diagram (reuse §3); the data-flow explanation including the binary wire
format and why binary; key design decisions and tradeoffs (fixed-rate producer, reframing across
chunks, downsampling/backpressure, coordinate frames/units, quaternion vs Euler); a screenshots/GIF
section; limitations and next steps (e.g. real sensor fusion / Kalman filter as a future addition);
and clear run instructions (build the simulator, start gateway + frontend, open the browser).
Mention it was built with Claude Code if you like.

---

## 8. Stretch goals (optional, clearly separated)

- **Real phone sensor input:** an alternate gateway input that accepts IMU/GPS from a free phone
  sensor-logging app, so the same dashboard can show real device data with zero purchased hardware.
- **A simple sensor-fusion estimate:** a complementary or Kalman filter (in C++ or the gateway)
  that fuses accel+gyro into an orientation estimate, displayed alongside the true state — this is
  a strong, role-relevant flourish and a natural bridge toward later robotics learning.
- **Record/replay:** capture a stream to a file and replay it, so the demo is deterministic.

Keep stretch goals out of the core build until the main three-panel demo works end-to-end.

---

## 9. Tooling / quality bar

- **C++:** C++17 or later, CMake build, compiles cleanly with `-Wall -Wextra`. Minimal/no external
  deps. Small test target.
- **Gateway & frontend:** TypeScript strict mode on both. ESLint + Prettier. Vite for the frontend.
- **Tests:** gateway parser tests (decode known buffers); C++ packet round-trip + model sanity;
  a couple of frontend unit tests for pure logic (e.g. ring buffer, unit conversions).
- **Makefile** top-level targets: `build-sim`, `run-sim`, `dev` (gateway + frontend together),
  `test`, `clean`.
- **.gitignore:** build dirs (`simulator/build`), `node_modules`, Vite output, editor files.
- Everything runs locally with three processes; document the exact commands.

---

## 10. Build order for Claude Code (do these in sequence)

1. Scaffold the full directory tree, top-level `Makefile`, `.gitignore`, and stub READMEs.
2. Write `docs/wire-format.md` (the packet contract) **first** — everything else implements it.
3. **C++ simulator:** `packet` (pack + round-trip test) → `motion_model` → `sensors` →
   `server` → `main` with CLI args. Verify it builds and streams (e.g. inspect bytes with `nc`).
4. **Gateway:** `types.ts` → `parser.ts` (+ tests against known buffers) → `tcpClient.ts` →
   `wsServer.ts` → `index.ts`. Verify it connects to the running simulator and serves WS clients.
5. **Frontend:** Vite + React + TS setup → `types.ts` + `useTelemetry.ts` → `ConnectionStatus`
   + `StatPanel` (prove data flows) → `AttitudeIndicator` → `HeadingCompass` → `PositionMap` →
   `TelemetryCharts` → assemble in `App.tsx`.
6. Write the real `README.md` (architecture, decisions, screenshots placeholder, run steps).
7. Final pass: `make test`, lint/format both JS packages, confirm `make run-sim` + `make dev`
   gives a working end-to-end live dashboard. Then consider stretch goals.

> Before installing toolchains (CMake/compilers) or running long build/install steps, pause and
> confirm with me.