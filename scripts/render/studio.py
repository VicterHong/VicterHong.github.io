import sys
from math import cos, exp, pi, sin

import bpy
from mathutils import Vector


output, size, samples = sys.argv[-3:]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = int(samples)
scene.cycles.max_bounces = 4
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 3
scene.cycles.sample_clamp_indirect = 4
scene.cycles.use_denoising = False
scene.render.resolution_x = scene.render.resolution_y = int(size)
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = output
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.world = bpy.data.worlds.new('Porcelain')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.48, .48, .48, 1)


def aim(subject, point):
    subject.rotation_euler = (Vector(point) - subject.location).to_track_quat('-Z', 'Y').to_euler()


def softbox(location, width, height, energy):
    bpy.ops.object.light_add(type='AREA', location=location)
    lamp = bpy.context.object
    lamp.data.shape = 'RECTANGLE'
    lamp.data.size = width
    lamp.data.size_y = height
    lamp.data.energy = energy
    aim(lamp, (0, 0, .6))


def material(name, color, metallic, roughness):
    surface = bpy.data.materials.new(name)
    surface.use_nodes = True
    shader = surface.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = roughness
    return surface


titanium = material('Titanium', (.085, .087, .086), .94, .24)
silver = material('Cut edge', (.54, .54, .52), .94, .22)
brass = material('Brass', (.88, .44, .104), .88, .24)
porcelain = material('Porcelain', (.88, .88, .88), 0, .74)
bpy.ops.mesh.primitive_plane_add(size=200)
bpy.context.object.data.materials.append(porcelain)

bpy.ops.object.camera_add(location=(5.6, -16, 9.8))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 10
aim(scene.camera, (0, 0, 2.63))
softbox((-5, -4, 9), 4, 5, 1450)
softbox((4, 3, 5.5), 1, 7, 900)
softbox((-4, 4, 3.5), 5, 1, 420)


def blade(index):
    unit = index / 68
    center = (unit - .5) * 8.24
    radius = 1.85 * (.25 + .75 * sin(pi * unit) ** .42)
    offset = .46 * sin(2 * pi * unit)
    vertices = []
    segments = 56
    faces = []
    for step in range(segments + 1):
        along = 2 * step / segments - 1
        depth = radius * along + offset
        distance = center - .52 * depth
        crest = 1.38 * exp(-((distance - 3.06) / 1.18) ** 2)
        crest += .94 * exp(-((distance + 2.65) / 1.18) ** 2)
        ridge = .48 + .34 * cos(along * 2.25 + 1.0) + crest
        height = .08 + ridge * (.62 + .38 * (1 - along ** 4))
        for lateral, altitude in [(-.033, .012), (.033, .012), (.033, height), (-.033, height)]:
            vertices.append((center + lateral, depth, altitude))
        if step == 0:
            continue
        base = 4 * step
        for side in range(4):
            start = base + side
            end = base + (side + 1) % 4
            faces.append((start - 4, start, end, end - 4))
    faces.extend([(0, 1, 2, 3), tuple(range(len(vertices) - 1, len(vertices) - 5, -1))])
    mesh = bpy.data.meshes.new('Blade')
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    if hasattr(mesh, 'use_auto_smooth'):
        mesh.use_auto_smooth = True
    element = bpy.data.objects.new('Blade', mesh)
    scene.collection.objects.link(element)
    accent = index in (12, 13, 34, 53, 54)
    mesh.materials.append(brass if accent else titanium)
    mesh.materials.append(brass if accent else silver)
    for polygon in mesh.polygons:
        if polygon.index < segments * 4 and polygon.index % 4 == 2:
            polygon.use_smooth = True
    bevel = element.modifiers.new('Cut edge', 'BEVEL')
    bevel.width = .012
    bevel.segments = 3
    bevel.material = 1
    bevel.harden_normals = True


for index in range(69):
    blade(index)
bpy.ops.render.render(write_still=True)
