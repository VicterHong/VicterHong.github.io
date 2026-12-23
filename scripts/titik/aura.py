"""Ratakan titik mentah AURA X1, tambahkan logonya, lalu kemas."""
import sys
import numpy as np

from kemas import COUNT, pack, poisson

rng = np.random.default_rng(23)
METAL, LEATHER, TRIM, FABRIC, DARK, SPEAKER, PLATE = range(7)
rows = np.fromfile(sys.argv[1], '<f4').reshape(-1, 8)
kind = rows[:, 7].astype(int)
picked = []
share = {METAL: .27, LEATHER: .13, TRIM: .15, FABRIC: .21, DARK: .05, SPEAKER: .07, PLATE: .12}
total = sum(share.values())
for name, part in share.items():
    pool = np.flatnonzero(kind == name)
    want = round(COUNT * part / total)
    if len(pool) > 9 * want:
        pool = rng.choice(pool, 9 * want, replace=False)
    picked.append(pool[poisson(rows[pool, :3], want, rng)])
picked = np.concatenate(picked)[:COUNT]
if len(picked) < COUNT:
    picked = np.r_[picked, rng.choice(np.flatnonzero(kind == METAL), COUNT - len(picked))]
chosen = rows[picked]
pack(sys.argv[2], chosen[:, :3], chosen[:, 3:6], chosen[:, 6].astype(int), (chosen[:, 7] == TRIM).astype(float))
