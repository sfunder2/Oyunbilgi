"""Studio renders of the actual generated character (Cycles CPU). Not Unity screenshots.

--preview out.webp            front/three-quarter/back turnaround in rest pose
--pose Running_A --frame 5    render that clip frame instead of the rest pose
--loadout weapon_ember,armor_ward,charm_soul   which gear meshes are visible
"""
import math
import bpy
from pathlib import Path
from mathutils import Vector


def _light(scene, name, pos, power, color, size, target=(0, 0, 1.1)):
    data = bpy.data.lights.new(name, "AREA")
    data.energy, data.color, data.shape, data.size = power, color, 'DISK', size
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = pos
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def stage(scene):
    if "Studio floor" in bpy.data.objects:
        return
    mesh = bpy.data.meshes.new("Studio floor")
    s = 40
    mesh.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)])
    floor = bpy.data.objects.new("Studio floor", mesh)
    scene.collection.objects.link(floor)
    mat = bpy.data.materials.new("studio floor")
    mat.use_nodes = True
    b = mat.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (.035, .041, .050, 1)
    b.inputs["Roughness"].default_value = .8
    mesh.materials.append(mat)
    _light(scene, "Warm key", (-2.6, -3.6, 4.2), 520, (1, .8, .6), 3.2)
    _light(scene, "Cool fill", (3.4, -2.2, 2.4), 260, (.6, .78, 1), 3.0)
    _light(scene, "Back rim", (.8, 3.6, 3.4), 760, (.58, .74, 1), 2.6)
    scene.world.color = (.10, .105, .115)
    cam_data = bpy.data.cameras.new("Studio camera")
    cam = bpy.data.objects.new("Studio camera", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (0, -6.4, 1.55)
    cam.rotation_euler = (Vector((0, 0, .93)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = 2.15
    scene.camera = cam
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 40
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 640
    scene.render.resolution_y = 860
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'


def show_loadout(gear, loadout):
    allowed = [x for x in loadout.split(",") if x]
    for o in gear:
        o.hide_render = not any(o.name.startswith(a) for a in allowed)


def set_clip(rig, clip, frame):
    tracks = rig.animation_data.nla_tracks
    for t in tracks:
        t.mute = t.name != clip
    bpy.context.scene.frame_set(int(frame))


def render(rig, body, gear, out, clip=None, frame=None, loadout="weapon_iron", yaws=(0, 35, 180)):
    scene = bpy.context.scene
    stage(scene)
    show_loadout(gear, loadout)
    if clip:
        set_clip(rig, clip, frame or 1)
    else:
        for t in rig.animation_data.nla_tracks if rig.animation_data else []:
            t.mute = True
        scene.frame_set(0)
        from mathutils import Matrix
        for pb in rig.pose.bones:
            pb.matrix_basis = Matrix.Identity(4)
        bpy.context.view_layer.update()
    from PIL import Image
    shots = []
    out = Path(out).resolve()
    for i, yaw in enumerate(yaws):
        rig.rotation_euler.z = math.radians(yaw)
        scene.render.filepath = str(out.with_name(out.stem + f"-{i}.png"))
        scene.render.image_settings.file_format = 'PNG'
        bpy.ops.render.render(write_still=True)
        shots.append(Image.open(scene.render.filepath).convert("RGB"))
    rig.rotation_euler.z = 0
    w, h = shots[0].size
    sheet = Image.new("RGB", (w * len(shots), h))
    for i, s in enumerate(shots):
        sheet.paste(s, (i * w, 0))
    sheet.save(out, quality=90)
    print("preview", out)


def motion_sheet(rig, body, gear, out, shots):
    """shots: [(clip, frame, loadout, yaw)] rendered from actual sampled animation frames."""
    from PIL import Image
    out = Path(out).resolve()
    images = []
    for i, (clip, frame, loadout, yaw) in enumerate(shots):
        part = out.with_name(out.stem + f"-m{i}.jpg")
        render(rig, body, gear, part, clip, frame, loadout, yaws=(yaw,))
        images.append(Image.open(part))
    w, h = images[0].size
    sheet = Image.new("RGB", (w * len(images), h))
    for i, im in enumerate(images):
        sheet.paste(im, (i * w, 0))
    sheet.save(out, quality=90)
