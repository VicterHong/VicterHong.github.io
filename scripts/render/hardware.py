import os
import random
import sys

import bpy
from mathutils import Vector
from math import sin, cos, pi
folder, kind, pixels, samples = sys.argv[-4:]
os.makedirs(folder, exist_ok=True)
random.seed(86)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = int(samples)
scene.cycles.max_bounces = 5
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 3
scene.cycles.use_denoising = False
scene.cycles.sample_clamp_indirect = 4
scene.render.resolution_x = scene.render.resolution_y = int(pixels)
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.world = bpy.data.worlds.new('Studio')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.13,.135,.17,1)
bpy.ops.object.camera_add(location=((5 if kind!='spareparts' else -5.8),-8.5,(6.3 if kind!='whatsapp-bot' else 4.7)))
camera = bpy.context.object
scene.camera = camera
camera.rotation_euler = (Vector((0,0,0))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 6.15 if kind!='whatsapp-bot' else 6.35
def light(label,loc,size,color,power,height=None,target=(0,0,0)):
    lamp=bpy.data.lights.new(label,'AREA')
    lamp.shape='RECTANGLE' if height else 'DISK'
    lamp.size=size
    if height: lamp.size_y=height
    lamp.color=color
    lamp.energy=power
    obj=bpy.data.objects.new(label,lamp)
    scene.collection.objects.link(obj)
    obj.location=loc
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
def mat(name,base,metal=0,rough=.2,glow=0,transmission=0,texture=False):
    material=bpy.data.materials.new(name)
    material.use_nodes=True
    tree=material.node_tree
    bsdf=tree.nodes.get('Principled BSDF')
    for label,value in [('Base Color',(*base,1)),('Metallic',metal),('Roughness',rough),('Transmission Weight',transmission),('IOR',1.49),('Emission Color',(*base,1)),('Emission Strength',glow)]:
        bsdf.inputs[label].default_value=value
    if texture:
        coords=tree.nodes.new('ShaderNodeTexCoord')
        noise=tree.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=218
        noise.inputs['Detail'].default_value=3
        tree.links.new(coords.outputs['Object'],noise.inputs[0])
        bump=tree.nodes.new('ShaderNodeBump')
        bump.inputs['Distance'].default_value=.0023
        bump.inputs['Strength'].default_value=.53
        tree.links.new(noise.outputs[0],bump.inputs['Height'])
        tree.links.new(bump.outputs[0],bsdf.inputs['Normal'])
    return material
gold = (1,.54,.082)
blue = (.085,.47,1)
mint = (.13,1,.57)
tint = {'mina':gold,'spareparts':blue,'whatsapp-bot':mint,'aura':(1,.7,.36)}[kind]
pale = tuple(.24+.76*channel for channel in tint)
ink=mat('carbon',(.013,.014,.018),.67,.29,texture=True)
rubber=mat('rubber',(.004,.005,.007),.055,.53)
black=mat('jet',(.015,.017,.022),.84,.17)
gun=mat('titanium',(.12,.13,.145),.86,.23,texture=True)
steel=mat('silver',(.56,.6,.65),.94,.16)
foil=mat('foil',tint,.9,.21,texture=True)
alloy=mat('metal',tuple(.41*channel for channel in tint),.83,.23)
bright=mat('ceramic',pale,.45,.23,.24)
lamp=mat('led',tint,.15,.25,4.6)
thin=mat('trace',tint,.4,.24,.78)
glass=mat('crystal',pale,.16,.12,.0,.875)
font=bpy.data.fonts.load('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf')
heavy=bpy.data.fonts.load('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')
groups=[[],[],[]]
def finish(obj,material,bevel=0):
    obj.data.materials.append(material)
    groups[layer].append(obj)
    if bevel:
        if hasattr(obj.data, 'use_auto_smooth'):
            obj.data.use_auto_smooth=True
        modifier=obj.modifiers.new('edges','BEVEL')
        modifier.width=bevel
        modifier.segments=5
        modifier.harden_normals=True
        obj.modifiers.new('weighted','WEIGHTED_NORMAL')
    return obj
def box(loc,dimensions,material,bevel=.015,angle=0):
    mesh=bpy.data.meshes.new('chassis')
    mesh.from_pydata([(east*dimensions[0]*.5,north*dimensions[1]*.5,high*dimensions[2]*.5) for high in (-1,1) for north in (-1,1) for east in (-1,1)],[],[(0,2,3,1),(4,5,7,6),(0,1,5,4),(1,3,7,5),(3,2,6,7),(2,0,4,6)])
    obj=bpy.data.objects.new('chassis',mesh)
    scene.collection.objects.link(obj)
    obj.location=loc
    obj.rotation_euler.z=angle
    return finish(obj,material,bevel)
def disk(loc,radius,depth,material,bevel=.005,rotation=0,sides=48):
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides,radius=radius,depth=depth,location=loc,rotation=(rotation,0,0))
    return finish(bpy.context.object,material,bevel)
def label(body,loc,size,material,front=False,strong=False):
    curve=bpy.data.curves.new('engraving','FONT')
    curve.body=body
    curve.size=size
    curve.font=heavy if strong else font
    curve.extrude=.001
    curve.align_x='CENTER'
    curve.align_y='CENTER'
    obj=bpy.data.objects.new('serigraphy',curve)
    scene.collection.objects.link(obj)
    obj.location=loc
    if front:obj.rotation_euler.x=pi/2
    return finish(obj,material)
def logo(loc,scale):
    pieces=[[(62,87),(91,87),(101,104),(71,102)],[(76,110),(104,110),(113,123),(100,149)],[(124,140),(137,118),(147,148),(127,181),(120,181),(105,158),(118,131)],[(144,107),(152,94),(195,71),(153,139)]]
    for points in pieces:
        curve=bpy.data.curves.new('monogram','CURVE')
        curve.dimensions='2D'
        curve.fill_mode='BOTH'
        curve.extrude=.018
        curve.bevel_depth=.009
        curve.bevel_resolution=3
        spline=curve.splines.new('POLY')
        spline.points.add(len(points)-1)
        for vertex,(east,north) in zip(spline.points,points):
            vertex.co=((east-128)*scale/133,(126-north)*scale/133,0,1)
        spline.use_cyclic_u=True
        obj=bpy.data.objects.new('V',curve)
        scene.collection.objects.link(obj)
        obj.location=loc
        finish(obj,foil)
def bolts(size,high):
    for east in (-size,size):
        for north in (-size,size):
            disk((east,north,high),.066,.014,rubber)
            disk((east,north,high+.008),.05,.011,steel)
            disk((east,north,high+.017),.022,.008,black,.001,0,6)
def barcode(east,north,high,material):
    offset=east
    for index in range(24):
        width=random.choice([.009,.012,.021,.035])
        box((offset,north,high),(width,.17,.003),material,0)
        offset+=width+.012
def baseplate(high):
    box((0,0,high-.125),(3.48,3.48,.24),rubber,.104)
    box((0,0,high-.055),(3.55,3.55,.125),foil,.06)
    box((0,0,high+.065),(3.62,3.62,.21),ink,.079)
    box((0,0,high+.16),(3.44,3.44,.04),gun,.022)
    box((0,0,high+.185),(3.15,3.15,.032),black,.015)
    bolts(1.583,high+.18)
    for side in [-1,1]:
        for index in range(34):
            box((side*1.807,-1.39+index*.084,high+.061),(.012,.033,.092),rubber,.004)
    for index in range(4):
        box((1.373-index*.137,-1.812,high+.072),(.076,.016,.029),lamp if index!=2 else gun,.007)
    label('V I V A S T I C',(-1,-1.812,high+.059),.133,bright,True)
light('softbox',(-4.5,-4.8,7),6.3,(.92,.96,1),710,3)
light('studio',(4.5,4,6),5.25,(1,.98,.96),1000,.66)
light('stripe',(-4.5,4.25,3.7),2.7,pale,535,1.6)
light('edge',(4.3,-1.6,1.9),.9,pale,178,5.15)
light('strip',(-2.6,-6.5,1.42),1.5,(.85,.91,1),128,4.2)
light('rim',(0,3,-2),3.5,tint,268,1.5)
light('edge',(-4.1,1.4,-1.4),3.7,tint,320,1.2)
if kind=='mina':
    layer=0
    baseplate(-.79)
    for index in range(15):
        for axis in [-1,1]:
            box((-1.26+index*.18,axis*1.12,-.58),(.08,.51,.05),foil,.006)
            box((axis*1.11,-1.26+index*.18,-.58),(.51,.08,.05),foil,.006)
    box((0,0,-.55),(1.92,1.92,.138),ink,.05)
    box((0,0,-.457),(1.73,1.73,.06),lamp,.03)
    layer=1
    box((0,0,-.19),(3.29,3.29,.17),gun,.073)
    box((0,0,-.09),(3.25,3.25,.052),lamp,.025)
    box((0,0,.085),(3.36,3.36,.31),ink,.083)
    for index in range(40):
        box((1.679,-1.447+index*.074,.087),(.07,.039,.292),gun,.013)
    box((-.52,-1.683,.08),(1.9,.025,.179),rubber,.014)
    for index in range(23):
        box((-1.38+index*.078,-1.7,.08),(.041,.036,.135),gun,.009)
    for index in range(2):
        disk((1.32-index*.43,-1.68,.085),.107,.039,foil,.013,pi/2)
        disk((1.32-index*.43,-1.702,.085),.078,.015,black,.006,pi/2)
        if index:disk((.89,-1.716,.085),.029,.011,lamp,.005,pi/2)
    box((0,0,.245),(3.17,3.17,.033),foil,.012)
    box((0,0,.267),(2.99,2.99,.029),black,.012)
    for index in range(20):
        box((-1.34+index*.14,0,.289),(.027,2.78,.018),thin,.006)
    layer=2
    box((0,0,.524),(3.24,3.24,.089),foil,.03)
    box((0,0,.683),(3.49,3.49,.31),ink,.135)
    box((0,0,.809),(3.33,3.33,.072),foil,.037)
    box((0,0,.833),(3.302,3.302,.045),black,.023)
    box((0,0,.855),(3.22,3.22,.014),ink,.007)
    bolts(1.422,.866)
    for side in (-1,1):
        for index in range(38):
            box((side*1.31,-1.06+index*.057,.866),(.135,.016,.009),gun,.003)
    logo((0,.09,.889),1.69)
    label('M I N A',(0,-.924,.873),.253,bright,False,True)
    label('REMOTE  CONTROL',(0,-1.154,.869),.103,foil)
    barcode(-.364,1.25,.863,gun)
    box((0,-1.745,.672),(1.67,.012,.032),lamp,.006)
    light('glow',(0,-1.38,.411),2.8,tint,13,.14,(0,-.47,.22))
elif kind=='spareparts':
    layer=0
    baseplate(-1.06)
    for level in range(3):
        layer=level
        high=-.78+level*.76
        if level:
            box((0,0,high-.058),(3.39,3.39,.117),black,.036)
            box((0,0,high-.09),(3.402,3.402,.021),lamp,.009)
            label('STOCK',(-1.11,-1.698,high-.019),.132,bright,True)
        for row in range(3):
            for col in range(3):
                east=(col-1)*1.072
                north=(row-1)*1.072
                special=(row,col) in [[(1,0),(0,1)],[(0,2),(2,0)],[(1,1),(0,0),(2,2)]][level]
                body=glass if special else ink
                box((east,north,high+.25),(1.01,1.01,.508),body,.052)
                box((east,north,high+.05),(.98,1.016,.032),thin if special else gun,.012)
                if special:
                    box((east,north,high+.236),(.856,.856,.4),alloy,.04)
                    box((east,north,high+.475),(.844,.844,.012),lamp,.006)
                else:
                    box((east,north,high+.503),(.885,.885,.012),gun,.006)
                    box((east,north,high+.51),(.86,.86,.009),black,.004)
                if level==2:
                    if col==1 and row==1:
                        logo((0,0,high+.532),.61)
                    else:
                        for slot in range(6):
                            box((east-.248+slot*.105,north,high+.518),(.036,.45,.014),gun if not special else steel,.007)
                if not row:
                    label(('MOTOR', 'FILTER', 'VALVE')[col],(east,north-.508,high+.286),.111,bright,True)
                    box((east,north-.51,high+.166),(.52,.011,.019),lamp if special else gun,.004)
                if not col:
                    for bar in range(11):
                        box((east-.507,north-.33+bar*.066,high+.257),(.019,.032,.22),steel if special else gun,.006)
elif kind=='whatsapp-bot':
    layer=0
    baseplate(-.98)
    for index in range(25):
        box((-1.35+index*.112,0,-.755),(.048,2.88,.036),alloy,.009)
    layer=1
    box((0,0,-.408),(3.61,3.61,.33),gun,.14)
    box((0,0,-.49),(3.607,3.607,.026),lamp,.011)
    box((0,0,-.275),(3.53,3.53,.16),black,.072)
    box((0,0,-.215),(3.34,3.34,.075),glass,.034)
    box((0,0,-.176),(3.22,3.22,.015),ink,.006)
    label('VOICE',(0,-1.807,-.38),.166,bright,True)
    bolts(1.445,-.172)
    for index in range(14):
        box((1.798,-.97+index*.152,-.37),(.016,.054,.088),lamp if index%4 else rubber,.005)
    for index in range(31):
        box((-1.34+index*.089,0,-.164),(.014,1.23,.011),thin,.003)
    barcode(-.32,-1.13,-.16,gun)
    layer=2
    for index in range(25):
        east=(index-12)*.124
        height=.26+1.27*(.51+.49*sin(index*.595-1))**2+.41*(.5+.5*cos(index*.93))
        for row in [1,0,-1]:
            north=row*.304+.26*sin(index*.38)
            size=height*(1 if not row else .64)
            box((east,north,.099+size*.5),(.096,.238,size),glass if row else foil,.045)
            box((east,north,.102+size*.5),(.044,.12,size),thin if row else lamp,.02)
            box((east,north,.097+size),(.09,.214,.025),lamp,.012)
    layer=1
    for index in range(25):
        disk(((index-12)*.124,-1.13,-.159),.036,.028,lamp if index%3 else steel)
    light('wave',(0,1,1),3.2,tint,64,.63,(0,0,0))
# Dipanggil langsung: tiga lapisan terpisah. Diimpor panggung.py: hanya modelnya.
if __name__ == '__main__':
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from saring import foto_bersih
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = .02
    for selected in range(3):
        for index,group in enumerate(groups):
            for obj in group:
                obj.visible_camera=index==selected
                # Rak suku cadang yang tidak difoto menutupi lampu rak di bawahnya.
                obj.hide_render=kind=='spareparts' and index!=selected
        foto_bersih(scene, folder, f'{kind}{selected}')
