"""Render actual glTF assets in Blender (not Unity screenshots). Blender 4.x:
blender -b -t 6 --python scripts/render-avci-forge.py -- docs/art/forge-lineup.webp
"""
import bpy, math, sys
from mathutils import Vector
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
motion="--motion" in sys.argv
lineup=[("hero",-1.55,1.0),("hero",0,1.0),("hero",1.55,1.0)] if motion else [("hero",-1.45,1.0),("revenant",0,1.0),("guardian",1.56,1.23)]
for i,(name,x,scale) in enumerate(lineup):
    before=set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/"public/avci/models/forge"/(name+".glb")))
    objects=set(bpy.data.objects)-before
    # Either actual imported clip samples or rest pose, never a mockup.
    from mathutils import Matrix
    allowed=("weapon_iron",) if not motion or i==0 else (("weapon_ember","armor_ward","charm_soul") if i==1 else ("weapon_void","armor_guard","charm_night"))
    for o in objects:
        if o.type=="ARMATURE":
            if motion:
                clip=["Running_A","Dualwield_Melee_Attack_Slice","Dodge_Forward"][i]
                tracks=list(o.animation_data.nla_tracks)
                o.animation_data.action=None
                track=next(t for t in tracks if t.name.startswith(clip))
                for t in tracks:t.mute=t!=track
            else:
                o.animation_data_clear()
                for b in o.pose.bones:b.matrix_basis=Matrix.Identity(4)
        elif o.animation_data:o.animation_data_clear()
        if name=="hero" and o.type=="MESH":
            names=(o.name,o.data.name)
            if any(n.startswith(("weapon_","armor_","charm_")) for n in names):
                o.hide_render=not any(n.startswith(allowed) for n in names)
    rig=bpy.data.objects.new(name+" display",None); scene.collection.objects.link(rig)
    for o in objects:
        if o.parent not in objects:o.parent=rig
    rig.location.x=x; rig.scale=(scale,)*3
    rig.rotation_euler.z=math.radians(-22 if i==0 else 18 if i==2 else 10)
if motion:
    scene.frame_set(5);bpy.context.view_layer.update()
# Simple studio floor with deliberately subdued material.
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.005))
floor=bpy.context.object;mat=bpy.data.materials.new("Charcoal studio floor");mat.diffuse_color=(.045,.05,.059,1);mat.use_nodes=True
bs=mat.node_tree.nodes.get("Principled BSDF");bs.inputs["Base Color"].default_value=(.035,.041,.050,1);bs.inputs["Roughness"].default_value=.83
floor.data.materials.append(mat)
def area(name,pos,power,color,size,target=(0,0,1.2)):
    data=bpy.data.lights.new(name,"AREA");data.energy=power;data.color=color;data.shape='DISK';data.size=size
    obj=bpy.data.objects.new(name,data);scene.collection.objects.link(obj);obj.location=pos
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
area("Warm key",(-3,-4,5),800,(1,.79,.58),4.0)
area("Cool fill",(4,-2,3),430,(.60,.79,1),3.4)
area("Back rim",(1,4,4),1000,(.57,.72,1),3.0)
scene.world.color=(.14,.14,.14)
bpy.ops.object.camera_add(location=(.8,-7.3,3.0));cam=bpy.context.object
cam.rotation_euler=(Vector((.05,0,1.15))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO';cam.data.ortho_scale=5.0;scene.camera=cam
scene.render.engine='CYCLES';scene.cycles.samples=48;scene.cycles.use_denoising=False
scene.render.resolution_x=1280;scene.render.resolution_y=800;scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'
scene.render.image_settings.file_format='WEBP';scene.render.image_settings.quality=90
scene.render.filepath=str(Path(sys.argv[sys.argv.index("--")+1]).resolve())
bpy.ops.render.render(write_still=True)
