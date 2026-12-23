"""Sebar titik merata lalu kemas menjadi enam byte per titik.

Berkas: enam float32 (sudut terkecil, rentang), N x uint32 posisi 11/11/10 bit,
N x uint16 arah oktahedral 5/5 bit, nomor bagian 3 bit, dan kadar 3 bit.
"""
import numpy as np
from scipy.spatial import cKDTree

COUNT = 32768


def poisson(points, count, rng):
    """Buang titik yang terlalu rapat supaya jaraknya merata seperti kain."""
    low, high = 0., .3
    order = rng.permutation(len(points))
    tree = cKDTree(points)
    best = order
    for _ in range(11):
        radius = (low + high) / 2
        alive = np.ones(len(points), bool)
        keep = []
        for index in order:
            if not alive[index]:
                continue
            keep.append(index)
            alive[tree.query_ball_point(points[index], radius)] = False
        if len(keep) >= count:
            low, best = radius, keep
        else:
            high = radius
    return np.array(best)[rng.permutation(len(best))[:count]]


def octahedral(normals):
    n = normals / np.abs(normals).sum(1, keepdims=True)
    fold = (1 - np.abs(n[:, [1, 0]])) * np.where(n[:, :2] >= 0, 1, -1)
    flat = np.where(n[:, 2:] >= 0, n[:, :2], fold)
    return np.round((flat * .5 + .5) * 31).astype('uint32')


def pack(path, points, normals, parts, shade):
    order = np.random.default_rng(5).permutation(len(points))
    points, normals, parts, shade = points[order], normals[order], parts[order], shade[order]
    low = points.min(0)
    span = points.max(0) - low
    grid = np.round((points - low) / span * (2047, 2047, 1023)).astype('uint32')
    place = grid[:, 0] | grid[:, 1] << 11 | grid[:, 2] << 22
    face = octahedral(normals)
    level = np.round(np.clip(shade, 0, 1) * 7).astype('uint32')
    info = face[:, 0] | face[:, 1] << 5 | parts.astype('uint32') << 10 | level << 13
    with open(path, 'wb') as out:
        out.write(np.r_[low, span].astype('<f4').tobytes())
        out.write(place.astype('<u4').tobytes())
        out.write(info.astype('<u2').tobytes())
    print(path, len(points), 'titik', low.round(3), (low + span).round(3))
