#!/bin/sh
set -eu

cd "$(dirname "$0")"

VERSION=$(python3 -c "import json;print(json.load(open('manifest.json'))['version'])")
OUT="dist/reddit-link-cleaner-${VERSION}.xpi"

rm -rf dist
mkdir -p dist

# manifest.json must be at the root of the archive.
zip -r -X -q "$OUT" manifest.json src icons options -x '*.DS_Store'

echo "Built $OUT"
