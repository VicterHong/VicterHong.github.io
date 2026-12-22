#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
width=1440
rustc --edition=2021 -O scripts/render/finish.rs -o "$scratch/finish"
blender -b --python-exit-code 1 -P scripts/render/studio.py -- "$scratch/studio.png" "$width" 24
ffmpeg -loglevel error -i "$scratch/studio.png" -pix_fmt rgba -f rawvideo - \
  | "$scratch/finish" "$width" \
  | ffmpeg -loglevel error -f rawvideo -pix_fmt rgba -s "${width}x${width}" -i - \
    -vf "curves=all='0/0 0.22/0.19 0.67/0.71 0.86/1 1/1'" \
    -frames:v 1 -c:v libwebp -quality 90 -compression_level 6 "$scratch/studio.webp"
install -m 644 "$scratch/studio.webp" assets/img/studio.webp
