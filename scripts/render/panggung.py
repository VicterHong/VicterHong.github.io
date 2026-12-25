"""Foto lebar tiap proyek dan komputer situs, seperti dipotret di studio berlatar kertas.

blender -b --python scripts/render/panggung.py -- FOLDER spareparts 2400x1500 40
Modelnya dari hardware.py dan workstation.py. Yang berbeda hanya kamera, latar dan lampunya.
AURA memakai model demonya: jalankan aura_model.mjs lebih dulu ke FOLDER yang sama.
Setelah kelimanya selesai, panggung_web.py mengemasnya ke assets/img/panggung.
"""
import os
import sys
from math import cos, pi, sin

import bpy
import numpy as np
from mathutils import Vector

folder, kind, size, samples = sys.argv[-4:]
width, height = map(int, size.split('x'))
sys.argv[-2] = str(width)
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# Warna latarnya mengikuti label disket proyek di assets/js/editions.js.
SHOTS = {
    'aura': dict(floor='#45413a', eye=(-7.6, -14.6, 3.2), aim=(0, 0, .1), shift=(-.15, .0)),
    'spareparts': dict(floor='#3550b4', lift=(0, .3, .62), eye=(-9.3, -12.2, 6.4), aim=(0, 0, .12), shift=(-.15, .0)),
    'mina': dict(floor='#2a1710', lift=(-.1, .26, .72), eye=(8.4, -12.6, 6.7), aim=(0, 0, .12), shift=(-.15, .0)),
    'whatsapp-bot': dict(floor='#22473f', lift=(0, .26, .5), eye=(8.2, -13.2, 5.0), aim=(0, 0, .42), shift=(-.15, .0)),
    'situs': dict(floor='#c8431a', eye=(8.6, -18.4, 6.6), aim=(.2, -.9, 1.95), shift=(-.15, .0)),
}
shot = SHOTS[kind]

if kind == 'situs':
    import workstation as model
    bpy.data.objects.remove(model.ground)
    model.caption('VIVASTIC', (0, -1.46, 2.84), .38, model.led, model.bold)
    model.caption('siap bekerja', (0, -1.46, 2.43), .2, model.led)
    tint = (1, .8, .62)
else:
    import hardware as model
    tint = model.pale
scene = bpy.context.scene


def linear(code):
    channels = [int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in channels)


if kind == 'aura':
    bpy.ops.import_scene.gltf(filepath=os.path.join(folder, 'aura.glb'))
if 'lift' in shot:
    for group, rise in zip(model.groups, shot['lift']):
        for obj in group:
            obj.location.z += rise

# Lampu lapisan hanya menerangi benda. Tanpa ini, lampu bawahnya meninggalkan garis di lantai.
subject = bpy.data.collections.new('benda')
parts = [obj for obj in scene.objects if obj.type in ('MESH', 'FONT', 'CURVE')]
for obj in parts:
    subject.objects.link(obj)
for obj in scene.objects:
    if obj.type == 'LIGHT':
        obj.light_linking.receiver_collection = subject

bpy.context.view_layer.update()
low = min((obj.matrix_world @ Vector(corner)).z for obj in parts for corner in obj.bound_box)

# Lantai menyambung ke dinding tanpa garis sudut, seperti kertas latar studio foto.
paper = bpy.data.materials.new('paper')
paper.use_nodes = True
shader = paper.node_tree.nodes['Principled BSDF']
shader.inputs['Base Color'].default_value = (*linear(shot['floor']), 1)
shader.inputs['Roughness'].default_value = .62
steps = 24
profile = [(-30, low)] + [(9 + 7 * sin(pi / 2 * i / steps), low + 7 * (1 - cos(pi / 2 * i / steps))) for i in range(steps + 1)] + [(16, 40)]
verts = [(x, y, z) for y, z in profile for x in (-60, 60)]
faces = [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(len(profile) - 1)]
mesh = bpy.data.meshes.new('sweep')
mesh.from_pydata(verts, [], faces)
mesh.polygons.foreach_set('use_smooth', [True] * len(faces))
sweep = bpy.data.objects.new('sweep', mesh)
sweep.data.materials.append(paper)
scene.collection.objects.link(sweep)

camera = scene.camera
camera.location = shot['eye']
camera.rotation_euler = (Vector(shot['aim']) - camera.location).to_track_quat('-Z', 'Y').to_euler()
camera.data.type = 'PERSP'
camera.data.lens = 74
camera.data.shift_x, camera.data.shift_y = shot['shift']
camera.data.dof.use_dof = True
camera.data.dof.focus_distance = (Vector(shot['aim']) - camera.location).length - 1.2
camera.data.dof.aperture_fstop = .9


def softbox(name, position, size, color, power, target=(0, 0, 0)):
    data = bpy.data.lights.new(name, 'AREA')
    data.shape = 'RECTANGLE'
    data.size, data.size_y = size
    data.color, data.energy = color, power
    lamp = bpy.data.objects.new(name, data)
    scene.collection.objects.link(lamp)
    lamp.location = position
    lamp.rotation_euler = (Vector(target) - lamp.location).to_track_quat('-Z', 'Y').to_euler()


softbox('kunci', (-7, -5, 9), (5, 3), (1, .97, .93), 900)
softbox('latar', (6, 9, 9), (7, 7), tint, 620, (2, 12, 0))

scene.render.film_transparent = False
scene.render.resolution_x, scene.render.resolution_y = width, height
scene.cycles.samples = int(samples)
scene.cycles.sample_clamp_indirect = 1.5
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = .02

# Hasil render dan pemandu peredam derau disimpan linear, lalu dibaca kembali sebagai angka.
view = scene.view_layers[0]
view.use_pass_normal = view.use_pass_diffuse_color = view.use_pass_glossy_color = True
scene.use_nodes = True
tree = scene.node_tree
passes = tree.nodes['Render Layers']
files = tree.nodes.new('CompositorNodeOutputFile')
files.base_path = os.path.join(folder, kind)
files.format.file_format = 'OPEN_EXR'
files.format.color_depth = '32'
files.file_slots.clear()
for name in ('Image', 'Normal', 'DiffCol', 'GlossCol'):
    files.file_slots.new(name)
    tree.links.new(passes.outputs[name], files.inputs[name])
bpy.ops.render.render()


def pixels(name):
    image = bpy.data.images.load(os.path.join(files.base_path, f'{name}{scene.frame_current:04d}.exr'))
    data = np.empty(width * height * 4, np.float32)
    image.pixels.foreach_get(data)
    return data.reshape(height, width, 4)[..., :3]


def shift(field, dy, dx):
    """Geser gambar dengan tepi yang diulang."""
    rows = np.clip(np.arange(height) + dy, 0, height - 1)
    columns = np.clip(np.arange(width) + dx, 0, width - 1)
    return field[rows][:, columns]


def denoise(color, normal, albedo, levels=5):
    """Saringan a-trous: hanya meratakan titik yang arah, bahan dan terangnya serupa."""
    weights = {0: 3 / 8, 1: 1 / 4, 2: 1 / 16}
    for level in range(levels):
        step = 2 ** level
        guide = color / (1 + color)
        tolerance = .16 * .62 ** level
        total = np.zeros_like(color)
        mass = np.zeros((height, width, 1), np.float32)
        for y in range(-2, 3):
            for x in range(-2, 3):
                near = [shift(field, y * step, x * step) for field in (color, normal, albedo, guide)]
                gap = (((normal - near[1]) ** 2).sum(2) / .02 + ((albedo - near[2]) ** 2).sum(2) / .004
                       + ((guide - near[3]) ** 2).sum(2) / tolerance ** 2)
                weight = (weights[abs(y)] * weights[abs(x)] * np.exp(-gap))[..., None]
                total += near[0] * weight
                mass += weight
        color = total / mass
    return color


clean = np.ones((height, width, 4), np.float32)
clean[..., :3] = denoise(pixels('Image'), pixels('Normal'), pixels('DiffCol') + pixels('GlossCol'))
photo = bpy.data.images.new(kind, width, height, float_buffer=True)
photo.pixels.foreach_set(clean.ravel())
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
photo.save_render(os.path.join(folder, f'{kind}.png'), scene=scene)
