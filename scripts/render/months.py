"""Dua belas gambar kalender untuk halaman catatan rilis.

Satu keluarga dengan journal.py: lipatan piringan, dua tinta, butiran cetak.
Sepertiga atas dibiarkan rata karena nama bulan ditulis sebagai teks di situs.
Warna latar harus sama dengan WARNA di assets/js/kalender.js.

    python3 scripts/render/months.py [nomor bulan ...]
"""
from math import cos, pi, sin
import sys

import numpy as np
from PIL import Image, ImageDraw

W, H, SS = 960, 680, 2
INK, CREAM = '#171815', '#f6ead2'
RED, COBALT, SKY = '#f4521f', '#1d3f9f', '#a9c4f7'
LIME, FOREST, BUTTER = '#c8e85c', '#17392b', '#f5b13d'


class Sheet:
    def __init__(self, ground):
        self.image = Image.new('RGB', (W * SS, H * SS), ground)
        self.pen = ImageDraw.Draw(self.image)

    def disc(self, x, y, a, b=None, turn=0, fill=INK, line=None, width=7):
        """Piringan dilihat miring. Digambar sebagai poligon supaya bisa diputar."""
        b = a if b is None else b
        c, s = cos(turn), sin(turn)
        points = []
        for i in range(240):
            t = i * pi / 120
            px, py = a * cos(t), b * sin(t)
            points.append(((x + px * c - py * s) * SS, (y + px * s + py * c) * SS))
        self.pen.polygon(points, fill=fill)
        if line:
            self.pen.line(points + points[:2], fill=line, width=width * SS, joint='curve')

    def label(self, x, y, a, b=None, turn=0, fill=RED, hole=CREAM):
        """Label tengah piringan beserta lubangnya."""
        b = a if b is None else b
        self.disc(x, y, a, b, turn, fill)
        self.disc(x, y, a * .13, b * .13, turn, hole)

    def save(self, month):
        art = self.image.resize((W, H), Image.Resampling.LANCZOS)
        rng = np.random.default_rng(month)
        pixels = np.asarray(art, dtype=float)
        y, x = np.indices((H, W), dtype=np.float32)
        grain = rng.normal(0, 3.2, (H, W)) + rng.normal(0, 2.6, (H // 4, W // 4)).repeat(4, 0).repeat(4, 1)
        grain += np.sin(x * 1.07 + y * .36) * np.cos(y * 1.25 - x * .35) * 3
        art = Image.fromarray(np.clip(pixels + grain[..., None], 0, 255).astype('uint8'))
        art.save(f'assets/img/bulan-{month:02}.webp', quality=70, method=6)


def sweep(steps):
    return [i / (steps - 1) for i in range(steps)]


def januari():
    s = Sheet(COBALT)
    for u in sweep(20):
        s.disc(480, 880 - 40 * u, 560 - 430 * u, fill=BUTTER, line=COBALT, width=8)
    s.disc(480, 840, 118, fill=CREAM)
    return s


def februari():
    s = Sheet(SKY)
    for u in sweep(26):
        s.disc(90 + 330 * u, 640 - 150 * sin(u * pi), 210 - 40 * u, 250 - 60 * u, .5 - .5 * u, RED, INK, 5)
    for u in sweep(26):
        s.disc(870 - 330 * u, 640 - 150 * sin(u * pi), 210 - 40 * u, 250 - 60 * u, -.5 + .5 * u, CREAM, INK, 5)
    s.label(540, 640, 58, fill=RED)
    return s


def maret():
    s = Sheet(LIME)
    for u in sweep(46):
        s.disc(-60 + 1080 * u, 520 + 95 * sin(u * 2.2 * pi), 66 + 96 * sin(u * pi), 176, .55 * cos(u * 2.2 * pi), FOREST, LIME, 5)
    s.disc(1010, 548, 84, 170, .3, FOREST)
    return s


def april():
    s = Sheet('#cfd9e4')
    for row in range(5):
        for i in range(11):
            x = -30 + i * 104 + (row % 2) * 52
            y = 300 + row * 92
            s.disc(x, y, 50, 50 - 5 * row, 0, COBALT if (i * 3 + row * 5) % 7 else RED, None)
            s.disc(x, y - 11, 50, 50 - 5 * row, 0, CREAM if (i * 3 + row * 5) % 7 else BUTTER, COBALT, 4)
            s.disc(x, y - 11, 9, 9 - row, 0, COBALT)
    return s


def mei():
    s = Sheet(CREAM)
    for i in range(22):
        turn = i * 2 * pi / 22
        s.disc(560 + 190 * cos(turn), 590 + 190 * sin(turn), 200, 74, turn, RED, CREAM, 6)
    s.label(560, 590, 92, fill=INK, hole=CREAM)
    return s


def juni():
    s = Sheet('#f7c9a6')
    for u in sweep(9):
        s.disc(690, 420, 236 - 25 * u, fill=RED if round(u * 8) % 2 == 0 else '#f7c9a6')
    for u in sweep(13):
        s.disc(480 + 40 * sin(u * 9), 470 + 250 * u, 900, 70 + 60 * u, .015 * cos(u * 7), COBALT, '#f7c9a6', 5)
    return s


def juli():
    s = Sheet(BUTTER)
    for u in sweep(30):
        s.disc(1010 - 60 * u, 760 - 40 * u, 900 - 800 * u, 560 - 480 * u, -.16, INK, BUTTER, 8)
    s.label(950, 720, 70, 60, -.16, fill=CREAM, hole=INK)
    return s


def agustus():
    s = Sheet('#e9e2d2')
    for u in sweep(40):
        x, y = -80 + 1130 * u, 470 + 60 * sin(u * 2.6 * pi)
        s.disc(x, y + 150, 74, 158, .22 * cos(u * 2.6 * pi), '#fffaf0', INK, 4)
    for u in sweep(40):
        x, y = -80 + 1130 * u, 470 + 60 * sin(u * 2.6 * pi)
        s.disc(x, y, 74, 158, .22 * cos(u * 2.6 * pi), '#e2391b', INK, 4)
    return s


def september():
    s = Sheet(FOREST)
    for u in sweep(64):
        t = .9 * pi + u * 3.2 * pi
        r = 400 * (1 - u) ** .8
        size = 132 - 84 * u
        s.disc(480 + r * cos(t) * 1.05, 560 + r * sin(t) * .62, size, size, 0, LIME, FOREST, 5)
    s.disc(480, 560, 22, fill=FOREST)
    return s


def oktober():
    s = Sheet(RED)
    for u in sweep(44):
        t = pi * (1 - u)
        s.disc(500 + 360 * cos(t), 690 - 330 * sin(t), 160 + 14 * sin(u * pi), 78, pi / 2 - t + pi / 2, INK, RED, 5)
    s.label(860, 700, 62, 36, 0, fill=CREAM, hole=INK)
    return s


def november():
    s = Sheet('#d9cdb8')
    height = 660
    for i in range(13):
        lean = 18 * sin(i * 1.7) + i * 7
        fill = [INK, INK, RED, INK, COBALT, INK, CREAM][i % 7]
        s.disc(420 + lean, height + 13, 300 - i * 5, 62, .02 * sin(i * 2.3), INK)
        s.disc(420 + lean, height, 300 - i * 5, 62, .02 * sin(i * 2.3), fill, '#d9cdb8', 4)
        height -= 26
    s.label(420 + lean, height + 26, 82, 20, .02, fill=BUTTER, hole=INK)
    return s


def desember():
    s = Sheet('#4663b4')
    height = 690
    for i in range(12):
        t = i / 11
        radius = 352 * (1 - t) ** .92 + 20
        fill = {1: RED, 4: CREAM, 6: RED, 9: RED, 10: CREAM}.get(i, INK)
        tilt = .035 * sin(i * 2.1)
        s.disc(520, height + 13, radius, radius * .235, tilt, '#101110')
        s.disc(520, height, radius, radius * .235, tilt, fill, '#4663b4', 4)
        height -= 40 - 13 * t
    s.disc(520, height + 8, 13, fill=BUTTER)
    return s


MONTHS = [januari, februari, maret, april, mei, juni, juli, agustus, september, oktober, november, desember]
for month in [int(n) for n in sys.argv[1:]] or range(1, 13):
    MONTHS[month - 1]().save(month)
