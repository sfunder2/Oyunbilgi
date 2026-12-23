"""Procedural PBR materials and texture baking for Forge characters.

Materials are authored as Blender node graphs (noise, wave, pointiness edge wear,
cavity) and baked into one shared UV atlas per character:
  base colour (with baked cavity/AO for engines that only read albedo),
  normal (tangent space), and ORM (occlusion, roughness, metallic).
The glTF keeps one material per surface type with the forge_* names that
the Unity LitMaterialGenerator recognises; all of them sample the same atlas.
"""
import bpy
import numpy as np

# name: (base rgb linear, metallic, roughness, emission rgb or None)
SURFACES = {
    "leather": ((.026, .017, .012), 0.0, .55, None),
    "cloth": ((.062, .012, .017), 0.0, .9, None),
    "garment": ((.026, .028, .032), 0.0, .86, None),
    "skin": ((.30, .18, .13), 0.0, .55, None),
    "dark": ((.050, .056, .064), .75, .48, None),
    "steel": ((.42, .44, .46), .85, .36, None),
    "edge": ((.62, .62, .60), .9, .26, None),
    "bronze": ((.42, .20, .07), .85, .38, None),
    "bone": ((.55, .49, .36), 0.0, .7, None),
    "wood": ((.10, .055, .03), 0.0, .7, None),
    "black": ((.012, .012, .013), 0.0, .8, None),
    "soul": ((.06, .56, .58), .2, .3, (.15, 1.6, 1.7)),
    "ember": ((.72, .18, .035), .4, .3, (2.2, .5, .06)),
    "void": ((.22, .12, .56), .5, .28, (.6, .2, 1.8)),
}
METALS = ("dark", "steel", "edge", "bronze")


def _n(nodes, kind, loc, **inputs):
    node = nodes.new(kind)
    node.location = loc
    for k, v in inputs.items():
        node.inputs[k].default_value = v
    return node


def material(name, rgb, metal, rough, emit):
    m = bpy.data.materials.new("forge_" + name)
    m.use_nodes = True
    nt = m.node_tree
    nodes, links = nt.nodes, nt.links
    bsdf = nodes.get("Principled BSDF")
    tc = _n(nodes, "ShaderNodeTexCoord", (-1400, 0))
    # Object-space coordinates keep detail scale constant across parts.
    noise = _n(nodes, "ShaderNodeTexNoise", (-1100, 200), Scale=38.0 if name in ("leather", "skin") else 22.0, Detail=8.0, Roughness=.62)
    links.new(tc.outputs["Object"], noise.inputs["Vector"])
    grain = _n(nodes, "ShaderNodeTexNoise", (-1100, -150), Scale=160.0, Detail=4.0)
    links.new(tc.outputs["Object"], grain.inputs["Vector"])
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-850, 200)
    lo = [c * .62 for c in rgb] + [1]
    hi = [min(1, c * 1.32) for c in rgb] + [1]
    ramp.color_ramp.elements[0].position = .32
    ramp.color_ramp.elements[0].color = lo
    ramp.color_ramp.elements[1].position = .72
    ramp.color_ramp.elements[1].color = hi
    links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    color = ramp.outputs["Color"]
    bump_h = noise.outputs["Fac"]
    if name == "cloth":
        wave = _n(nodes, "ShaderNodeTexWave", (-1100, -400), Scale=420.0, Distortion=1.0, Detail=1.0)
        wave2 = _n(nodes, "ShaderNodeTexWave", (-1100, -600), Scale=420.0, Distortion=1.0, Detail=1.0)
        wave2.bands_direction = 'Y'
        links.new(tc.outputs["Object"], wave.inputs["Vector"])
        links.new(tc.outputs["Object"], wave2.inputs["Vector"])
        weave = _n(nodes, "ShaderNodeMath", (-850, -450))
        weave.operation = 'MAXIMUM'
        links.new(wave.outputs["Fac"], weave.inputs[0])
        links.new(wave2.outputs["Fac"], weave.inputs[1])
        bump_h = weave.outputs[0]
    if name in METALS or name == "leather":
        # Edge wear: convex edges brighten (metal) or scuff lighter (leather).
        geo = _n(nodes, "ShaderNodeNewGeometry", (-1100, 500))
        wear = nodes.new("ShaderNodeMapRange")
        wear.location = (-850, 500)
        wear.inputs["From Min"].default_value = .52
        wear.inputs["From Max"].default_value = .60
        links.new(geo.outputs["Pointiness"], wear.inputs["Value"])
        mix = nodes.new("ShaderNodeMix")
        mix.data_type = 'RGBA'
        mix.location = (-600, 300)
        edge_rgb = [min(1, c * 1.9 + .06) for c in rgb] + [1] if name != "leather" else [rgb[0] * 2.2, rgb[1] * 2.0, rgb[2] * 1.8, 1]
        mix.inputs["B"].default_value = edge_rgb
        links.new(wear.outputs["Result"], mix.inputs["Factor"])
        links.new(color, mix.inputs["A"])
        color = mix.outputs["Result"]
    links.new(color, bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = metal
    rr = nodes.new("ShaderNodeMapRange")
    rr.location = (-600, 0)
    rr.inputs["To Min"].default_value = max(.05, rough - .12)
    rr.inputs["To Max"].default_value = min(1, rough + .12)
    links.new(grain.outputs["Fac"], rr.inputs["Value"])
    links.new(rr.outputs["Result"], bsdf.inputs["Roughness"])
    bump = _n(nodes, "ShaderNodeBump", (-400, -300), Strength=.35 if name in ("cloth", "leather") else .18, Distance=.002)
    links.new(bump_h, bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    if emit:
        bsdf.inputs["Emission Color"].default_value = list(emit) + [1]
        bsdf.inputs["Emission Strength"].default_value = 1.0
    m["forge_surface"] = name
    return m


def materials(overrides=None):
    """overrides: {surface: base rgb} for a class palette (e.g. a navy tabard)."""
    specs = dict(SURFACES)
    for name, rgb in (overrides or {}).items():
        base = specs.get(name, ((.2, .2, .2), 0.0, .7, None))
        specs[name] = (rgb,) + tuple(base[1:])
    SURFACES.update(specs)
    return {name: material(name, *spec) for name, spec in specs.items()}


# ---------------- baking ----------------

def _select(objs):
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def unwrap(objs):
    """One non-overlapping atlas for the body and every gear variant."""
    _select(objs)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.004, area_weight=.0, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(margin=.003, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')


def _target(mats, image):
    for m in mats:
        nodes = m.node_tree.nodes
        node = nodes.get("bake target") or nodes.new("ShaderNodeTexImage")
        node.name = "bake target"
        node.image = image
        node.select = True
        nodes.active = node


def _bake_pass(objs, mats, kind, size, colorspace, setup=None, teardown=None, **kw):
    img = bpy.data.images.new("bake " + kind, size, size, alpha=False, float_buffer=False)
    img.colorspace_settings.name = colorspace
    _target(mats, img)
    if setup:
        setup()
    _select(objs)
    bpy.ops.object.bake(type=kind, margin=6, use_clear=True, **kw)
    if teardown:
        teardown()
    px = np.empty(size * size * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    return img, px.reshape(size, size, 4)


def _emit_swap(mats, socket):
    """Temporarily route a BSDF input (metallic) into emission so it can be baked."""
    saved = []
    for m in mats:
        nt = m.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        out = nt.nodes.get("Material Output")
        em = nt.nodes.new("ShaderNodeEmission")
        src = bsdf.inputs[socket]
        if src.is_linked:
            nt.links.new(src.links[0].from_socket, em.inputs["Color"])
        else:
            v = src.default_value
            em.inputs["Color"].default_value = tuple(v) if hasattr(v, "__len__") else (v, v, v, 1)
        old = out.inputs["Surface"].links[0].from_socket
        nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
        saved.append((nt, em, old, out))
    return saved


def _emit_restore(saved):
    for nt, em, old, out in saved:
        nt.links.new(old, out.inputs["Surface"])
        nt.nodes.remove(em)


def bake(objs, M, size=1024, prefix="hero"):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 16
    scene.render.bake.use_selected_to_active = False
    mats = list(M.values())
    unwrap(objs)
    # Base colour through emission: a DIFFUSE colour bake returns black for metals.
    saved = []
    _, base = _bake_pass(objs, mats, 'EMIT', size, 'sRGB',
                         setup=lambda: saved.extend(_emit_swap(mats, "Base Color")), teardown=lambda: _emit_restore(saved))
    scene.cycles.samples = 48
    _, ao = _bake_pass(objs, mats, 'AO', size, 'Non-Color')
    scene.cycles.samples = 16
    _, rough = _bake_pass(objs, mats, 'ROUGHNESS', size, 'Non-Color')
    saved = []
    _, metal = _bake_pass(objs, mats, 'EMIT', size, 'Non-Color',
                          setup=lambda: saved.extend(_emit_swap(mats, "Metallic")), teardown=lambda: _emit_restore(saved))
    nrm_img, _ = _bake_pass(objs, mats, 'NORMAL', size, 'Non-Color', normal_space='TANGENT')
    _, emit = _bake_pass(objs, mats, 'EMIT', size, 'sRGB')
    occ = np.clip(ao[..., 0], 0, 1)
    # Albedo carries soft cavity shading because the current Unity material only samples _BaseMap.
    albedo = base.copy()
    albedo[..., :3] *= (.55 + .45 * occ)[..., None]
    albedo[..., 3] = 1
    orm = np.stack([occ, rough[..., 0], metal[..., 0], np.ones_like(occ)], axis=-1)
    emit[..., 3] = 1
    out = {}
    for key, data, cs in (("albedo", albedo, 'sRGB'), ("orm", orm, 'Non-Color'), ("emissive", emit, 'sRGB')):
        img = bpy.data.images.new(prefix + " " + key, size, size, alpha=False)
        img.colorspace_settings.name = cs
        img.pixels.foreach_set(data.astype(np.float32).ravel())
        if key != "albedo":
            img.scale(size // 2, size // 2)  # ORM/emission tolerate half resolution; saves download
        img.pack()
        out[key] = img
    nrm_img.name = prefix + " normal"
    nrm_img.pack()
    out["normal"] = nrm_img
    rewire(M, out)
    return out


def rewire(M, tex):
    """Replace procedural graphs with the baked atlas, in glTF-exportable form."""
    for name, m in M.items():
        nt = m.node_tree
        for node in list(nt.nodes):
            if node.type not in ('BSDF_PRINCIPLED', 'OUTPUT_MATERIAL'):
                nt.nodes.remove(node)
        bsdf = nt.nodes.get("Principled BSDF")
        def img(key, loc, cs):
            n = nt.nodes.new("ShaderNodeTexImage")
            n.image = tex[key]
            n.location = loc
            n.image.colorspace_settings.name = cs
            return n
        a = img("albedo", (-700, 300), 'sRGB')
        nt.links.new(a.outputs["Color"], bsdf.inputs["Base Color"])
        orm = img("orm", (-700, 0), 'Non-Color')
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        sep.location = (-400, 0)
        nt.links.new(orm.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
        nrm = img("normal", (-700, -300), 'Non-Color')
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.location = (-400, -300)
        nt.links.new(nrm.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
        if SURFACES[name][3]:
            e = img("emissive", (-700, -600), 'sRGB')
            nt.links.new(e.outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = 1.0
        else:
            bsdf.inputs["Emission Strength"].default_value = 0.0
