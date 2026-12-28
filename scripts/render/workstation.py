"""Render Kael's workstation and export the projected corners of its display."""
from math import cos, pi, sin
from pathlib import Path
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

output, pixels, samples = sys.argv[-3:]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = int(samples)
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 5
scene.cycles.diffuse_bounces = 2
scene.cycles.sample_clamp_indirect = 3
scene.render.resolution_x = int(pixels)
scene.render.resolution_y = int(pixels) * 9 // 10
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.filepath = output
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.world = bpy.data.worlds.new('Light tent')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.21, .218, .24, 1)
bpy.ops.object.camera_add(location=(6.8, -14, 6.8))
cam = scene.camera = bpy.context.object
cam.rotation_euler = (Vector((.10, -.78, 2.175)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 7.34


def lamp(name, pos, size, height, power, colour, target=(0, 0, 2)):
    data = bpy.data.lights.new(name, 'AREA')
    data.shape = 'RECTANGLE'
    data.size, data.size_y = size, height
    data.energy, data.color = power, colour
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = pos
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def material(name, color, rough=.42, metal=0, emission=0, grain=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes['Principled BSDF']
    for key, value in [('Base Color', (*color, 1)), ('Metallic', metal), ('Roughness', rough),
                       ('Emission Color', (*color, 1)), ('Emission Strength', emission)]:
        bsdf.inputs[key].default_value = value
    if grain:
        link = mat.node_tree.links.new
        noise = nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 245
        noise.inputs['Detail'].default_value = 2
        link(nodes.new('ShaderNodeTexCoord').outputs['Object'], noise.inputs[0])
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Distance'].default_value = .002
        bump.inputs['Strength'].default_value = .35
        link(noise.outputs[0], bump.inputs['Height'])
        link(bump.outputs[0], bsdf.inputs['Normal'])
    return mat


abs_shell = material('ABS', (.545, .580, .602), grain=True)
ivory = material('Keys', (.715, .750, .772), grain=True)
putty = material('Putty', (.325, .352, .370), grain=True)
grey = material('Grey', (.178, .196, .208), grain=True)
graphite = material('Graphite', (.036, .040, .043), grain=True)
rubber = material('Rubber', (.014, .013, .012), .63)
ink = material('Slot', (.002, .002, .002), .72)
orange = material('Vermilion', (.95, .080, .004), .32, grain=True)
led = material('Status', (1, .147, .006), .15, emission=3.5)
glass = material('Phosphor', (.005, .007, .007), .21, .38)
steel = material('Polished', (.48, .47, .45), .21, .83)
mono = bpy.data.fonts.load('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf')
bold = bpy.data.fonts.load('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')


def attach(name, data, loc, mat):
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = loc
    data.materials.append(mat)
    return obj


def mesh(name, loc, vertices, faces, mat):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    return attach(name, data, loc, mat)


def box(loc, size, mat, bevel=.012, angle=0):
    corners = [(a*size[0]/2, b*size[1]/2, c*size[2]/2)
               for c in (-1, 1) for b in (-1, 1) for a in (-1, 1)]
    obj = mesh('Moulding', loc, corners,
               [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4),
                (1, 3, 7, 5), (3, 2, 6, 7), (2, 0, 4, 6)], mat)
    obj.rotation_euler.z = angle
    if bevel:
        mod = obj.modifiers.new('Radius', 'BEVEL')
        mod.width, mod.segments, mod.harden_normals = bevel, 5, True
        obj.modifiers.new('Normals', 'WEIGHTED_NORMAL')
    return obj


def caption(text, loc, size, mat, font=mono, front=True):
    data = bpy.data.curves.new('Silk screen', 'FONT')
    data.body, data.font, data.size = text, font, size
    data.align_x = data.align_y = 'CENTER'
    obj = attach(text, data, loc, mat)
    if front:
        obj.rotation_euler.x = pi/2
    return obj


def profile(name, centre, rings, mat, cap=False):
    """Loft rounded rectangles (width, height, radius, depth, vertical shift)."""
    vertices, faces = [], []
    count = 36
    for i, (width, height, radius, depth, offset) in enumerate(rings):
        for corner, (a, b) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
            for step in range(9):
                angle = (corner + step/8)*pi/2
                vertices.append((a*(width/2-radius)+radius*cos(angle), depth,
                                 offset+b*(height/2-radius)+radius*sin(angle)))
        if i:
            for k in range(count):
                start, end = i*count+k, i*count+(k+1) % count
                faces.append((start-count, end-count, end, start))
    if cap:
        faces.append(tuple(range(len(vertices)-count, len(vertices))))
    obj = mesh(name, centre, vertices, faces, mat)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def cable(points, mat, thickness=.025):
    data = bpy.data.curves.new('Flex', 'CURVE')
    data.dimensions = '3D'
    data.bevel_depth, data.bevel_resolution = thickness, 4
    data.resolution_u = 20
    spline = data.splines.new('BEZIER')
    spline.bezier_points.add(len(points)-1)
    for pt, xyz in zip(spline.bezier_points, points):
        pt.co = xyz
        pt.handle_left_type = pt.handle_right_type = 'AUTO'
    attach('Flex', data, (0, 0, 0), mat)


lamp('Window', (-4, -4.8, 8.4), 4.5, 5.7, 850, (1, .949, .86))
lamp('Rim', (1.3, 4, 7), 4, 2.6, 490, (1, .968, .93))
lamp('Bounce', (5, -4, 4), 3.3, 4.2, 57, (.92, .95, 1))

# Compact all-in-one, with recessed CRT, stepped plinth and drive slot.
box((0, .05, .095), (3.12, 2.61, .17), rubber, .07)
box((0, .05, .25), (3.32, 2.71, .32), putty, .067)
box((0, .05, .416), (3.38, 2.79, .094), graphite, .04)
box((0, .23, 2.36), (3.66, 2.56, 3.90), abs_shell, .19)
box((0, -1.01, 2.36), (3.628, .17, 3.84), grey, .082)
profile('Fascia', (0, 0, 2.36), [
    (3.61, 3.83, .19, -1.043, 0), (3.685, 3.91, .21, -1.086, 0),
    (3.69, 3.92, .215, -1.135, 0), (3.69, 3.92, .215, -1.473, 0),
    (3.667, 3.897, .21, -1.532, 0), (3.616, 3.846, .20, -1.574, 0),
    (3.528, 3.758, .18, -1.599, 0), (3.42, 3.65, .16, -1.602, 0),
    (3.207, 2.625, .27, -1.602, .34), (3.16, 2.58, .26, -1.594, .34),
    (3.114, 2.53, .25, -1.561, .34), (2.98, 2.38, .23, -1.363, .34),
    (2.94, 2.34, .21, -1.352, .34)], abs_shell)
profile('Gasket', (0, 0, 2.70), [
    (2.98, 2.38, .23, -1.362, 0), (2.89, 2.29, .24, -1.358, 0),
    (2.83, 2.23, .25, -1.31, 0), (2.81, 2.20, .25, -1.225, 0)], rubber)
profile('Convex screen', (0, 0, 2.7), [
    (2.86*scale, 2.25*scale, .28*scale, -1.427+.151*scale**2, 0)
    for scale in [1, .975, .93, .85, .75, .65, .55, .45, .35, .25, .15, .05]], glass, True)
box((.71, -1.608, 1.001), (1.66, .048, .16), putty, .023)
box((.71, -1.634, 1.001), (1.56, .012, .075), ink, .005)
box((1.34, -1.65, .777), (.311, .122, .101), orange, .019)
box((-.048, -1.605, .78), (.17, .018, .047), graphite, .006)
box((-.048, -1.617, .78), (.118, .015, .027), led, .006)
box((-1.397, -1.607, .97), (.32, .04, .32), grey, .016)
box((-1.397, -1.629, .97), (.294, .023, .294), orange, .011)
caption('V', (-1.397, -1.642, .973), .345, ivory, bold)
caption('VIVASTIC', (-.81, -1.606, 1.01), .177, graphite, bold)
caption('K A  —  0 1', (-.91, -1.606, .852), .098, graphite)
for i in range(23):
    y = -.77 + i*.089
    box((1.825, y, 3.72), (.026, .049, .661), grey, .011)
    box((1.838, y, 3.72), (.003, .039, .632), rubber, 0)
    box((1.56, y, 4.311), (.25, .049, .012), graphite, .005)
    box((1.831, y, .87), (.012, .049, .417), graphite, .005)
for i in range(36):
    box((-.98+i*.056, 1.081, 4.31), (.032, .39, .012), grey, .005)
box((1.831, -.27, 1.45), (.01, .72, .26), ivory, .005)
for i, bit in enumerate('1100101010011101001011010010101101101011'):
    if bit == '1':
        box((1.837, -.57+i*.015, 1.49), (.004, .015, .113), graphite, 0)
caption('KA01   0001', (1.838, -.27, 1.38), .10, graphite).rotation_euler.z = pi/2


# Keyboard, with a full space bar, coloured return and believable cable runs.
cx, cy = -.10, -2.76
box((cx, cy, .074), (3.93, 1.35, .115), grey, .053)
box((cx, cy, .156), (4.00, 1.39, .15), abs_shell, .064)
box((cx, cy, .224), (3.79, 1.207, .041), rubber, .02)
rows = [
    [('esc', 1), *zip('1234567890-=', [1]*12), ('←', 2)],
    [('tab', 1.5), *zip('QWERTYUIOP[]', [1]*12), ('\\', 1.5)],
    [('caps', 1.75), *zip("ASDFGHJKL;'", [1]*11), ('enter', 2.25)],
    [('shift', 2.25), *zip('ZXCVBNM,./', [1]*10), ('↑', 1), ('shift', 1.75)],
    [('ctrl', 1.5), ('alt', 1.25), ('◆', 1.25), ('', 6.5), ('alt', 1.5),
     ('←', 1), ('↓', 1), ('→', 1)],
]
for row, keys in enumerate(rows):
    x = cx - 1.86
    for key, units in keys:
        w = units*.248
        y = cy + (2-row)*.231
        z = .289 + (4-row)*.011
        accent = key in ('enter', 'esc')
        mat = orange if accent else putty if (len(key)>1 or key in '←↑↓→◆') and key else ivory
        box((x+w/2, y, z-.021), (w-.026, .205, .095), mat, .017)
        box((x+w/2, y, z+.014), (w-.043, .184, .081), mat, .023)
        caption(key, (x+w/2, y, z+.056), .074 if len(key)>1 else .084,
                ivory if accent else graphite, front=False)
        x += w
box((2.431, -2.14, .092), (.55, .892, .167), graphite, .083, -.1)
box((2.431, -2.14, .161), (.564, .903, .228), abs_shell, .111, -.1)
box((2.452, -1.93, .251), (.429, .325, .081), putty, .035, -.1)
cable([(2.47, -1.711, .125), (2.77, -.93, .034), (3.04, -.19, .031),
       (2.79, .345, .03), (2.11, .315, .028), (1.764, .18, .21)], grey, .028)
cable([(-1.68, -2.096, .129), (-2.26, -1.76, .041),
       (-2.49, -1.16, .033), (-1.996, -.44, .035), (-1.77, -.15, .183)], grey, .032)
ground = box((0, 0, -.061), (60, 60, .12), ivory, 0)
ground.is_shadow_catcher = True


def main():
    bpy.context.view_layer.update()
    for x, z in [(-1.4, 3.8), (1.4, 3.8), (-1.4, 1.6), (1.4, 1.6)]:
        point = world_to_camera_view(scene, cam, Vector((x, -1.33, z)))
        print('Screen (%)', round(point.x * 100, 4), round((1-point.y)*100, 4), point.z)
    # Export 1 unit of depth per 1/8 of the map's range, independent of lighting.
    scene.view_layers[0].use_pass_z = True
    scene.use_nodes = True
    graph = scene.node_tree
    depth = graph.nodes.new('CompositorNodeMapRange')
    depth.inputs[1].default_value = 11
    depth.inputs[2].default_value = 19
    depth.use_clamp = True
    graph.links.new(graph.nodes['Render Layers'].outputs['Depth'], depth.inputs[0])
    save = graph.nodes.new('CompositorNodeOutputFile')
    save.format.color_mode = 'BW'
    save.file_slots[0].save_as_render = False
    save.base_path = str(Path(output).parent)
    save.file_slots[0].path = 'depth'
    graph.links.new(depth.outputs[0], save.inputs[0])
    Path(output).parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main()
