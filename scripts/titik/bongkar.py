"""Baca GLB lewat Blender, ringkas segitiganya, lalu simpan sudut, UV, dan tekstur sebagai NPZ.

blender -b -P scripts/titik/bongkar.py -- model.glb hasil.npz 0.55
"""
import sys

import bpy
import numpy as np

source, output, ratio = sys.argv[-3:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
obj = next(item for item in bpy.context.scene.objects if item.type == 'MESH')
obj.modifiers.new('Ringkas', 'DECIMATE').ratio = float(ratio)
mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
mesh.transform(obj.matrix_world)
mesh.calc_loop_triangles()


def read(items, key, width, kind='f4'):
    data = np.empty(len(items) * width, kind)
    items.foreach_get(key, data)
    return data.reshape(-1, width)


loops = read(mesh.loop_triangles, 'loops', 3, 'i4')
corners = read(mesh.loop_triangles, 'vertices', 3, 'i4')
image = next(node.image for node in obj.active_material.node_tree.nodes
             if node.type == 'TEX_IMAGE' and node.image.colorspace_settings.name == 'sRGB')
pixels = np.empty(len(image.pixels), 'f4')
image.pixels.foreach_get(pixels)
# Blender memakai Z ke atas. Situs memakai Y ke atas dan Z ke arah pengunjung.
place = read(mesh.vertices, 'co', 3)[corners]
np.savez(output, place=np.stack([place[..., 0], place[..., 2], -place[..., 1]], -1),
         uv=read(mesh.uv_layers.active.data, 'uv', 2)[loops],
         image=pixels.reshape(image.size[1], image.size[0], 4)[..., :3])
print('segitiga', len(corners), 'tekstur', tuple(image.size))
