"""Kemas hasil panggung.py menjadi foto mendatar, dan versi tegak untuk ponsel di beranda.

python3 scripts/render/panggung_web.py FOLDER   (jalankan dari akar repo, perlu Pillow)
"""
import sys
from pathlib import Path

from PIL import Image

source = Path(sys.argv[1])
target = Path('assets/img/panggung')
target.mkdir(exist_ok=True)
WIDE, TALL = (2400, 1500), (1200, 1500)
CENTER = .645  # bendanya berdiri sedikit di kanan supaya sisi kiri kosong untuk teks

for name in ('spareparts', 'aura', 'mina', 'whatsapp-bot', 'situs'):
    photo = Image.open(source / f'{name}.png').convert('RGB').resize(WIDE, Image.Resampling.LANCZOS)
    photo.save(target / f'{name}.webp', quality=90, method=6)
    if name == 'situs':
        continue  # tidak dipakai di beranda, jadi tidak perlu versi tegak
    left = round(WIDE[0] * CENTER - TALL[0] / 2)
    photo.crop((left, 0, left + TALL[0], TALL[1])).save(target / f'{name}-tegak.webp', quality=88, method=6)
