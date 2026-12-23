"""Siapkan MINA: kucing oren berikut panjang bulu tiap sudutnya, kalung, bandul V, dan kumis.

Model: Orange Tabby Cat, mint.gg, CC0 1.0. Warna punggungnya disamakan dengan warna
wajah, sedangkan mata digambar di shader supaya bisa menoleh dan berkedip.

python3 scripts/titik/kucing.py mesh.npz assets/cahaya/kucing.dat assets/img/kucing-bulu.webp
"""
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

FUR, SKIN, LEATHER, GOLD, WHISKER = range(5)
EYES = np.array([(-.316, .371), (.131, .371)])
AXIS = np.array((0, .862, .507))
NOSE = np.array((-.092, .262))
data = np.load(sys.argv[1])
corner, uv, image = data['place'], data['uv'], data['image']


def step(value, low, high):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


# Warna: krem dan oren dipisah menurut kejenuhan. Hidung, mulut, dan telinga tetap.
high, low = image.max(2), image.min(2)
saturation = (high - low) / np.maximum(high, 1e-4)
red, green, blue = image[..., 0], image[..., 1], image[..., 2]
warm = (red > green * 1.02) & (green > blue * 1.06) & (high > .42)
orange = step(saturation, .17, .40)[..., None]
coat = np.array((.965, .925, .845)) * (1 - orange) + np.array((.890, .475, .160)) * orange
detail = high / np.maximum(gaussian_filter(high, 24), .05)
coat *= np.clip(detail, .82, 1.12)[..., None]
mask = gaussian_filter(warm.astype('f4'), 1.2)[..., None]
painted = np.clip(image * (1 - mask) + coat * mask, 0, 1)
flipped = (painted[::-1] * 255 + .5).astype('uint8')
Image.fromarray(flipped).resize((1024, 1024), Image.LANCZOS).save(sys.argv[3], quality=86, method=6)

flat = np.round(np.c_[corner.reshape(-1, 3), uv.reshape(-1, 2)], 5)
rows, index = np.unique(flat, axis=0, return_inverse=True)
index = index.reshape(-1, 3)
place, uv = rows[:, :3], rows[:, 3:]
_, joint = np.unique(np.round(place, 4), axis=0, return_inverse=True)
joint = joint.reshape(-1)


def smooth_normals(place, index, joint):
    face = np.cross(place[index[:, 1]] - place[index[:, 0]], place[index[:, 2]] - place[index[:, 0]])
    total = np.zeros((joint.max() + 1, 3))
    for k in range(3):
        np.add.at(total, joint[index[:, k]], face)
    normal = total[joint]
    return normal / np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-9)


normal = smooth_normals(place, index, joint)
size = image.shape[0]
at = np.clip((uv * size).astype(int), 0, size - 1)
colour = image[at[:, 1], at[:, 0]]
shade = 1 - orange[at[:, 1], at[:, 0], 0]
x, y, z = place.T
head = step(place @ AXIS, .24, .46)
nose_gap = np.linalg.norm((place[:, :2] - NOSE) * (1, 1.15), axis=1)

length = np.full(len(place), .052)
length = np.where(head > .5, .046 - .020 * step(z, .35, .75), length)
length += .034 * step(z, .35, .6) * (1 - head) * step(y, -.62, -.35) * (1 - step(np.abs(x + .09), .16, .36))
length += .022 * step(np.abs(x + .09), .40, .60) * head * (1 - step(y, .30, .5))
length *= 1 - .72 * step(y, .50, .68)
length *= 1 - .55 * (1 - step(y, -.86, -.70))
length = np.where((z > .6) & (y > .05), length * step(nose_gap, .05, .26), length)
for eye in EYES:
    gap = np.linalg.norm((place[:, :2] - eye) / (.0997, .094), axis=1)
    length = np.where(z > .6, length * step(gap, 1.0, 1.9), length)
bare = (colour[:, 0] > colour[:, 1] * 1.32) & (colour[:, 2] > colour[:, 1] * .92) & (z > .5) & (nose_gap < .22)
length[bare] = 0
# Ratakan panjang bulu antartetangga supaya tidak ada garis potong.
edges = np.vstack([index[:, [0, 1]], index[:, [1, 2]], index[:, [2, 0]]])
for _ in range(3):
    total, count = np.zeros(joint.max() + 1), np.zeros(joint.max() + 1)
    for a, b in ((0, 1), (1, 0)):
        np.add.at(total, joint[edges[:, a]], length[edges[:, b]])
        np.add.at(count, joint[edges[:, a]], 1)
    length = np.where(bare, 0, .4 * length + .6 * (total / np.maximum(count, 1))[joint])
# Bulu pendek tetap ada di moncong dan sekitar mata. Yang polos hanya hidung, mulut, dan bola mata.
eyeball = np.zeros(len(place), bool)
for eye in EYES:
    eyeball |= (np.linalg.norm((place[:, :2] - eye) / (.0997, .094), axis=1) < .96) & (z > .6)
length = np.where(bare | eyeball, 0, np.maximum(length, .013))

parts = [(place, normal, uv, length, np.full(len(place), FUR), shade, index)]


def tube(path, radius, kind, sides=8, closed=False):
    path = np.asarray(path, float)
    count = len(path)
    ahead = np.roll(path, -1, 0) - np.roll(path, 1, 0)
    if not closed:
        ahead[0], ahead[-1] = path[1] - path[0], path[-1] - path[-2]
    ahead /= np.linalg.norm(ahead, axis=1, keepdims=True)
    up = np.where(np.abs(ahead[:, 1:2]) > .9, (1., 0, 0), (0, 1., 0))
    side = np.cross(ahead, up)
    side /= np.linalg.norm(side, axis=1, keepdims=True)
    over = np.cross(side, ahead)
    angle = np.arange(sides) / sides * 2 * np.pi
    out = side[:, None] * np.cos(angle)[None, :, None] + over[:, None] * np.sin(angle)[None, :, None]
    radius = np.broadcast_to(np.asarray(radius, float), (count, 2)) if np.ndim(radius) == 1 else np.asarray(radius)
    shape = side[:, None] * (np.cos(angle) * radius[:, :1])[..., None] + over[:, None] * (np.sin(angle) * radius[:, 1:])[..., None]
    points = (path[:, None] + shape).reshape(-1, 3)
    faces = []
    for i in range(count if closed else count - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            c, d = ((i + 1) % count) * sides + k, ((i + 1) % count) * sides + (k + 1) % sides
            faces += [(a, c, b), (b, c, d)]
    n = len(points)
    parts.append((points, out.reshape(-1, 3), np.zeros((n, 2)), np.zeros(n), np.full(n, kind), np.zeros(n), np.array(faces)))


# Kalung: irisan leher, diambil jari-jari terluarnya di tiap arah.
LEVEL = .165
near = np.abs(place @ AXIS - LEVEL) < .035
ring = place[near]
centre = np.array((-.09, 0, 0)) + AXIS * LEVEL + np.cross((1, 0, 0), AXIS) * ((ring @ np.cross((1, 0, 0), AXIS)).mean())
right, front = np.array((1., 0, 0)), np.cross((1, 0, 0), AXIS)
flat = np.stack([(ring - centre) @ right, (ring - centre) @ front], 1)
turn = np.arctan2(flat[:, 1], flat[:, 0])
reach = np.linalg.norm(flat, axis=1)
angles = np.linspace(-np.pi, np.pi, 96, endpoint=False)
outer = []
for a in angles:
    gap = np.abs((turn - a + np.pi) % (2 * np.pi) - np.pi)
    outer.append(np.percentile(reach[gap < .16], 88))
outer = np.array(outer)
for _ in range(6):
    outer = .5 * outer + .25 * (np.roll(outer, 1) + np.roll(outer, -1))
belt = centre + (np.cos(angles) * (outer + .030))[:, None] * right + (np.sin(angles) * (outer + .030))[:, None] * front
tube(belt, (.020, .040), LEATHER, 10, True)
best = belt[np.argmax(belt @ front)]
hang = np.array((best[0], best[1] - .092, best[2] + .052))
loop = np.linspace(0, 2 * np.pi, 14, endpoint=False)
tube(np.array((best[0], best[1] - .032, best[2] + .040)) + np.stack([0 * loop, .022 * np.cos(loop), .022 * np.sin(loop)], 1), (.0055, .0055), GOLD, 6, True)
# Bandul: cakram dengan tepi membulat. Koordinat UV-nya dipakai shader untuk huruf V.
a = np.linspace(0, 2 * np.pi, 40, endpoint=False)
circle = np.stack([np.cos(a), np.sin(a), 0 * a], 1)
layers = [(.0, .012, (0, 0, 1)), (.050, .012, (0, 0, 1)), (.0585, .008, None), (.062, 0, None), (.0585, -.008, None), (.0, -.010, (0, 0, -1))]
points, normals, coords, faces = [], [], [], []
for r, depth, fixed in layers:
    points.append(hang + circle * r + (0, 0, depth))
    out = np.tile(fixed, (40, 1)).astype(float) if fixed else circle + (0, 0, depth * 70)
    normals.append(out / np.linalg.norm(out, axis=1, keepdims=True))
    coords.append(np.clip(circle[:, :2] * r / .062 * .5 + .5, 0, 1) if depth > 0 else np.zeros((40, 2)))
for i in range(len(layers) - 1):
    for k in range(40):
        p, q, r, t = i * 40 + k, i * 40 + (k + 1) % 40, (i + 1) * 40 + k, (i + 1) * 40 + (k + 1) % 40
        faces += [(p, r, q), (q, r, t)]
n = 40 * len(layers)
parts.append((np.vstack(points), np.vstack(normals), np.vstack(coords), np.zeros(n), np.full(n, GOLD), np.zeros(n), np.array(faces)))

wall = np.flatnonzero((z > .6) & (normal[:, 2] > .2))
tree = cKDTree(place[wall][:, :2])
for side in (-1, 1):
    for rise, slope, reach in ((.022, .115, .36), (.004, .050, .41), (-.014, -.015, .42), (-.032, -.085, .37)):
        root = np.array((NOSE[0] + side * .115, .218 + rise))
        depth = place[wall[tree.query(root, k=3)[1]], 2].max()
        t = np.linspace(0, 1, 12)
        path = np.stack([root[0] + side * reach * t, root[1] + slope * t - .075 * t * t, depth - .005 + .05 * t - .20 * t * t], 1)
        thick = .0034 * (1 - t) ** .7 + .0005
        tube(path, np.stack([thick, thick], 1), WHISKER, 5)

base = 0
faces = []
for part in parts:
    faces.append(part[-1] + base)
    base += len(part[0])
place, normal, uv, length, kind, shade = (np.concatenate([part[i] for part in parts]) for i in range(6))
faces = np.vstack(faces).astype('<u2')
assert base < 65536
low, span = place.min(0), place.max(0) - place.min(0)
n = normal / np.abs(normal).sum(1, keepdims=True)
fold = (1 - np.abs(n[:, [1, 0]])) * np.where(n[:, :2] >= 0, 1, -1)
turned = np.where(n[:, 2:] >= 0, n[:, :2], fold)
row = np.zeros(base, [('place', '<u2', 3), ('fur', 'u1'), ('kind', 'u1'), ('uv', '<u2', 2), ('normal', 'i1', 2), ('shade', 'u1'), ('spare', 'u1')])
row['place'] = np.round((place - low) / span * 65535)
row['fur'] = np.round(np.clip(length / .1, 0, 1) * 255)
row['kind'] = kind
row['uv'] = np.round(np.clip(np.where(kind[:, None] == FUR, np.c_[uv[:, 0], 1 - uv[:, 1]], uv), 0, 1) * 65535)
row['normal'] = np.round(np.clip(turned, -1, 1) * 127)
row['shade'] = np.round(np.clip(shade, 0, 1) * 255)
with open(sys.argv[2], 'wb') as out:
    out.write(np.array([base, faces.size, len(index) * 3, 0], '<u4').tobytes())
    out.write(np.r_[low, span].astype('<f4').tobytes())
    out.write(row.tobytes())
    out.write(faces.tobytes())
print(base, 'titik', len(faces), 'segitiga', 'kalung depan', best.round(3), 'kisaran', low.round(3), (low + span).round(3))
