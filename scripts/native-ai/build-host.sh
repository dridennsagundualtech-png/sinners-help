#!/usr/bin/env bash
# Builds llama.cpp and scripts/native-ai/engine-test for this computer (Linux), to check the
# phone's native AI engine without a phone. Needs cmake, ninja and g++. Prints the test's path.
set -euo pipefail
cd "$(dirname "$0")/../.."
bash scripts/fetch-llama.sh >&2
CPP=android/app/src/main/cpp
OUT=${NATIVE_AI_BUILD:-/tmp/native-ai-build}
cmake -S "$CPP/llama.cpp" -B "$OUT/llama" -G Ninja -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF \
  -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF -DLLAMA_BUILD_TOOLS=OFF -DLLAMA_BUILD_SERVER=OFF \
  -DLLAMA_BUILD_COMMON=OFF -DLLAMA_OPENSSL=OFF -DLLAMA_CURL=OFF -DGGML_OPENMP=OFF >&2
cmake --build "$OUT/llama" --target llama -j"$(nproc)" >&2
g++ -std=c++17 -O2 -g -Wall -Wno-deprecated-declarations ${NATIVE_AI_CXXFLAGS:-} \
  -I"$CPP" -I"$CPP/llama.cpp/include" -I"$CPP/llama.cpp/ggml/include" \
  scripts/native-ai/engine-test.cpp "$CPP/llm_engine.cpp" \
  -Wl,--start-group $(find "$OUT/llama" -name '*.a') -Wl,--end-group -lpthread -ldl \
  -o "$OUT/engine-test" >&2
echo "$OUT/engine-test"
