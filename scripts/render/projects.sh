#!/usr/bin/env bash
# Tiga lapisan transparan untuk halaman studi kasus. Tanpa argumen: MINA dan Spareparts.
set -euo pipefail
cd "$(dirname "$0")/../.."
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
width=1536
mkdir -p assets/img/projects
for project in "${@:-mina spareparts}"; do
  for name in $project; do
    blender -b --python-exit-code 1 -P scripts/render/hardware.py -- "$scratch" "$name" "$width" 40
    for layer in 0 1 2; do
      ffmpeg -loglevel error -y -i "$scratch/$name$layer.png" -frames:v 1 -c:v libwebp -quality 90 -compression_level 6 "$scratch/$name$layer.webp"
      install -m 644 "$scratch/$name$layer.webp" "assets/img/projects/$name$layer.webp"
    done
  done
done
