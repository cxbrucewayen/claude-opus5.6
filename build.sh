#!/bin/bash
# Builds build/film. Needs ispc, g++ and an Open Image Denoise 2.x runtime (set OIDN_LIB to libOpenImageDenoise.so.2).
cd "$(dirname "$0")"; mkdir -p build
ispc -O3 --target=avx512skx-x16 --opt=fast-math --math-lib=fast --wno-perf --pic src/film.ispc -o build/film_ispc.o -h build/film_ispc.h 2> >(grep -A4 -i error) || exit 1
g++ -O3 -march=native -ffast-math -fno-finite-math-only -std=c++20 -c src/core.cpp -o build/core.o & g++ -O3 -march=native -std=c++20 -c src/film.cpp -o build/film.o & wait
g++ build/film.o build/core.o build/film_ispc.o -o build/film -ldl -lpthread
