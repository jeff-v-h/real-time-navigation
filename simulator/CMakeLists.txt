cmake_minimum_required(VERSION 3.16)
project(nav_sim CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_compile_options(-Wall -Wextra)

include_directories(include)

add_executable(nav_sim
    src/main.cpp
    src/packet.cpp
    src/motion_model.cpp
    src/sensors.cpp
    src/server.cpp
)

add_executable(test_packet
    tests/test_packet.cpp
    src/packet.cpp
)

enable_testing()
add_test(NAME PacketTest COMMAND test_packet)
