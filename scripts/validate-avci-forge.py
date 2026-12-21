"""Independent Blender import and skeletal animation sampling; no Unity performance claims."""
import bpy, math
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
for kind,count in (("hero",11),("hero-v2",11),("warrior",11),("mage",11),("revenant",8),("guardian",8)):
    bpy.ops.object.select_all(action="SELECT");bpy.ops.object.delete(use_global=False)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/"public/avci/models/forge"/(kind+".glb")))
    rigs=[o for o in bpy.context.scene.objects if o.type=="ARMATURE"]
    assert len(rigs)==1,(kind,len(rigs))
    rig=rigs[0];assert len(rig.data.bones)>=18 and "spine" in rig.data.bones
    tracks=list(rig.animation_data.nla_tracks);assert len(tracks)==count
    # The glTF importer may also assign the first (idle) action directly.
    # Clear that action before evaluating independent NLA tracks.
    rig.animation_data.action=None
    body=next(o for o in bpy.context.scene.objects if o.type=="MESH" and any(mod.type=="ARMATURE" and mod.object==rig for mod in o.modifiers))
    for track in tracks:
        for other in tracks:other.mute=other!=track
        strip=track.strips[0];duration=strip.frame_end-strip.frame_start
        samples=[]; mesh_samples=[]
        for fraction in (0,.16,.32,.58,.82,1):
            t=strip.frame_start+duration*fraction;frame=math.floor(t);bpy.context.scene.frame_set(frame,subframe=t-frame)
            bpy.context.view_layer.update()
            values=[v for b in rig.pose.bones for row in b.matrix_basis for v in row]
            assert all(math.isfinite(v) for v in values),(kind,track.name)
            samples.append(values)
            ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get()); mesh=ev.to_mesh()
            # Actual evaluated skin must deform, not merely show animated matrices.
            mesh_samples.append([v for index in range(0,len(mesh.vertices),max(1,len(mesh.vertices)//100)) for v in mesh.vertices[index].co])
            ev.to_mesh_clear()
        assert max(abs(x-y) for sample in samples[1:] for x,y in zip(samples[0],sample))>.005,(kind,track.name,"static")
        assert max(abs(x-y) for sample in mesh_samples[1:] for x,y in zip(mesh_samples[0],sample))>.003,(kind,track.name,"skin static")
    print("FORGE_VALIDATED",kind,len(rig.data.bones),"bones",len(tracks),"nonstatic sampled clips")
