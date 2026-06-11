# C++ Sensor Simulator

Standalone C++ program that simulates a vehicle moving in a figure-8 trajectory, synthesizes IMU + GNSS sensor readings (with noise), and streams binary packets over TCP at a configurable rate.

## Build

```bash
# From the repo root:
make build-sim

# Or manually:
cmake -S simulator -B simulator/build -DCMAKE_BUILD_TYPE=Release
cmake --build simulator/build -j4
```

Requires: C++17 compiler (clang++ or g++), CMake 3.16+.

## Run

```bash
./simulator/build/nav_sim [options]

Options:
  --port <n>        TCP port to listen on  (default: 5005)
  --rate <hz>       Packet rate in Hz      (default: 100)
  --noise <sigma>   IMU noise std-dev      (default: 0.05)
  --amplitude <m>   Figure-8 size in m    (default: 200)
```

## Test

```bash
cd simulator/build && ctest --output-on-failure
```

## Inspect the stream

With the simulator running, use `nc` to verify the byte stream:

```bash
nc localhost 5005 | xxd | head -5
# Expect: first two bytes 0xad 0x7e (magic), data arrives continuously
```
