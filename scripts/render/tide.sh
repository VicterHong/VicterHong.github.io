#!/usr/bin/env bash
# Render ombak galeri beranda, lalu simpan versi transparan untuk web.
set -euo pipefail
cd "$(dirname "$0")/../.."
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
blender -b --python-exit-code 1 -P scripts/render/tide.py -- "$scratch/tide.png" 2600 40
python3 scripts/render/tide_web.py "$scratch/tide.png" assets/img/tide.webp
