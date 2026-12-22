"""Pohon akhir tahun dari piringan hitam, untuk email salam.

Sampul proyek bersandar di kakinya sebagai kado. Monogram menjadi puncaknya.

    blender -b -P scripts/render/year_end.py -- <folder sampul png> <keluaran.png> <lebar> <sampel>
"""
import random
import sys
from math import cos, pi, radians, sin

import bpy
from mathutils import Vector

covers, output, width, samples = sys.argv[-4:]
random.seed(12)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = int(samples)
scene.cycles.max_bounces = 5
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 3
scene.cycles.sample_clamp_indirect = 3
scene.cycles.use_denoising = False
scene.render.resolution_x = scene.render.resolution_y = int(width)
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = output
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('Room')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.62, .70, .92, 1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value = .42


def aim(subject, point):
    subject.rotation_euler = (Vector(point) - subject.location).to_track_quat('-Z', 'Y').to_euler()


rim = bpy.data.collections.new('Rim')


def softbox(location, target, size, size_y, energy, color=(1, 1, 1), only=None):
    bpy.ops.object.light_add(type='AREA', location=location)
    lamp = bpy.context.object
    lamp.data.shape = 'RECTANGLE'
    lamp.data.size, lamp.data.size_y = size, size_y
    lamp.data.energy = energy
    lamp.data.color = color
    lamp.light_linking.receiver_collection = only
    aim(lamp, target)


def surface(name, color, metallic=0, roughness=.5):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = roughness
    return material


def vinyl(name, color):
    """Alur piringan memantulkan cahaya sebagai kipas, jadi kilapnya anisotropik."""
    material = surface(name, color, 0, .24)
    tree = material.node_tree
    shader = tree.nodes['Principled BSDF']
    shader.inputs['Anisotropic'].default_value = .93
    shader.inputs['Specular IOR Level'].default_value = .85
    tangent = tree.nodes.new('ShaderNodeTangent')
    tangent.direction_type = 'RADIAL'
    tangent.axis = 'Z'
    tree.links.new(tangent.outputs[0], shader.inputs['Tangent'])
    coords = tree.nodes.new('ShaderNodeTexCoord')
    rings = tree.nodes.new('ShaderNodeTexWave')
    rings.wave_type = 'RINGS'
    rings.rings_direction = 'Z'
    rings.inputs['Scale'].default_value = 7
    bump = tree.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = .12
    bump.inputs['Distance'].default_value = .01
    tree.links.new(coords.outputs['Object'], rings.inputs[0])
    tree.links.new(rings.outputs[1], bump.inputs['Height'])
    tree.links.new(bump.outputs[0], shader.inputs['Normal'])
    return material


def printed(name):
    material = surface(name, (1, 1, 1), 0, .62)
    tree = material.node_tree
    image = tree.nodes.new('ShaderNodeTexImage')
    image.image = bpy.data.images.load(f'{covers}/{name}.png')
    tree.links.new(image.outputs[0], tree.nodes['Principled BSDF'].inputs['Base Color'])
    return material


def rounded(obj, amount, segments=3):
    bevel = obj.modifiers.new('Tepi', 'BEVEL')
    bevel.width = amount
    bevel.segments = segments
    bevel.limit_method = 'ANGLE'


PAPER = (.205, .325, .74)
jet = vinyl('Jet', (.009, .009, .010))
red = vinyl('Vermilion', (.78, .085, .02))
ivory = vinyl('Ivory', (.80, .68, .46))
brass = surface('Brass', (.86, .42, .12), 1, .24)
titanium = surface('Titanium', (.62, .60, .56), 1, .2)
card = surface('Card', (.72, .62, .45), 0, .8)
ribbon = surface('Ribbon', (.85, .72, .50), 0, .55)
paper = surface('Backdrop', PAPER, 0, .8)

# Latar menerus: lantai melengkung menjadi dinding, tanpa garis cakrawala.
profile = [(-9, 0), (3.2, 0)]
profile += [(3.2 + 2.4 * sin(a), 2.4 - 2.4 * cos(a)) for a in [i * pi / 48 for i in range(1, 25)]] + [(5.6, 14)]
vertices = [(x, y, z) for y, z in profile for x in (-14, 14)]
faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(profile) - 1)]
mesh = bpy.data.meshes.new('Backdrop')
mesh.from_pydata(vertices, [], faces)
mesh.materials.append(paper)
for polygon in mesh.polygons:
    polygon.use_smooth = True
scene.collection.objects.link(bpy.data.objects.new('Backdrop', mesh))

# Piringan mengecil ke atas. Tiap piringan sedikit miring, seperti ditumpuk tangan.
LAYERS = 13
accents = {1: red, 4: ivory, 6: red, 9: red, 11: ivory}
height = .16
for i in range(LAYERS):
    t = i / (LAYERS - 1)
    radius = 1.86 * (1 - t) ** .95 + .2
    bpy.ops.mesh.primitive_cylinder_add(vertices=160, radius=radius, depth=.05,
                                        location=(random.uniform(-.02, .02), random.uniform(-.02, .02), height))
    disc = bpy.context.object
    disc.rotation_euler = (radians(random.uniform(-2.6, 2.6)), radians(random.uniform(-2.6, 2.6)), random.uniform(0, 6))
    disc.data.materials.append(accents.get(i, jet))
    rounded(disc, .012)
    height += .335 - .075 * t
bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=.05, depth=height + .1, location=(0, 0, (height + .1) / 2))
bpy.context.object.data.materials.append(brass)

# Monogram VIVASTIC di puncak.
pieces = [[(62, 87), (91, 87), (101, 104), (71, 102)], [(76, 110), (104, 110), (113, 123), (100, 149)],
          [(124, 140), (137, 118), (147, 148), (127, 181), (120, 181), (105, 158), (118, 131)],
          [(144, 107), (152, 94), (195, 71), (153, 139)]]
for points in pieces:
    curve = bpy.data.curves.new('Monogram', 'CURVE')
    curve.dimensions = '2D'
    curve.fill_mode = 'BOTH'
    curve.extrude = .05
    curve.bevel_depth = .012
    spline = curve.splines.new('POLY')
    spline.points.add(len(points) - 1)
    for vertex, (east, north) in zip(spline.points, points):
        vertex.co = ((east - 124) * .0085, (181 - north) * .0085, 0, 1)
    spline.use_cyclic_u = True
    piece = bpy.data.objects.new('Monogram', curve)
    piece.location = (0, 0, height + .02)
    piece.rotation_euler = (pi / 2, 0, radians(-12))
    curve.materials.append(titanium)
    scene.collection.objects.link(piece)


def sleeve(name, x, y, size, turn, lean, wrapped=False):
    """Sampul berdiri di lantai, bersandar ke belakang."""
    pivot = bpy.data.objects.new(name, None)
    scene.collection.objects.link(pivot)
    pivot.location = (x, y, .01)
    pivot.rotation_euler = (radians(-lean), 0, radians(turn))
    half, thick = size / 2, .05

    def panel(location, dimensions, material):
        bpy.ops.mesh.primitive_cube_add(size=1, location=location)
        obj = bpy.context.object
        obj.scale = dimensions
        bpy.ops.object.transform_apply(location=False, scale=True)
        obj.data.materials.append(material)
        obj.parent = pivot
        return obj

    rounded(panel((0, 0, half), (size, thick, size), card), .01)
    face = bpy.data.meshes.new(name)
    front = -thick / 2 - .002
    face.from_pydata([(-half, front, 0), (half, front, 0), (half, front, size), (-half, front, size)], [], [(0, 1, 2, 3)])
    layer = face.uv_layers.new()
    for corner, uv in zip(layer.data, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        corner.uv = uv
    face.materials.append(printed(name))
    art = bpy.data.objects.new(name, face)
    art.parent = pivot
    scene.collection.objects.link(art)
    if wrapped:
        panel((size * .17, 0, half), (.085, thick + .02, size + .012), ribbon)
        panel((0, 0, size * .36), (size + .012, thick + .024, .085), ribbon)


sleeve('aura', -1.86, -1.98, 1.28, -24, 22)
sleeve('spareparts', 1.92, -1.94, 1.3, 25, 22)
sleeve('mina', -.68, -2.62, 1.28, -7, 26)
sleeve('whatsapp-bot', .82, -2.56, 1.18, 11, 26)

bpy.ops.object.camera_add(location=(0, -12.2, 7.4))
scene.camera = bpy.context.object
scene.camera.data.lens = 68
aim(scene.camera, (.02, 0, 1.94))
# Lampu tepi hanya mengenai pohon dan kado, supaya latarnya tetap rata.
for obj in scene.objects:
    if obj.name != 'Backdrop' and obj.type != 'CAMERA':
        rim.objects.link(obj)
softbox((-5.0, -5.2, 8.2), (0, 0, 1.2), 2.6, 3.6, 640, (1, .95, .88))
softbox((-2.6, 5.2, 6.2), (0, 0, 1.9), .7, 4.4, 620, only=rim)
softbox((4.6, 4.4, 5.4), (0, 0, 1.9), .8, 4.4, 520, (1, .92, .82), only=rim)
softbox((5.4, -4.6, 4.4), (0, 0, 1.4), 1.6, 5.0, 240, (1, .9, .8), only=rim)
bpy.ops.render.render(write_still=True)
