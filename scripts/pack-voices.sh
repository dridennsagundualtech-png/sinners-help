#!/usr/bin/env bash
# Makes the voice files people download in Settings (src/lib/voice-packs.ts) into voice-packs/:
#   supertonic.zip = Supertonic 3 int8 (Grace = style F1, Gabriel = style M5)
#   alan.zip       = Piper en_GB-alan-medium
# Published once by .github/workflows/sinners-help-voices.yml. The app checks their SHA-256, so a
# changed file needs a new release tag and new checksums in voice-packs.ts.
set -euo pipefail
cd "$(dirname "$0")/.."
MODELS=https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models
out=$PWD/voice-packs
rm -rf "$out"
mkdir -p "$out/supertonic" "$out/alan"
tmp=$(mktemp -d)
curl -fsSL --retry 3 "$MODELS/vits-piper-en_GB-alan-medium.tar.bz2" | tar xj -C "$tmp"
curl -fsSL --retry 3 "$MODELS/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2" | tar xj -C "$tmp"
A="$tmp/vits-piper-en_GB-alan-medium"
cp "$A/en_GB-alan-medium.onnx" "$out/alan/model.onnx"
cp "$A/tokens.txt" "$out/alan/"
cp "$A/MODEL_CARD" "$out/alan/" 2>/dev/null || true
ST="$tmp/sherpa-onnx-supertonic-3-tts-int8-2026-05-11"
for f in duration_predictor.int8.onnx text_encoder.int8.onnx vector_estimator.int8.onnx \
  vocoder.int8.onnx tts.json unicode_indexer.bin voice.bin LICENSE; do
  cp "$ST/$f" "$out/supertonic/"
done
for p in supertonic alan; do
  find "$out/$p" -type f -exec touch -t 202601010000 {} +
  (cd "$out/$p" && find . -type f | sort | sed 's|^\./||' | zip -X -9 -q "../$p.zip" -@)
done
rm -rf "$tmp"
(cd "$out" && sha256sum ./*.zip && stat -c '%s %n' ./*.zip)
