"""Ombak titanium untuk galeri otomatis di beranda.

Kedua ujungnya sengaja keluar dari bingkai, sehingga gambar bisa dibentang
sampai tepi layar tanpa potongan. Latar transparan, lampu dari belakang.

    blender -b -P scripts/render/tide.py -- <keluaran.png> <lebar> <sampel>
"""
import sys
from math import cos, exp, sin

import bpy
from mathutils import Vector

output, width, samples = sys.argv[-3:]
width = int(width)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = int(samples)
scene.cycles.max_bounces = 4
scene.cycles.diffuse_bounces = 1
scene.cycles.glossy_bounces = 3
scene.cycles.sample_clamp_indirect = 3
scene.cycles.use_denoising = False
scene.render.film_transparent = True
scene.render.resolution_x = width
scene.render.resolution_y = round(width * .34)
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.filepath = output
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.world = bpy.data.worlds.new('Night')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.035, .033, .03, 1)


def aim(subject, point):
    subject.rotation_euler = (Vector(point) - subject.location).to_track_quat('-Z', 'Y').to_euler()


def softbox(location, target, width, height, energy, color=(1, 1, 1)):
    bpy.ops.object.light_add(type='AREA', location=location)
    lamp = bpy.context.object
    lamp.data.shape = 'RECTANGLE'
    lamp.data.size = width
    lamp.data.size_y = height
    lamp.data.energy = energy
    lamp.data.color = color
    aim(lamp, target)


def material(name, color, metallic, roughness):
    surface = bpy.data.materials.new(name)
    surface.use_nodes = True
    shader = surface.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = roughness
    return surface


titanium = material('Titanium', (.12, .12, .116), .95, .27)
silver = material('Cut edge', (.66, .65, .62), .95, .2)
brass = material('Brass', (.95, .36, .1), .85, .25)

bpy.ops.object.camera_add(location=(5.6, -16, 9.8))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 20
aim(scene.camera, (0, 0, 1.15))
softbox((-9, -5, 9), (-5, 0, 0), 9, 4, 2100)
softbox((4, 6, 7.5), (4, 0, 1), 14, 1.4, 2600, (1, .93, .84))
softbox((11, -4, 6), (6, 0, 1), 2, 7, 1300)
softbox((-6, 7, 5), (-5, 0, 0), 10, 1, 1500, (1, .8, .62))


def blade(index, count=200, pitch=.121):
    center = (index - count / 2) * pitch
    radius = 2.15
    offset = .5 * sin(center * .52)
    vertices, faces, segments = [], [], 56
    for step in range(segments + 1):
        along = 2 * step / segments - 1
        depth = radius * along + offset
        distance = center - .52 * depth
        crest = 1.95 * exp(-((distance - 4.7) / 1.75) ** 2)
        crest += .95 * exp(-((distance + 1.6) / 1.5) ** 2)
        crest += 1.35 * exp(-((distance + 8.2) / 2.1) ** 2)
        crest += .5 * exp(-((distance - 10.6) / 1.5) ** 2)
        ridge = .42 + .3 * cos(along * 2.25 + 1.0) + crest
        height = .07 + ridge * (.6 + .4 * (1 - along ** 4))
        for lateral, altitude in [(-.034, -.5), (.034, -.5), (.034, height), (-.034, height)]:
            vertices.append((center + lateral, depth, altitude))
        if step:
            base = 4 * step
            for side in range(4):
                start, end = base + side, base + (side + 1) % 4
                faces.append((start - 4, start, end, end - 4))
    faces.extend([(0, 1, 2, 3), tuple(range(len(vertices) - 1, len(vertices) - 5, -1))])
    mesh = bpy.data.meshes.new('Blade')
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    if hasattr(mesh, 'use_auto_smooth'):
        mesh.use_auto_smooth = True
    element = bpy.data.objects.new('Blade', mesh)
    scene.collection.objects.link(element)
    accent = index in (31, 32, 78, 118, 119, 120, 141, 163)
    mesh.materials.append(brass if accent else titanium)
    mesh.materials.append(brass if accent else silver)
    for polygon in mesh.polygons:
        if polygon.index < segments * 4 and polygon.index % 4 == 2:
            polygon.use_smooth = True
    bevel = element.modifiers.new('Cut edge', 'BEVEL')
    bevel.width = .013
    bevel.segments = 3
    bevel.material = 1
    bevel.harden_normals = True


for number in range(201):
    blade(number)
bpy.ops.render.render(write_still=True)
