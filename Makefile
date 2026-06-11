JOBS := $(shell sysctl -n hw.logicalcpu 2>/dev/null || nproc 2>/dev/null || echo 4)

.PHONY: cmake-check build-sim run-sim install-gateway install-frontend install dev test clean

cmake-check:
	@which cmake > /dev/null 2>&1 || \
	  (echo "ERROR: cmake not found. Install with: brew install cmake"; exit 1)

build-sim: cmake-check
	cmake -S simulator -B simulator/build -DCMAKE_BUILD_TYPE=Release
	cmake --build simulator/build -j$(JOBS)

run-sim: build-sim
	./simulator/build/nav_sim --port 5005 --rate 100 --noise 0.05 --amplitude 200

install-gateway:
	cd gateway && npm ci

install-frontend:
	cd frontend && npm ci

install: install-gateway install-frontend

dev: install
	@(cd gateway && npm run dev) & \
	 (cd frontend && npm run dev) & \
	 wait

test: build-sim install-gateway
	cd simulator/build && ctest --output-on-failure
	cd gateway && npm test

clean:
	rm -rf simulator/build frontend/dist gateway/dist
