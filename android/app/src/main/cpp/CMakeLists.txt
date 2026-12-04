# The optional larger AI for Ask Scripture: llama.cpp (fetched at a pinned commit by
# scripts/fetch-llama.sh into ./llama.cpp) and a small JNI bridge (llm_jni.cpp, llm_engine.cpp).
# Built for arm64 phones only; the CPU code for each processor generation is built separately
# and the right one is loaded at run time, so it runs fast on new phones and still runs on old ones.
cmake_minimum_required(VERSION 3.22.1)
project(sinnerscure_llm C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

set(LLAMA_DIR ${CMAKE_CURRENT_LIST_DIR}/llama.cpp)
if(NOT EXISTS ${LLAMA_DIR}/CMakeLists.txt)
    message(FATAL_ERROR "llama.cpp is missing: run scripts/fetch-llama.sh in sinners-cure/ first")
endif()

set(BUILD_SHARED_LIBS ON CACHE BOOL "" FORCE)
set(LLAMA_BUILD_COMMON OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_TOOLS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_SERVER OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_APP OFF CACHE BOOL "" FORCE)
set(LLAMA_OPENSSL OFF CACHE BOOL "" FORCE)
set(LLAMA_CURL OFF CACHE BOOL "" FORCE)
set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
set(GGML_BACKEND_DL ON CACHE BOOL "" FORCE)
set(GGML_CPU_ALL_VARIANTS ON CACHE BOOL "" FORCE)
set(GGML_LLAMAFILE OFF CACHE BOOL "" FORCE)
set(GGML_OPENMP ON CACHE BOOL "" FORCE)
set(GGML_CPU_KLEIDIAI ON CACHE BOOL "" FORCE)
add_subdirectory(${LLAMA_DIR} build-llama)

add_library(sinnerscure_llm SHARED llm_jni.cpp llm_engine.cpp)
target_link_libraries(sinnerscure_llm llama ggml android log)
