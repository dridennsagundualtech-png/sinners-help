#!/usr/bin/env bash
# Downloads the offline read-aloud engine (sherpa-onnx AAR) into the Android project, with the
# English part of espeak-ng's pronunciation data, which the voice Alan needs. Run before building
# the APK (the CI workflow does this). The voices themselves are not in the APK: people download
# them in Settings (scripts/pack-voices.sh, src/lib/voice-packs.ts).
set -euo pipefail
cd "$(dirname "$0")/.."

SHERPA=1.13.8
APP=android/app
VOICES=$APP/src/main/assets/voices
RELEASES=https://github.com/k2-fsa/sherpa-onnx/releases/download

mkdir -p "$APP/libs"
curl -fsSL --retry 3 -o "$APP/libs/sherpa-onnx.aar" \
  "$RELEASES/v$SHERPA/sherpa-onnx-$SHERPA.aar"

tmp=$(mktemp -d)
curl -fsSL --retry 3 "$RELEASES/tts-models/vits-piper-en_GB-alan-medium.tar.bz2" | tar xj -C "$tmp"
rm -rf "$VOICES"
mkdir -p "$VOICES"
cp -r "$tmp/vits-piper-en_GB-alan-medium/espeak-ng-data" "$VOICES/espeak-ng-data"
find "$VOICES/espeak-ng-data" -maxdepth 1 -name '*_dict' ! -name en_dict -delete
rm -rf "$tmp"

test -s "$VOICES/espeak-ng-data/en_dict" && test -s "$VOICES/espeak-ng-data/phontab"
unzip -l "$APP/libs/sherpa-onnx.aar" | grep -q "jni/arm64-v8a/libsherpa-onnx-jni.so"
du -sh "$APP/libs/sherpa-onnx.aar" "$VOICES"/*
