"""Create a six-tile equipment atlas from the actual Forge GLB attachment meshes."""
import bpy, math, sys
from mathutils import Vector, Matrix
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
legendary = "--legendary" in sys.argv
model = "ascendant/hero-v2.glb" if legendary else "hero.glb"
bpy.ops.import_scene.gltf(filepath=str(ROOT/"public/avci/models/forge"/model))
source=list(bpy.context.scene.objects)
for o in source:
    if o.animation_data:o.animation_data_clear()
    if o.type=="ARMATURE":
        for b in o.pose.bones:b.matrix_basis=Matrix.Identity(4)
bpy.context.view_layer.update()
# Capture all geometry in current world space so the thumbnail depicts the exact in-game item.
items=[("weapon_ember","hand.r"),("armor_ward","upperarm.l"),("charm_soul","spine"),
       ("weapon_void","hand.r"),("armor_guard","upperarm.l"),("charm_night","spine")]
if legendary: items=[("weapon_dawn","hand.r"),("armor_dawn","upperarm.l"),("charm_dawn","spine")]
for i,(prefix,bone) in enumerate(items):
    candidates=[o for o in source if o.type=="MESH" and
        (o.name.startswith(prefix) or o.data.name.startswith(prefix)) and
        (bone in o.name or bone in o.data.name)]
    if not candidates:
        raise ValueError(prefix+" not imported: "+str([(o.name,getattr(o.data,"name","")) for o in source]))
    clones=[];verts=[]
    for o in candidates:
        copy=o.copy();copy.data=o.data.copy();bpy.context.scene.collection.objects.link(copy);copy.parent=None;copy.matrix_world=Matrix.Identity(4)
        copy.data.transform(o.matrix_world)
        clones.append(copy);verts.extend(v.co.copy() for v in copy.data.vertices)
    center=Vector(tuple((min(v[k] for v in verts)+max(v[k] for v in verts))/2 for k in range(3)))
    extent=max(max(v[k] for v in verts)-min(v[k] for v in verts) for k in range(3))
    # The weapon points along Blender -Y at rest; rotate it diagonally into the image plane.
    rotation=Matrix.Rotation(math.radians(-37),4,'Y') @ Matrix.Rotation(math.radians(68 if prefix.startswith("weapon") else 20),4,'X')
    dst=Vector(((i%3-1)*1.6,0,(0 if legendary else .5-i//3)*1.6))
    transform=Matrix.Translation(dst)@rotation@Matrix.Scale(1.12/max(extent,.01),4)@Matrix.Translation(-center)
    for c in clones:c.data.transform(transform)
for o in source:bpy.data.objects.remove(o,do_unlink=True)
scene=bpy.context.scene
def lamp(name,pos,energy,color,size):
    data=bpy.data.lights.new(name,"AREA");data.energy=energy;data.color=color;data.size=size
    o=bpy.data.objects.new(name,data);scene.collection.objects.link(o);o.location=pos;o.rotation_euler=(-o.location).to_track_quat("-Z","Y").to_euler()
lamp("Key",(-3,-4,5),650,(1,.84,.68),4)
lamp("Fill",(4,-2,1),430,(.62,.78,1),3)
lamp("Rim",(0,3,3),580,(.75,.75,1),3.5)
bpy.ops.object.camera_add(location=(0,-8,0))
cam=bpy.context.object;cam.rotation_euler=(-cam.location).to_track_quat("-Z","Y").to_euler();cam.data.type="ORTHO";cam.data.ortho_scale=4.8;scene.camera=cam
scene.render.engine="CYCLES";scene.cycles.samples=24;scene.cycles.use_denoising=False
scene.render.resolution_x=768;scene.render.resolution_y=256 if legendary else 512;scene.render.resolution_percentage=100
scene.render.film_transparent=True;scene.world.color=(.22,.22,.22)
scene.view_settings.view_transform="AgX"
scene.render.image_settings.file_format="WEBP";scene.render.image_settings.color_mode="RGBA";scene.render.image_settings.quality=90
scene.render.filepath=str(ROOT/"public/avci/models/forge"/("ascendant/relic-atlas.webp" if legendary else "gear-atlas.webp"))
bpy.ops.render.render(write_still=True)
