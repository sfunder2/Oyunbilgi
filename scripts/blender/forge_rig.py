"""Armature, skin weights, gear sockets, animation clips and glTF export.

Animation poses are the same authored key poses as scripts/generate-avci-forge.py
(intrinsic XYZ degrees in glTF joint space), converted to Blender bone space so
the clip names, timing and impact frames the Unity code relies on are unchanged.
"""
import math
import importlib.util
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector, Matrix, Quaternion
from forge_kit import P, link, join

ROOT = Path(__file__).resolve().parents[2]
CHILD = {"root": "hips", "hips": "spine", "spine": "chest", "chest": "head",
         "upperarm.r": "lowerarm.r", "lowerarm.r": "hand.r", "upperarm.l": "lowerarm.l", "lowerarm.l": "hand.l",
         "thigh.r": "shin.r", "shin.r": "foot.r", "thigh.l": "shin.l", "shin.l": "foot.l"}
PARENT = {"hips": "root", "spine": "hips", "chest": "spine", "head": "chest", "cape": "chest"}
for _s in ("r", "l"):
    PARENT.update({"upperarm." + _s: "chest", "lowerarm." + _s: "upperarm." + _s, "hand." + _s: "lowerarm." + _s,
                   "thigh." + _s: "hips", "shin." + _s: "thigh." + _s, "foot." + _s: "shin." + _s})
ORDER = ["root", "hips", "spine", "chest", "head", "cape"] + [f"{b}.{s}" for s in ("r", "l") for b in ("upperarm", "lowerarm", "hand", "thigh", "shin", "foot")]


def armature(J):
    data = bpy.data.armatures.new("Forge skeleton")
    rig = link(bpy.data.objects.new("Forge rig", data))
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    eb = data.edit_bones
    for name in ORDER:
        b = eb.new(name)
        b.head = P(*J[name])
        if name in CHILD:
            b.tail = P(*J[CHILD[name]])
        elif name == "head":
            b.tail = b.head + Vector((0, 0, .18))
        elif name == "cape":
            b.tail = P(0, 1.10, -.27)
        elif name.startswith("hand"):
            b.tail = b.head + (b.head - P(*J["lowerarm" + name[4:]])).normalized() * .09
        elif name.startswith("foot"):
            b.tail = b.head + Vector((0, -.13, -.05))
        if name == "root":
            b.tail = Vector((0, 0, .12))
        b.roll = 0
    for name, parent in PARENT.items():
        eb[name].parent = eb[parent]
        eb[name].use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


# ---------------- weights ----------------

def _segments(J, names):
    segs = []
    for n in names:
        a = np.array(P(*J[n]))
        if n in CHILD:
            b = np.array(P(*J[CHILD[n]]))
        elif n == "head":
            b = a + np.array((0, 0, .16))
        elif n.startswith("hand"):
            b = a + (a - np.array(P(*J["lowerarm" + n[4:]]))) / np.linalg.norm(a - np.array(P(*J["lowerarm" + n[4:]]))) * .09
        elif n.startswith("foot"):
            b = a + np.array((0, -.15, -.06))
        elif n == "cape":
            b = np.array(P(0, .5, -.3))
        segs.append((n, a, b))
    return segs


def _dist(p, a, b):
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - (a + t[:, None] * ab), axis=1)


DEFORM = [n for n in ORDER if n not in ("root", "cape")]


def auto_weights(obj, J, bones=None, sharp=.045, keep=3):
    """Smooth distance-to-bone weights: no heat-solver failures on layered clothing."""
    bones = bones or DEFORM
    pts = np.array([v.co[:] for v in obj.data.vertices])
    segs = _segments(J, bones)
    d = np.stack([_dist(pts, a, b) for _, a, b in segs], axis=1)
    # Prevent the arm/hand from grabbing torso clothes and legs grabbing each other.
    for i, (n, a, b) in enumerate(segs):
        side = n[-1] if n[-2] == "." else None
        if side:
            sign = -1 if side == "r" else 1
            wrong = pts[:, 0] * sign < (.02 if n.startswith(("thigh", "shin", "foot")) else .16)
            d[wrong, i] += .5
    rel = d - d.min(axis=1, keepdims=True)
    w = np.exp(-(rel / sharp) ** 2)
    keep = min(keep, w.shape[1])
    idx = np.argsort(-w, axis=1)[:, :keep]
    top = np.take_along_axis(w, idx, axis=1)
    top /= top.sum(axis=1, keepdims=True)
    groups = {n: obj.vertex_groups.get(n) or obj.vertex_groups.new(name=n) for n, _, _ in segs}
    for vi in range(len(pts)):
        for k in range(keep):
            if top[vi, k] > .02:
                groups[segs[idx[vi, k]][0]].add([vi], float(top[vi, k]), 'ADD')


def ramp_weights(obj, upper, lower, z0, z1):
    """Vertical blend: above z1 -> upper bone, below z0 -> lower bone (Blender Z)."""
    gu = obj.vertex_groups.new(name=upper)
    gl = obj.vertex_groups.new(name=lower)
    for v in obj.data.vertices:
        t = min(1, max(0, (v.co.z - z0) / (z1 - z0)))
        if t > 0:
            gu.add([v.index], t, 'REPLACE')
        if t < 1:
            gl.add([v.index], 1 - t, 'REPLACE')


def rigid(obj, bone):
    g = obj.vertex_groups.new(name=bone)
    g.add([v.index for v in obj.data.vertices], 1.0, 'REPLACE')


PART_BONES = {
    "Coat torso": ["hips", "spine", "chest", "upperarm.r", "upperarm.l"],
    "Collar": ["chest", "head"],
    "Coat tail back": ["hips", "thigh.r", "thigh.l"],
    "Coat tail left": ["hips", "thigh.l"],
    "Coat tail right": ["hips", "thigh.r"],
    "Mantle": ["chest", "upperarm.r", "upperarm.l"],
}


def bind(rig, parts, J, target=12500):
    for o in parts:
        if "bone" in o:
            rigid(o, o["bone"])
        elif o.name.startswith("Hood"):
            ramp_weights(o, "head", "chest", P(0, 1.52)[2], P(0, 1.60)[2])
        elif o.name.startswith("Cape"):
            ramp_weights(o, "chest", "cape", P(0, 1.30)[2], P(0, 1.45)[2])
        else:
            base = o.name.split(".")[0]
            bones = list(o["bones"]) if "bones" in o else PART_BONES.get(base)
            auto_weights(o, J, bones, sharp=.06 if bones else .04)
    body = join("Forge body", parts)
    decimate(body, target)
    body.parent = rig
    mod = body.modifiers.new("Armature", 'ARMATURE')
    mod.object = rig
    # Normalise to at most four influences (glTF / Unity skin limit).
    bpy.context.view_layer.objects.active = body
    for o in bpy.context.scene.objects:
        o.select_set(o == body)
    bpy.ops.object.vertex_group_limit_total(limit=4)
    bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    return body


def tris(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def decimate(obj, target):
    """Collapse-decimate to a triangle budget; vertex groups are interpolated by Blender."""
    count = tris(obj)
    if count > target:
        from forge_kit import add_mod, bake_modifiers
        add_mod(obj, "DECIMATE", decimate_type='COLLAPSE', ratio=target / count, use_collapse_triangulate=True)
        bake_modifiers(obj)
        for p in obj.data.polygons:
            p.use_smooth = True
    print(obj.name, count, "->", tris(obj), "triangles")


def attach_gear(rig, gear):
    for o in gear:
        decimate(o, 760 if o["gear"].startswith("weapon") else 900)
        bone = rig.data.bones[o["bone"]]
        world = o.matrix_world.copy()
        o.parent = rig
        o.parent_type = 'BONE'
        o.parent_bone = bone.name
        socket = rig.matrix_world @ bone.matrix_local @ Matrix.Translation((0, bone.length, 0))
        o.matrix_parent_inverse = socket.inverted()
        o.matrix_world = world


# ---------------- animation ----------------

def _load_poses():
    spec = importlib.util.spec_from_file_location("forge_poses", ROOT / "scripts/blender/forge_poses.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


C = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))  # glTF axes -> Blender axes


def _gl_quat(x, y, z):
    x, y, z = [math.radians(n) / 2 for n in (x, y, z)]
    a, b, c, d, e, f = math.sin(x), math.cos(x), math.sin(y), math.cos(y), math.sin(z), math.cos(z)
    qx, qy, qz, qw = (a * d * f - b * c * e, b * c * f + a * d * e, b * d * e - a * c * f, b * d * f + a * c * e)
    return Quaternion((qw, qx, qy, qz))


def animate(rig, kind="hero"):
    poses = _load_poses()
    rig.animation_data_create()
    rest = {b.name: b.matrix_local.to_3x3() for b in rig.data.bones}
    fps = bpy.context.scene.render.fps
    for name, duration, fn, loop in poses.CLIPS[kind]:
        action = bpy.data.actions.new(name)
        rig.animation_data.action = action
        frames = round(duration * 24) + 1
        prev = {}
        for i in range(frames):
            t = i / (frames - 1)
            frame = 1 + t * duration * fps
            pose = fn(t)
            for pb in rig.pose.bones:
                if pb.name == "root":
                    continue
                pb.rotation_mode = 'QUATERNION'
                R = C @ _gl_quat(*pose.get(pb.name, (0, 0, 0))).to_matrix() @ C.transposed()
                Rr = rest[pb.name]
                q = (Rr.inverted() @ R @ Rr).to_quaternion()
                if pb.name in prev and prev[pb.name].dot(q) < 0:
                    q.negate()
                prev[pb.name] = q
                pb.rotation_quaternion = q
                pb.keyframe_insert("rotation_quaternion", frame=frame)
                if pb.name == "hips":
                    pb.location = rest["hips"].inverted() @ Vector((0, 0, pose.get("_bob", 0)))
                    pb.keyframe_insert("location", frame=frame)
        for fc in _fcurves(action):
            for kp in fc.keyframe_points:
                kp.interpolation = 'LINEAR'
        track = rig.animation_data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 1, action)
        strip.name = name
        rig.animation_data.action = None
    for pb in rig.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)


def _fcurves(action):
    if hasattr(action, "fcurves") and len(getattr(action, "fcurves", [])):
        return list(action.fcurves)
    out = []
    for layer in getattr(action, "layers", []):
        for strip in layer.strips:
            for bag in strip.channelbags:
                out.extend(bag.fcurves)
    return out


def export(path, objects):
    path.parent.mkdir(parents=True, exist_ok=True)
    for o in bpy.context.scene.objects:
        o.select_set(o in objects)
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format='GLB', export_yup=True, export_apply=False,
        export_skins=True, export_animations=True, export_animation_mode='NLA_TRACKS',
        export_force_sampling=False, export_frame_step=1, export_optimize_animation_size=False,
        export_def_bones=False, export_morph=False, export_image_format='JPEG', export_jpeg_quality=86,
        export_tangents=False, export_extras=False, export_cameras=False, export_lights=False,
        use_selection=True, export_rest_position_armature=True, export_all_influences=False)
    print(path.name, round(path.stat().st_size / 1024), "KiB")
