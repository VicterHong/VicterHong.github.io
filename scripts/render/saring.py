"""Render Cycles lalu saring bintiknya. Dipakai panggung.py dan hardware.py.

Blender di mesin ini tidak punya OpenImageDenoise, jadi saringannya ditulis sendiri:
a-trous yang dipandu arah permukaan dan warna bahan, sehingga tepi dan tulisan tetap tajam.
"""
import os

import bpy
import numpy as np


def geser(field, dy, dx):
    """Geser gambar dengan tepi yang diulang."""
    height, width = field.shape[:2]
    rows = np.clip(np.arange(height) + dy, 0, height - 1)
    columns = np.clip(np.arange(width) + dx, 0, width - 1)
    return field[rows][:, columns]


def saring(color, normal, albedo, levels=5):
    """Hanya meratakan titik yang arah, bahan dan terangnya serupa."""
    height, width = color.shape[:2]
    weights = {0: 3 / 8, 1: 1 / 4, 2: 1 / 16}
    for level in range(levels):
        step = 2 ** level
        guide = color / (1 + color)
        tolerance = .16 * .62 ** level
        total = np.zeros_like(color)
        mass = np.zeros((height, width, 1), np.float32)
        for y in range(-2, 3):
            for x in range(-2, 3):
                near = [geser(field, y * step, x * step) for field in (color, normal, albedo, guide)]
                gap = (((normal - near[1]) ** 2).sum(2) / .02 + ((albedo - near[2]) ** 2).sum(2) / .004
                       + ((guide - near[3]) ** 2).sum(2) / tolerance ** 2)
                weight = (weights[abs(y)] * weights[abs(x)] * np.exp(-gap))[..., None]
                total += near[0] * weight
                mass += weight
        color = total / mass
    return color


def foto_bersih(scene, folder, name):
    """Render `scene` ke FOLDER/NAME.png. Latar tembus pandang ikut tersimpan kalau film-nya transparan."""
    view = scene.view_layers[0]
    view.use_pass_normal = view.use_pass_diffuse_color = view.use_pass_glossy_color = True
    # Hasil render dan pemandunya disimpan linear, lalu dibaca kembali sebagai angka.
    scene.use_nodes = True
    tree = scene.node_tree
    tree.nodes.clear()
    layers = tree.nodes.new('CompositorNodeRLayers')
    files = tree.nodes.new('CompositorNodeOutputFile')
    files.base_path = os.path.join(folder, name)
    files.format.file_format = 'OPEN_EXR'
    files.format.color_mode = 'RGBA'
    files.format.color_depth = '32'
    files.file_slots.clear()
    for slot in ('Image', 'Normal', 'DiffCol', 'GlossCol'):
        files.file_slots.new(slot)
        tree.links.new(layers.outputs[slot], files.inputs[slot])
    bpy.ops.render.render()

    def baca(slot):
        image = bpy.data.images.load(os.path.join(files.base_path, f'{slot}{scene.frame_current:04d}.exr'))
        width, height = image.size
        data = np.empty(width * height * 4, np.float32)
        image.pixels.foreach_get(data)
        bpy.data.images.remove(image)
        return data.reshape(height, width, 4)

    mentah = baca('Image')
    height, width = mentah.shape[:2]
    bersih = mentah.copy()
    bersih[..., :3] = saring(mentah[..., :3], baca('Normal')[..., :3], baca('DiffCol')[..., :3] + baca('GlossCol')[..., :3])
    if not scene.render.film_transparent:
        bersih[..., 3] = 1
    photo = bpy.data.images.new(name, width, height, alpha=scene.render.film_transparent, float_buffer=True)
    photo.alpha_mode = 'PREMUL'
    photo.pixels.foreach_set(bersih.ravel())
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA' if scene.render.film_transparent else 'RGB'
    photo.save_render(os.path.join(folder, f'{name}.png'), scene=scene)
    bpy.data.images.remove(photo)
