#!/usr/bin/env bash
# Downloads llama.cpp at a pinned commit into the Android project, for the optional larger AI in
# Settings (android/app/src/main/cpp). Run before building the APK (the CI workflow does this).
# To update: pick a newer release tag, put its commit here, and check the AI on a phone.
set -euo pipefail
cd "$(dirname "$0")/.."

TAG=b12800
COMMIT=47d6192fce301f627c4d3e1c6910588c364dce0e
DIR=android/app/src/main/cpp/llama.cpp

if [ -d "$DIR/.git" ] && [ "$(git -C "$DIR" rev-parse HEAD)" = "$COMMIT" ]; then
  echo "llama.cpp $TAG already here"
  exit 0
fi
rm -rf "$DIR"
git clone -q --depth 1 --branch "$TAG" https://github.com/ggml-org/llama.cpp "$DIR"
got=$(git -C "$DIR" rev-parse HEAD)
if [ "$got" != "$COMMIT" ]; then
  echo "llama.cpp $TAG is $got, expected $COMMIT" >&2
  exit 1
fi
echo "llama.cpp $TAG ready"
