"""Shared Blender helpers for the Forge character pipeline (Blender 4.2+ / bpy 5.x).

Coordinates: every helper takes glTF-style triplets (x, up, front) in metres and
converts them to Blender space (x, -front, up). The glTF exporter converts back,
so authored numbers match the joint table used by the Unity runtime.
Everything here is original procedural modelling; no external meshes or textures.
"""
import math
import bmesh
import bpy
from mathutils import Vector, Matrix

PI = math.pi


def P(x, up, front=0.0):
    return Vector((x, -front, up))


def reset_scene():
    for block in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.images,
                  bpy.data.armatures, bpy.data.actions, bpy.data.textures, bpy.data.node_groups):
        for item in list(block):
            block.remove(item)
    scene = bpy.context.scene
    scene.render.fps = 24
    return scene


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def bake_modifiers(obj):
    """Replace obj.data with its evaluated (modifier-applied) mesh."""
    dg = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    old = obj.data
    obj.modifiers.clear()
    obj.data = mesh
    bpy.data.meshes.remove(old)
    return obj


def add_mod(obj, kind, **props):
    m = obj.modifiers.new(kind.lower(), kind)
    for k, v in props.items():
        setattr(m, k, v)
    return m


def finish(obj, subsurf=0, solidify=0.0, offset=0.0, bevel=0.0, bevel_segments=2, smooth=True):
    """Common modelling stack, applied immediately so later steps see real geometry."""
    if solidify:
        add_mod(obj, "SOLIDIFY", thickness=solidify, offset=offset, use_even_offset=True)
    if bevel:
        add_mod(obj, "BEVEL", width=bevel, segments=bevel_segments, limit_method='ANGLE', angle_limit=math.radians(40))
    if subsurf:
        add_mod(obj, "SUBSURF", levels=subsurf, render_levels=subsurf)
    bake_modifiers(obj)
    for p in obj.data.polygons:
        p.use_smooth = smooth
    return obj


def mesh_object(name, verts, faces, material=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.validate()
    obj = link(bpy.data.objects.new(name, me))
    if material:
        me.materials.append(material)
    return obj


def loft(name, rings, n=16, material=None, cap_start=True, cap_end=True, arc=None, closed=True):
    """rings: [(center(x,up,front), rx, rfront, shape_fn | None)].

    shape_fn(theta) -> radial multiplier, for folds, scallops and asymmetric silhouettes.
    arc=(a0, a1) keeps only that angular range (theta 0 = front, increasing to the
    character's left), producing open garments such as a hood opening or split coat.
    """
    verts, faces = [], []
    if arc:
        a0, a1 = arc
        thetas = [a0 + (a1 - a0) * j / (n - 1) for j in range(n)]
        closed = False
    else:
        thetas = [2 * PI * j / n for j in range(n)]
    for c, rx, rz, fn in rings:
        c = Vector(c)
        for th in thetas:
            k = fn(th) if fn else 1.0
            verts.append(P(c.x + math.sin(th) * rx * k, c.y, c.z + math.cos(th) * rz * k))
    cols = len(thetas)
    span = cols if closed else cols - 1
    for r in range(len(rings) - 1):
        for j in range(span):
            a = r * cols + j
            b = r * cols + (j + 1) % cols
            faces.append((a, b, b + cols, a + cols))
    if closed:
        if cap_start:
            verts.append(P(*rings[0][0]))
            ci = len(verts) - 1
            faces.extend((ci, (j + 1) % cols, j) for j in range(cols))
        if cap_end:
            verts.append(P(*rings[-1][0]))
            ci = len(verts) - 1
            last = (len(rings) - 1) * cols
            faces.extend((ci, last + j, last + (j + 1) % cols) for j in range(cols))
    obj = mesh_object(name, verts, faces, material)
    fix_normals(obj)
    return obj


def tube(name, points, radii, n=10, material=None, flat=1.0):
    """Swept tube along a polyline with per-point radius; flat squashes the cross-section."""
    pts = [Vector(p) for p in points]
    verts, faces = [], []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        ref = Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))
        u = d.cross(ref).normalized()
        w = d.cross(u).normalized()
        r = radii[i]
        for j in range(n):
            th = 2 * PI * j / n
            verts.append(P(*(p + r * math.cos(th) * u + r * flat * math.sin(th) * w)))
    for i in range(len(pts) - 1):
        for j in range(n):
            a = i * n + j
            b = i * n + (j + 1) % n
            faces.append((a, b, b + n, a + n))
    verts.append(P(*pts[0]))
    verts.append(P(*pts[-1]))
    c0, c1 = len(verts) - 2, len(verts) - 1
    last = (len(pts) - 1) * n
    faces.extend((c0, (j + 1) % n, j) for j in range(n))
    faces.extend((c1, last + j, last + (j + 1) % n) for j in range(n))
    obj = mesh_object(name, verts, faces, material)
    fix_normals(obj)
    return obj


def block(name, center, size, material=None, rot=(0, 0, 0)):
    """Box in (x, up, front) size; rot in degrees about Blender X, Y, Z."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    bmesh.ops.scale(bm, vec=Vector((sx, sz, sy)), verts=bm.verts)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0),
                     matrix=Matrix.Rotation(math.radians(rot[0]), 3, 'X') @ Matrix.Rotation(math.radians(rot[1]), 3, 'Y') @ Matrix.Rotation(math.radians(rot[2]), 3, 'Z'))
    bmesh.ops.translate(bm, vec=P(*center), verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = link(bpy.data.objects.new(name, me))
    if material:
        me.materials.append(material)
    return obj


def ellipsoid(name, center, radii, material=None, segments=16, rings=10):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=1.0)
    rx, ry, rz = radii  # x, up, front
    bmesh.ops.scale(bm, vec=Vector((rx, rz, ry)), verts=bm.verts)
    bmesh.ops.translate(bm, vec=P(*center), verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = link(bpy.data.objects.new(name, me))
    for p in me.polygons:
        p.use_smooth = True
    if material:
        me.materials.append(material)
    return obj


def skin_body(name, verts, edges, radii, material=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(P(*v)) for v in verts], edges, [])
    obj = link(bpy.data.objects.new(name, me))
    add_mod(obj, "SKIN", use_smooth_shade=True, branch_smoothing=.35)
    sv = me.skin_vertices[0].data
    for i, (rx, rz) in enumerate(radii):
        sv[i].radius = (rx, rz)
    sv[0].use_root = True
    if material:
        me.materials.append(material)
    return obj


def fix_normals(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()


def displace(obj, strength, scale, kind='CLOUDS', axis=None, mid=.5):
    tex = bpy.data.textures.new(obj.name + " detail", kind)
    if hasattr(tex, "noise_scale"):
        tex.noise_scale = scale
    m = add_mod(obj, "DISPLACE", texture=tex, strength=strength, mid_level=mid)
    if axis:
        m.direction = axis
    return m


def join(name, objects):
    objects = [o for o in objects if o]
    ctx = bpy.context
    for o in ctx.scene.objects:
        o.select_set(False)
    for o in objects:
        o.select_set(True)
    ctx.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    out = ctx.view_layer.objects.active
    out.name = name
    out.data.name = name
    return out


def mirror_x(obj):
    """Return a mirrored duplicate across the character's centre line."""
    dup = obj.copy()
    dup.data = obj.data.copy()
    link(dup)
    for v in dup.data.vertices:
        v.co.x = -v.co.x
    dup.data.flip_normals()
    return dup


def transform(obj, matrix):
    obj.data.transform(matrix)
    obj.data.update()
    return obj


def shell(name, center, radii, material=None, cut=0.0, tilt=(0, 0, 0), thickness=.008, segments=20, rings=12):
    """Upper part of an ellipsoid (local up > cut * r_up), solidified: plates, pauldrons, knee guards.

    tilt: degrees about the character's (x, up, front) axes, applied around the centre.
    """
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=1.0)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < cut - 1e-6], context='VERTS')
    rx, ry, rz = radii
    bmesh.ops.scale(bm, vec=Vector((rx, rz, ry)), verts=bm.verts)
    rot = (Matrix.Rotation(math.radians(tilt[0]), 3, 'X') @ Matrix.Rotation(math.radians(-tilt[2]), 3, 'Y')
           @ Matrix.Rotation(math.radians(tilt[1]), 3, 'Z'))
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=rot)
    bmesh.ops.translate(bm, vec=P(*center), verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = link(bpy.data.objects.new(name, me))
    if material:
        me.materials.append(material)
    return finish(obj, solidify=thickness, offset=-1, subsurf=1)


def region_copy(name, source, keep, push=0.0, material=None):
    """Duplicate polygons of `source` whose centre passes keep(x, up, front); offset along normals."""
    bm = bmesh.new()
    bm.from_mesh(source.data)
    drop = [f for f in bm.faces if not keep(f.calc_center_median().x, f.calc_center_median().z, -f.calc_center_median().y)]
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * push
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.clear()
    obj = link(bpy.data.objects.new(name, me))
    if material:
        me.materials.append(material)
    return obj
