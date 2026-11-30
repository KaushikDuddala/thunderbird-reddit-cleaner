#!/bin/sh
set -eu

cd "$(dirname "$0")"

if ! command -v zip >/dev/null 2>&1; then
  echo "error: 'zip' is required to build the XPI." >&2
  exit 1
fi

VERSION=$(sed -n 's/^[[:space:]]*"version":[[:space:]]*"\([^"]*\)".*/\1/p' manifest.json | head -n 1)
if [ -z "$VERSION" ]; then
  echo "error: could not read the version from manifest.json." >&2
  exit 1
fi

OUT="dist/reddit-link-cleaner-${VERSION}.xpi"

rm -rf dist
mkdir -p dist

# manifest.json must be at the root of the archive. LICENSE goes along for the
# ride so the distributed XPI carries the MIT notice.
zip -r -X -q "$OUT" manifest.json src icons options LICENSE -x '*.DS_Store'

echo "Built $OUT"
