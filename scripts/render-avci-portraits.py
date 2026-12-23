"""Render original class GLBs as menu portraits. Run with Blender 4.x:
blender -b -t 5 --python scripts/render-avci-portraits.py
These are studio renders of shipping geometry, not Unity screenshots.
"""
import bpy, math, tempfile
from pathlib import Path
from mathutils import Vector, Matrix
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
ART=ROOT/'public/avci/models/forge'
OUT=ART/'portraits'
OUT.mkdir(exist_ok=True)

def light(name, pos, target, color, energy, size):
    data=bpy.data.lights.new(name,'AREA')
    data.color=color; data.energy=energy; data.shape='DISK'; data.size=size
    ob=bpy.data.objects.new(name,data); bpy.context.scene.collection.objects.link(ob)
    ob.location=pos; ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()

def attachment(ob):
    while ob:
        if ob.name.startswith(('weapon_', 'armor_', 'charm_')): return ob.name
        ob=ob.parent
    return ''

for cls,model,accent in [('savasci','warrior',(1,.39,.14)),('suikastci','hero-v2',(.22,.9,.67)),('buyucu','mage',(.47,.42,1))]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(ART/(model+'.glb')))
    scene=bpy.context.scene
    for ob in list(scene.objects):
        if ob.animation_data: ob.animation_data_clear()
        if ob.type=='ARMATURE':
            for pb in ob.pose.bones: pb.matrix_basis=Matrix.Identity(4)
        n=attachment(ob)
        if n and not n.startswith('weapon_iron'): ob.hide_render=True
    scene.frame_set(0); bpy.context.view_layer.update()
    # Studio shadows and accent rim; no backdrop or UI baked into the portrait.
    world=bpy.data.worlds.new('Portrait world');scene.world=world;world.use_nodes=True
    world.node_tree.nodes['Background'].inputs[0].default_value=(.035,.045,.055,1)
    world.node_tree.nodes['Background'].inputs[1].default_value=.5
    light('Warm key',(-3,-4,4),(0,0,1.2),(1,.83,.67),650,3.4)
    light('Neutral fill',(3,-2,2.6),(0,0,1.1),(.62,.80,1),290,2.8)
    light('Class rim',(1.8,2.8,3.5),(0,0,1.1),accent,820,2.2)
    camera=bpy.data.cameras.new('Portrait camera');cam=bpy.data.objects.new('Portrait camera',camera)
    scene.collection.objects.link(cam);scene.camera=cam
    cam.location=(2.2,-5.8,1.8)
    cam.rotation_euler=(Vector((0,0,1.12))-cam.location).to_track_quat('-Z','Y').to_euler()
    camera.type='ORTHO';camera.ortho_scale=2.28
    scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=64
    scene.cycles.use_denoising=False;scene.render.film_transparent=False
    scene.render.resolution_x=384;scene.render.resolution_y=448;scene.render.resolution_percentage=100
    scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
    scene.render.image_settings.file_format='PNG'
    with tempfile.TemporaryDirectory() as d:
        scene.render.filepath=str(Path(d)/'portrait.png')
        bpy.ops.render.render(write_still=True)
        img=Image.open(scene.render.filepath).convert('RGB')
        img.save(OUT/(cls+'.webp'),quality=88,method=6)
    print('PORTRAIT',cls,(OUT/(cls+'.webp')).stat().st_size,flush=True)
