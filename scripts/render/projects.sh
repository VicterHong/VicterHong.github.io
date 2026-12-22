#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
width=768
rustc --edition=2021 -O scripts/render/finish.rs -o "$scratch/finish"
mkdir -p assets/img/projects
for project in mina spareparts whatsapp-bot; do
  blender -b --python-exit-code 1 -P scripts/render/hardware.py -- "$scratch" "$project" "$width" 10
  for layer in 0 1 2; do
    name="$project$layer"
    ffmpeg -loglevel error -i "$scratch/$name.png" -pix_fmt rgba -f rawvideo - \
      | "$scratch/finish" "$width" \
      | ffmpeg -loglevel error -f rawvideo -pix_fmt rgba -s "${width}x${width}" -i - \
          -frames:v 1 -c:v libwebp -quality 87 -compression_level 6 "$scratch/$name.webp"
    install -m 644 "$scratch/$name.webp" "assets/img/projects/$name.webp"
  done
done
