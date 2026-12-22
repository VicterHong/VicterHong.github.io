"""Lengan piringan untuk halaman panduan, dilihat tegak lurus dari atas.

Porosnya tepat di tengah gambar mendatar, dekat tepi kanan, supaya CSS cukup
memutar gambar ini mengelilingi satu titik.

    blender -b --python-exit-code 1 -P scripts/render/tonearm.py -- <keluaran.png> <lebar> <sampel>
"""
from math import pi, radians, sin
import sys

import bpy
from mathutils import Vector

output, width, samples = sys.argv[-3:]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = int(samples)
scene.cycles.use_denoising = False
scene.render.film_transparent = True
scene.render.resolution_x = int(width)
scene.render.resolution_y = int(int(width) * .3)
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.filepath = output
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('Room')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.95, .9, .82, 1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value = .32


def surface(name, color, metallic=0, roughness=.4):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = roughness
    return material


titanium = surface('Titanium', (.66, .64, .60), 1, .23)
steel = surface('Steel', (.42, .41, .39), 1, .34)
graphite = surface('Graphite', (.022, .022, .024), .3, .38)
vermilion = surface('Vermilion', (.86, .085, .018), 0, .34)
brass = surface('Brass', (.86, .47, .15), 1, .26)


def finish(obj, material, bevel=.02):
    obj.data.materials.append(material)
    if bevel:
        edge = obj.modifiers.new('Tepi', 'BEVEL')
        edge.width = bevel
        edge.segments = 4
        edge.limit_method = 'ANGLE'
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    obj.data.use_auto_smooth = True
    return obj


def drum(x, y, z, radius, height, material, bevel=.02, axis='Z'):
    turn = (0, pi / 2, 0) if axis == 'X' else (0, 0, 0)
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=radius, depth=height, location=(x, y, z), rotation=turn)
    return finish(bpy.context.object, material, bevel)


def block(x, y, z, size, material, turn=0, bevel=.03):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z), rotation=(0, 0, radians(turn)))
    obj = bpy.context.object
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, material, bevel)


# Poros di (0, 0). Ujung jarum di sebelah kiri, bandul di kanan.
drum(0, 0, .18, .62, .36, steel, .05)
drum(0, 0, .42, .5, .16, titanium, .05)
drum(0, 0, .62, .3, .3, graphite, .04)
for i in range(3):
    turn = i * 2 * pi / 3 + .4
    drum(.5 * sin(turn + pi / 2), .5 * sin(turn), .4, .045, .1, brass, .01)

# Pipa bengkok tipis seperti huruf S.
curve = bpy.data.curves.new('Pipa', 'CURVE')
curve.dimensions = '3D'
curve.bevel_depth = .088
curve.bevel_resolution = 12
curve.resolution_u = 48
spline = curve.splines.new('BEZIER')
route = [(1.0, 0), (-.9, 0), (-3.3, .30), (-5.55, -.02), (-6.62, -.46)]
spline.bezier_points.add(len(route) - 1)
for point, (x, y) in zip(spline.bezier_points, route):
    point.co = (x, y, .72)
    point.handle_left_type = point.handle_right_type = 'AUTO'
curve.materials.append(titanium)
scene.collection.objects.link(bpy.data.objects.new('Pipa', curve))

# Bandul penyeimbang dengan cincin skala.
drum(1.22, 0, .72, .36, .62, graphite, .05, 'X')
drum(.86, 0, .72, .37, .08, brass, .01, 'X')
drum(1.6, 0, .72, .2, .2, titanium, .03, 'X')

# Rumah jarum, sudutnya mengikuti ujung pipa.
turn = 23
block(-7.05, -.65, .70, (.98, .42, .14), vermilion, turn, .05)
block(-7.16, -.70, .60, (.52, .34, .3), graphite, turn, .04)
block(-6.66, -.48, .72, (.16, .3, .2), titanium, turn, .03)
block(-7.0, -.98, .74, (.07, .42, .05), titanium, turn - 12, .02)


def softbox(location, target, size, size_y, energy, color=(1, 1, 1)):
    bpy.ops.object.light_add(type='AREA', location=location)
    lamp = bpy.context.object
    lamp.data.shape = 'RECTANGLE'
    lamp.data.size, lamp.data.size_y = size, size_y
    lamp.data.energy = energy
    lamp.data.color = color
    lamp.rotation_euler = (Vector(target) - lamp.location).to_track_quat('-Z', 'Y').to_euler()


softbox((-4, 5, 6), (-3, 0, .6), 9, .8, 620, (1, .97, .92))
softbox((-2, -4.2, 4.5), (-3, 0, .6), 7, .5, 260, (1, .86, .72))
softbox((3, 1, 7), (0, 0, .5), 1.6, 1.6, 180)

bpy.ops.object.camera_add(location=(-2.9, 0, 12))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 10
bpy.ops.render.render(write_still=True)
