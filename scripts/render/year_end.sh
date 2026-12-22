#!/usr/bin/env bash
# Render gambar email akhir tahun dari sampul proyek yang sedang dipakai.
set -euo pipefail
cd "$(dirname "$0")/../.."
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
python3 - "$scratch" <<'PY'
import sys
from PIL import Image
for slug in ('mina', 'spareparts', 'whatsapp-bot', 'aura'):
    Image.open(f'assets/img/sleeve-{slug}.webp').convert('RGB').save(f'{sys.argv[1]}/{slug}.png')
PY
blender -b --python-exit-code 1 -P scripts/render/year_end.py -- "$scratch" "$scratch/tree.png" 1500 150
python3 - "$scratch/tree.png" <<'PY'
import sys
from PIL import Image
art = Image.open(sys.argv[1]).convert('RGB').resize((1200, 1200), Image.Resampling.LANCZOS)
art.save('assets/img/email-akhir-tahun.jpg', quality=82, optimize=True, progressive=True)
PY
