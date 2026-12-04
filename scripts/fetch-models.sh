#!/usr/bin/env bash
# Downloads the meaning-search model into public/models/minilm (not kept in git). The app runs it
# on the phone to understand a question; scripts/build-embeddings.ts used the same file for the
# verse vectors in public/search, so both must stay identical.
#   all-MiniLM-L6-v2 (sentence-transformers, Apache-2.0), int8 ONNX + BERT vocabulary,
#   redistributed unmodified in the npm package below. Both files are checked against pinned sha256.
set -euo pipefail
cd "$(dirname "$0")/.."

PKG=@clay-design-system/embeddings@0.24.1
MODEL_SHA=afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1
VOCAB_SHA=07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3
OUT=public/models/minilm

if [ -f "$OUT/model.onnx" ] && echo "$MODEL_SHA  $OUT/model.onnx" | sha256sum -c --status -; then
  echo "search model already in $OUT"
  exit 0
fi

tmp=$(mktemp -d)
(cd "$tmp" && npm pack "$PKG" --silent >/dev/null && tar xzf ./*.tgz)
echo "$MODEL_SHA  $tmp/package/model/all-MiniLM-L6-v2-q8.onnx" | sha256sum -c -
echo "$VOCAB_SHA  $tmp/package/model/vocab.txt" | sha256sum -c -

mkdir -p "$OUT"
cp "$tmp/package/model/all-MiniLM-L6-v2-q8.onnx" "$OUT/model.onnx"
cp "$tmp/package/model/vocab.txt" "$OUT/vocab.txt"
cp "$tmp/package/model/NOTICE" "$OUT/NOTICE"
rm -rf "$tmp"
du -sh "$OUT"/*
