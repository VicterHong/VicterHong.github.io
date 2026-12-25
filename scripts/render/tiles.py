"""Pita ubin bergerak di kepala email keamanan.

    python3 scripts/render/tiles.py [nama ...]

Hasilnya assets/img/email-ubin-<nama>.gif (720 x 180). GIF dipakai karena Gmail
dan Outlook tidak menjalankan animasi CSS. Frame pertama harus layak dilihat
sendiri: Outlook di Windows hanya menampilkan frame itu. Animasinya diputar sekali dan selesai di
bawah lima detik. Butuh numpy, Pillow dan ffmpeg.
"""
import subprocess
import sys
import tempfile
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image

COLS, ROWS, TILE, FINE = 8, 2, 90, 2
FPS = 14

# dasar, ubin, busur luar, busur tengah. `dasar` sama dengan MUKA di email-src/templates.mjml.mjs.
PALETTE = {
    'kode': ('#1d3f9f', '#16307c', '#e4eaed', '#f4521f'),
    'masuk': ('#a8371a', '#84240a', '#e4eaed', '#1b1a17'),
    'hapus': ('#1f4a3c', '#163629', '#f3c9bd', '#e5694a'),
    'pulih': ('#e0a02c', '#c4821a', '#1d3f9f', '#f9fafb'),
}
STRANGER = ('#a8371a', '#1d3f9f', '#a9c4f7', '#f9fafb')
GONE = [(6, 0), (3, 1), (7, 1), (4, 0), (1, 0), (5, 1), (2, 1)]


def rgb(code):
    return np.array([int(code[i:i + 2], 16) for i in (1, 3, 5)], np.float32)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def ease(t):
    t = min(1, max(0, t))
    return 4 * t ** 3 if t < .5 else 1 - (2 - 2 * t) ** 3 / 2


@lru_cache(maxsize=6000)
def tile(palette, angle, scale, lift):
    """Satu ubin berglasir sebagai (warna, kedoknya, bayangannya)."""
    _, body, outer, middle = map(rgb, palette)
    reach = int(TILE * FINE * .9)
    axis = (np.arange(-reach, reach, dtype=np.float32) + .5) / (TILE * FINE / 2)
    x, y = np.meshgrid(axis, axis)
    c, s = np.cos(np.deg2rad(angle)), np.sin(np.deg2rad(angle))
    # Ubin mengecil secukupnya saat berputar supaya sudutnya tidak menabrak tetangganya.
    size = scale / (abs(c) + abs(s)) * (1 + .16 * lift)

    def edge(px, py):
        u, v = (px * c + py * s) / size, (-px * s + py * c) / size
        qx, qy = np.abs(u) - .915, np.abs(v) - .915
        return u, v, np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - .07

    shade = np.zeros_like(x)
    if lift > .01:
        shade = (1 - step(-.05 - .3 * lift, .05 + .34 * lift, edge(x - .13 * lift, y - .24 * lift)[2])) * .42 * min(1, lift * 2)
    u, v, away = edge(x, y)
    soft = 2 / (TILE * FINE / 2) / size
    color = np.broadcast_to(body, u.shape + (3,)).copy()
    for corner in (-1, 1):
        ring = np.abs(np.hypot(u - corner, v - corner) - 1)
        for width, ink in ((.66, body), (.58, outer), (.34, middle), (.12, outer)):
            cover = (1 - step(width - soft, width + soft, ring))[..., None]
            color = color * (1 - cover) + ink * cover
    # Tepi miring menangkap cahaya dari kiri atas, lalu satu kilap glasir melintang.
    wide = np.abs(u) > np.abs(v)
    nx, ny = np.where(wide, np.sign(u), 0), np.where(wide, 0, np.sign(v))
    slope = -((nx * c - ny * s) * .55 + (nx * s + ny * c) * .83) * step(-.075, -.01, away)
    color = color * (1 + np.where(slope > 0, .1, .42) * slope)[..., None] + 76 * np.clip(slope, 0, 1)[..., None]
    gleam = np.exp(-((x * .62 + y * .78 + .52 - 1.1 * lift) / .3) ** 2) * .1 * (.4 + .6 * lift)
    color += (255 - color) * gleam[..., None]
    return np.clip(color, 0, 255), (1 - step(-soft, soft, away))[..., None], shade[..., None]


def draw(palette, tiles):
    """tiles: {(kolom, baris): (sudut, skala, angkat, palet)}"""
    unit = TILE * FINE
    height, width = ROWS * unit, COLS * unit
    sheet = np.broadcast_to(rgb(palette[0]), (height, width, 3)).copy()
    for (column, row), (angle, scale, lift, own) in sorted(tiles.items(), key=lambda t: t[1][2]):
        if scale < .12:
            continue
        color, mask, shade = tile(own or palette, round(angle % 180, 1), round(scale, 3), round(lift, 3))
        reach = color.shape[0] // 2
        left, top = int((column + .5) * unit) - reach, int((row + .5) * unit) - reach
        a, b, c, d = max(0, left), min(width, left + 2 * reach), max(0, top), min(height, top + 2 * reach)
        cut = np.s_[c - top:d - top, a - left:b - left]
        part = sheet[c:d, a:b]
        part *= 1 - shade[cut]
        part[:] = part * (1 - mask[cut]) + color[cut] * mask[cut]
    return Image.fromarray(sheet.round().astype(np.uint8)).resize((COLS * TILE, ROWS * TILE), Image.Resampling.BOX)


def spin(t, start, turns, length=.62):
    """Putaran per seperempat. Mengembalikan (sudut tambahan, tinggi angkat)."""
    p = (t - start) / length
    if p <= 0 or p >= 1:
        return 90 * turns * (p >= 1), 0
    return 90 * turns * ease(p), np.sin(np.pi * p) ** .8


def film(name):
    """Kembalikan (lama dalam detik, fungsi waktu ke susunan ubin)."""
    cells = [(k, b) for b in range(ROWS) for k in range(COLS)]
    order = {(k, b): 90 * ((k + b) % 2) for k, b in cells}  # busur menyatu menjadi lingkaran
    messy = dict(zip(cells, np.random.default_rng(11).integers(0, 2, len(cells)) * 90))

    if name == 'kode':  # seperti angka gembok: tiap kolom berputar sampai polanya pas
        def at(t):
            out = {}
            for k, b in cells:
                need = 2 - int(messy[k, b] != order[k, b])
                add, lift = spin(t, .4 + k * .27 + b * .12, need, .45 + .2 * need)
                out[k, b] = (messy[k, b] + add, 1, lift, None)
            return out
        return 3.8, at

    if name == 'masuk':  # satu ubin asing bergerak, ubin di sekitarnya ikut terusik
        home = (5, 0)

        def at(t):
            out = {}
            for k, b in cells:
                far = abs(k - home[0]) + abs(b - home[1])
                if far == 0:
                    a1, l1 = spin(t, .4, 3, 1.1)
                    a2, l2 = spin(t, 2.7, 2, .9)
                    out[k, b] = (order[k, b] + a1 + a2, 1, max(l1, l2) * 1.25, STRANGER)
                else:
                    add, lift = spin(t, 1.0 + far * .2, 2, .7) if far < 4 else (0, 0)
                    out[k, b] = (order[k, b] + add, 1, lift * .8, None)
            return out
        return 4.2, at

    leaving = name == 'hapus'

    def at(t):  # hapus: ubin terlepas satu per satu. pulih: ubin yang sama kembali.
        out = {}
        for cell in cells:
            scale, add, lift = 1, 0, 0
            if cell in GONE:
                place = GONE.index(cell)
                p = min(1, max(0, (t - .5 - place * .34) / .62))
                scale = 1 - ease(p) if leaving else ease(p)
                add, lift = 180 * ease(p), np.sin(np.pi * p) ** .8 * .9
            elif not leaving:
                add, lift = spin(t, 3.0 + cell[0] * .09, 2, .7)
            out[cell] = (order[cell] + add, scale, lift, None)
        return out
    return 4.0 if leaving else 4.5, at


for name in sys.argv[1:] or PALETTE:
    seconds, at = film(name)
    with tempfile.TemporaryDirectory() as folder:
        for i in range(round(seconds * FPS)):
            draw(PALETTE[name], at(i / FPS)).save(f'{folder}/{i:03}.png')
        target = f'assets/img/email-ubin-{name}.gif'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(FPS), '-i', f'{folder}/%03d.png', '-filter_complex',
                        'split[a][b];[a]palettegen=max_colors=32:reserve_transparent=1:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
                        '-loop', '-1', target], check=True)
    tile.cache_clear()
    print(name, Path(target).stat().st_size // 1024, 'KB')
