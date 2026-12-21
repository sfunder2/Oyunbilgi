"""Gölge Avcısı hero: original layered geometry built with Blender modifiers.

Each function returns objects tagged with obj["bone"] (rigid parts) or
obj["skin"]=True (deformed by automatic weights). Gear variants carry
obj["gear"] = node prefix expected by Hunter.cs (weapon_iron, armor_ward, ...).
"""
import math
from mathutils import Vector, Matrix
from forge_kit import (P, PI, loft, tube, block, ellipsoid, skin_body, finish, displace,
                       add_mod, bake_modifiers, mirror_x, join, shell, region_copy)

# Joint table shared with Unity (glTF metres, +Z front). Right side is -X.
J = {
    "root": (0, 0, 0), "hips": (0, .91, 0), "spine": (0, 1.01, 0), "chest": (0, 1.26, 0),
    "head": (0, 1.59, 0), "cape": (0, 1.49, -.14),
}
for _s, _k in (("r", -1), ("l", 1)):
    J["upperarm." + _s] = (_k * .205, 1.46, 0)
    J["lowerarm." + _s] = (_k * .305, 1.215, 0)
    J["hand." + _s] = (_k * .355, .965, .015)
    J["thigh." + _s] = (_k * .105, .91, 0)
    J["shin." + _s] = (_k * .105, .49, 0)
    J["foot." + _s] = (_k * .105, .095, 0)


def lerp(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def body(M, bulk=1.0, head_black=True):
    """Continuous anatomical base mesh from a skin-modifier skeleton (no segment seams)."""
    v, e, r = [], [], []

    def add(p, rad, parent=None):
        v.append(p); r.append(rad)
        if parent is not None:
            e.append((parent, len(v) - 1))
        return len(v) - 1

    pelvis = add((0, .93, 0), (.135, .095))
    waist = add((0, 1.05, .005), (.118, .085), pelvis)
    ribs = add((0, 1.22, .012), (.145, .092), waist)
    chest = add((0, 1.37, .006), (.158, .094), ribs)
    neck0 = add((0, 1.475, -.006), (.062, .058), chest)
    neck1 = add((0, 1.55, .0), (.050, .050), neck0)
    head0 = add((0, 1.615, .012), (.082, .090), neck1)
    head1 = add((0, 1.69, .006), (.088, .094), head0)
    add((0, 1.745, -.004), (.064, .07), head1)
    add((0, 1.60, .075), (.034, .03), head0)  # jaw/chin
    for k in (-1, 1):
        sh = add((k * .15, 1.445, -.004), (.062, .058), chest)
        ua = add((k * .205, 1.43, 0), (.056, .054), sh)
        side = "l" if k > 0 else "r"
        el = add(J["lowerarm." + side], (.044, .043), ua)
        mid = add(lerp(J["lowerarm." + side], J["hand." + side], .5), (.040, .036), el)
        wr = add(J["hand." + side], (.031, .025), mid)
        palm = add((k * .37, .905, .028), (.034, .021), wr)
        add((k * .372, .845, .046), (.024, .018), palm)  # fingers (gloved, closed grip)
        add((k * .335, .925, .055), (.013, .012), palm)  # thumb
        hip = add((k * .098, .89, 0), (.084, .088), pelvis)
        th = add((k * .103, .70, .005), (.072, .074), hip)
        kn = add((k * .105, .49, .01), (.052, .055), th)
        calf = add((k * .105, .33, -.004), (.056, .058), kn)
        an = add((k * .105, .11, 0), (.036, .038), calf)
        ball = add((k * .108, .045, .085), (.040, .028), an)
        add((k * .110, .035, .15), (.034, .022), ball)
        add((k * .105, .045, -.04), (.032, .03), an)  # heel
    r = [(a * bulk, b * bulk) for a, b in r]
    o = skin_body("Body", v, e, r, M["garment"])
    add_mod(o, "SUBSURF", levels=1)
    bake_modifiers(o)
    # The face stays in the hood's shadow: matte black under the glowing eyes.
    o.data.materials.append(M["black"])
    if head_black:
        for p in o.data.polygons:
            if p.center.z > 1.56:
                p.material_index = 1
    o["skin"] = True
    return [o]


def coat(M, body_obj=None):
    """Long leather coat: fitted torso, flared skirt split into four tails."""
    def fold(th):
        return 1 + .035 * math.sin(th * 7)
    rings = [
        ((0, 1.47, -.004), .150, .098, None),
        ((0, 1.40, .006), .176, .112, None),
        ((0, 1.26, .012), .164, .108, None),
        ((0, 1.10, .006), .140, .098, None),
        ((0, .99, .0), .150, .108, None),
        ((0, .90, -.005), .172, .124, fold),
        ((0, .74, -.015), .200, .150, fold),
        ((0, .60, -.03), .228, .178, fold),
    ]
    # Upper coat closed; skirt opened in front and at both hips for leg motion.
    # Fitted jerkin: the anatomical torso of the base mesh, offset outward.
    torso = region_copy("Coat torso", body_obj, lambda x, up, f: .90 < up < 1.50 and abs(x) < (.172 if up > 1.36 else .2), .016, M["leather"])
    out = [finish(torso, solidify=.008, offset=1)]
    for name, arc, flare in (("Coat tail back", (PI * .66, PI * 1.34), 1.0), ("Coat tail left", (PI * .14, PI * .50), .9), ("Coat tail right", (-PI * .50, -PI * .14), .9)):
        rr = [(c, rx * (1 + (flare - 1) * i / 3), rz, fn) for i, (c, rx, rz, fn) in enumerate(rings[4:])]
        t = loft(name, rr, n=10, material=M["leather"], arc=arc)
        displace(t, .006, .06)
        out.append(finish(t, subsurf=1, solidify=.006, offset=1))
    for o in out:
        o["skin"] = True
    # Raised collar
    collar = loft("Collar", [((0, 1.45, -.01), .112, .086, None), ((0, 1.53, -.02), .108, .084, None)], n=20,
                  material=M["leather"], arc=(PI * .30, PI * 1.70))
    out.append(finish(collar, subsurf=1, solidify=.012, offset=1))
    collar["skin"] = True
    return out


def hood(M):
    """Deep hood with pointed back and a dark open face, plus a lower face wrap."""
    def peak(th):
        return 1 + .10 * max(0, -math.cos(th)) ** 3
    rings = [
        ((0, 1.50, -.03), .125, .118, None),
        ((0, 1.58, -.02), .118, .122, peak),
        ((0, 1.67, -.018), .116, .124, peak),
        ((0, 1.75, -.03), .100, .112, peak),
        ((0, 1.81, -.055), .066, .080, peak),
        ((0, 1.845, -.09), .002, .003, None),
    ]
    h = loft("Hood", rings, n=22, material=M["cloth"], arc=(PI * .30, PI * 1.70))
    displace(h, .006, .05)
    h = finish(h, subsurf=2, solidify=.013, offset=1)
    h["skin"] = True
    # Mantle: short shoulder cape with scalloped hem, open at the front.
    def hem(th):
        return 1 + .03 * math.cos(th * 9)
    mantle = loft("Mantle", [
        ((0, 1.50, -.02), .150, .112, None),
        ((0, 1.44, -.025), .236, .150, None),
        ((0, 1.36, -.03), .27, .168, hem),
    ], n=28, material=M["cloth"], arc=(PI * .22, PI * 1.78))
    displace(mantle, .007, .045)
    mantle = finish(mantle, subsurf=1, solidify=.011, offset=1)
    mantle["skin"] = True
    wrap = loft("Face wrap", [
        ((0, 1.545, .0), .074, .084, None),
        ((0, 1.60, .012), .088, .098, None),
        ((0, 1.645, .014), .090, .099, None),
    ], n=20, material=M["cloth"], cap_start=False, cap_end=False)
    wrap = finish(wrap, subsurf=1, solidify=.008, offset=1)
    wrap["bone"] = "head"
    # Eyes glowing in the hood shadow.
    eyes = []
    for k in (-1, 1):
        e = ellipsoid("Eye", (k * .033, 1.668, .088), (.016, .006, .006), M["soul"], 10, 6)
        eyes.append(e)
    from forge_kit import join as _join
    for e in eyes:
        bake_modifiers(e)
    eyes = _join("Eyes", eyes)
    eyes["bone"] = "head"
    return [h, mantle, wrap, eyes]


def long_cape(M, length=1.0, width=1.0):
    """Tattered back cape on the cape joint; rows let automatic weights blend into the chest."""
    rows, cols = 12, 14
    verts, faces = [], []
    for j in range(rows + 1):
        t = j / rows
        for i in range(cols + 1):
            u = i / cols * 2 - 1
            w = (.20 + .17 * t) * width
            tatter = .05 * t ** 3 * (math.sin(u * 23) + .6 * math.sin(u * 51)) if j == rows else 0
            up = 1.47 - 1.0 * length * t + .08 * (abs(u) ** 2) * t + tatter
            front = -.15 - .13 * t - .07 * math.cos(u * PI) * t + .03 * math.cos(u * PI * 5) * t
            verts.append(P(u * w, up, front))
    for j in range(rows):
        for i in range(cols):
            a = j * (cols + 1) + i
            faces.append((a, a + 1, a + cols + 2, a + cols + 1))
    from forge_kit import mesh_object
    c = mesh_object("Cape", verts, faces, M["cloth"])
    displace(c, .006, .05)
    c = finish(c, subsurf=1, solidify=.008, offset=-1)
    c["skin"] = True
    return [c]


def straps(M):
    out = []
    # Belt with bronze buckle and pouches.
    belt = loft("Belt", [((0, .955, .003), .152, .112, None), ((0, 1.005, .003), .150, .110, None)], n=28,
                material=M["leather"], cap_start=False, cap_end=False)
    out.append(finish(belt, solidify=.014, offset=1, bevel=.003))
    buckle = block("Buckle", (0, .98, .118), (.06, .052, .016), M["bronze"])
    out.append(finish(buckle, bevel=.006, bevel_segments=3))
    for k, x in ((-1, -.13), (1, .12)):
        pouch = block("Pouch", (x, .92, .085 if k < 0 else .09), (.058, .07, .04), M["leather"], rot=(0, 0, k * 28))
        out.append(finish(pouch, bevel=.012, bevel_segments=3))
        flap = block("Pouch flap", (x, .945, .109 if k < 0 else .114), (.062, .03, .012), M["leather"], rot=(0, 0, k * 28))
        out.append(finish(flap, bevel=.005, bevel_segments=2))
    # Diagonal bandolier with throwing-knife handles.
    pts = [(-.15, 1.43, .11), (-.06, 1.31, .148), (.06, 1.16, .145), (.15, 1.03, .118)]
    band = tube("Bandolier", pts, [.02] * 4, n=8, material=M["leather"], flat=.28)
    out.append(finish(band, subsurf=1))
    for t in (.25, .5, .75):
        a = Vector(pts[1]).lerp(Vector(pts[2]), t)
        knife = tube("Knife", [tuple(a + Vector((0, -.004, .012))), tuple(a + Vector((-.008, .058, .016)))], [.008, .006], n=6, material=M["steel"])
        out.append(finish(knife, subsurf=1))
    for o in out:
        o["bone"] = "spine" if o.name.startswith(("Belt", "Buckle", "Pouch")) else "chest"
    return out


def ring(name, center, rx, rz, width, thick, material, tilt=0.0, arc=None, n=24):
    c = center
    o = loft(name, [((c[0], c[1] - width / 2 - tilt, c[2]), rx, rz, None), ((c[0], c[1] + width / 2 + tilt, c[2]), rx, rz, None)],
             n=n, material=material, cap_start=False, cap_end=False, arc=arc)
    return finish(o, solidify=thick, offset=1, subsurf=1)


def details(M):
    """Straps, toggles, arm wraps and thigh sheath that break up the silhouette."""
    out = []
    for up, rx, rz in ((1.30, .168, .118), (1.17, .150, .112)):
        out.append(ring("Chest strap", (0, up, .008), rx, rz, .024, .006, M["leather"]))
        out[-1]["bone"] = "chest" if up > 1.2 else "spine"
        b = block("Strap buckle", (.10 if up > 1.2 else -.09, up, .118 if up > 1.2 else .112), (.03, .03, .01), M["bronze"])
        out.append(finish(b, bevel=.004))
        out[-1]["bone"] = out[-2]["bone"]
    seam = tube("Front seam", [(0, 1.47, .106), (0, 1.36, .126), (0, 1.22, .122), (0, 1.06, .108)], [.006] * 4, 6, M["black"], flat=.5)
    out.append(finish(seam, subsurf=1))
    out[-1]["bone"] = "chest"
    for up in (1.42, 1.34, 1.10):
        t = ellipsoid("Toggle", (0, up, .13 if up > 1.2 else .114), (.009, .016, .008), M["bronze"], 8, 6)
        t["bone"] = "chest" if up > 1.2 else "spine"
        out.append(t)
    for k, s in ((-1, "r"), (1, "l")):
        ua, lo = J["upperarm." + s], J["lowerarm." + s]
        for i, t in enumerate((.35, .5, .65)):
            p = lerp(ua, lo, t)
            w = loft("Arm wrap", [((p[0], p[1] - .012, p[2]), .05, .049, None), ((p[0], p[1] + .012, p[2]), .05, .049, None)],
                     n=16, material=M["cloth" if i == 1 else "leather"], cap_start=False, cap_end=False)
            for v in w.data.vertices:
                v.co.z += (v.co.x - p[0]) * k * .25
            out.append(finish(w, solidify=.004, offset=1, subsurf=1))
            out[-1]["bone"] = "upperarm." + s
        th = J["thigh." + s]
        for up in (.78, .62):
            out.append(ring("Thigh strap", (th[0] * 1.02, up, .004), .079 if up > .7 else .071, .081 if up > .7 else .073, .018, .005, M["leather"]))
            out[-1]["bone"] = "thigh." + s
    sheath = tube("Thigh sheath", [(-.19, .80, .02), (-.20, .66, .03), (-.205, .56, .04)], [.024, .021, .012], 10, M["leather"], flat=.45)
    out.append(finish(sheath, subsurf=1))
    out[-1]["bone"] = "thigh.r"
    hilt = tube("Sheath hilt", [(-.19, .80, .02), (-.185, .88, .015)], [.011, .01], 8, M["black"])
    out.append(finish(hilt, subsurf=1))
    out[-1]["bone"] = "thigh.r"
    s = J["upperarm.r"]
    cap = shell("Shoulder cap", (s[0] - .004, s[1] + .01, -.004), (.074, .062, .07), M["leather"], cut=-.1, tilt=(0, 0, 22), thickness=.006)
    cap["bone"] = "upperarm.r"
    out.append(cap)
    return out


def limbs(M):
    out = []
    for k, s in ((-1, "r"), (1, "l")):
        lo, ha = J["lowerarm." + s], J["hand." + s]
        bracer = loft("Bracer", [(lerp(lo, ha, t), .050 - .010 * t, .048 - .010 * t, None) for t in (.18, .5, .9)], n=14,
                      material=M["leather"], cap_start=False, cap_end=False)
        b = finish(bracer, subsurf=1, solidify=.006, offset=1)
        b["bone"] = "lowerarm." + s
        out.append(b)
        for t in (.32, .7):
            sp = lerp(lo, ha, t)
            stud = ellipsoid("Stud", (sp[0], sp[1], sp[2] + .046 - .008 * t), (.011, .011, .007), M["bronze"], 8, 5)
            stud["bone"] = "lowerarm." + s
            out.append(stud)
        glove = ellipsoid("Glove cuff", (k * .353, .975, .018), (.036, .022, .032), M["leather"], 12, 6)
        glove["bone"] = "hand." + s
        out.append(glove)
        # Boots: shaft, cuff fold, sole.
        sh, ft = J["shin." + s], J["foot." + s]
        boot = loft("Boot", [
            ((sh[0], .44, .012), .060, .064, None), ((sh[0], .33, -.002), .062, .064, None),
            ((sh[0], .18, .0), .046, .048, None), ((sh[0], .09, .02), .046, .06, None)], n=16,
            material=M["leather"], cap_start=False, cap_end=False)
        out.append(finish(boot, subsurf=1, solidify=.008, offset=1))
        out[-1]["bone"] = "shin." + s
        cuff = loft("Boot cuff", [((sh[0], .47, .014), .068, .072, None), ((sh[0], .41, .01), .064, .068, None)], n=16,
                    material=M["leather"], cap_start=False, cap_end=False)
        out.append(finish(cuff, subsurf=1, solidify=.01, offset=1))
        out[-1]["bone"] = "shin." + s
        toe = loft("Boot foot", [
            ((sh[0], .13, .0), .047, .05, None), ((sh[0], .085, .03), .05, .07, None),
            ((sh[0], .06, .07), .047, .085, None), ((sh[0], .045, .12), .04, .06, None), ((sh[0], .038, .16), .02, .02, None)],
            n=16, material=M["leather"], cap_start=False)
        out.append(finish(toe, subsurf=1))
        out[-1]["bone"] = "foot." + s
        sole = ellipsoid("Sole", (sh[0], .016, .068), (.05, .016, .13), M["black"], 16, 6)
        out.append(sole)
        out[-1]["bone"] = "foot." + s
        knee = shell("Knee guard", (sh[0], .50, .035), (.05, .065, .045), M["dark"], cut=-.2, tilt=(80, 0, 0), thickness=.008)
        out.append(knee)
        out[-1]["bone"] = "shin." + s
    return out


def base_pauldron(M):
    """Asymmetric leather shoulder guard on the left (bow-arm) side."""
    s = J["upperarm.l"]
    plates = [shell("Pauldron", (s[0] + .006 + i * .018, s[1] + .012 - i * .038, -.004), (.084 - i * .01, .07, .078 - i * .008),
                    M["leather"], cut=-.1, tilt=(0, 0, -24 - i * 8), thickness=.007) for i in range(3)]
    out = join("Shoulder guard", plates)
    out["bone"] = "upperarm.l"
    return [out]


# ---------------- gear variants ----------------

def blade(M, variant, side, length, width, metal, accent, curve=.6, serrated=False):
    """Long dagger along +Z (front) from the hand socket: lens section, fuller, guard, wrapped grip."""
    hx, hy, hz = J["hand." + side]
    k = -1 if side == "r" else 1
    z0 = hz + .10
    n = 14
    verts, faces = [], []
    secs = []
    for i in range(n + 1):
        t = i / n
        w = width * (0.72 + .42 * math.sin(min(1, t * 1.6) * PI / 2)) * (1 - t ** 2.4)
        w = max(w, .0015)
        if serrated and .15 < t < .75 and i % 2:
            w *= 1.18
        th = width * .22 * (1 - t ** 1.5) + .0012
        off = k * curve * width * t ** 2
        secs.append((z0 + t * length, w, th, off))
    for zz, w, th, off in secs:
        for (a, b) in ((-1, 0), (-.45, 1), (.45, 1), (1, 0), (.45, -1), (-.45, -1)):
            verts.append(P(hx + off + a * w, hy + b * th, zz))
    m = 6
    for i in range(n):
        for j in range(m):
            a = i * m + j
            b = i * m + (j + 1) % m
            faces.append((a, b, b + m, a + m))
    faces.append(tuple(range(m))[::-1])
    faces.append(tuple(n * m + j for j in range(m)))
    from forge_kit import mesh_object, fix_normals
    bl = mesh_object(variant + " blade", verts, faces, M[metal])
    fix_normals(bl)
    bl = finish(bl, subsurf=1, smooth=True)
    parts = [bl]
    # Fuller / glow inlay
    inl = tube(variant + " inlay", [(hx + k * curve * width * t ** 2, hy + width * .2 * (1 - t), z0 + .02 + t * length * .62) for t in (0, .5, 1)],
               [width * .12, width * .1, width * .05], n=6, material=M[accent], flat=.35)
    parts.append(finish(inl, subsurf=1))
    guard = tube(variant + " guard", [(hx - width * 1.7, hy, z0 - .004), (hx, hy, z0 + .008), (hx + width * 1.7, hy, z0 - .004)],
                 [width * .28, width * .36, width * .28], n=8, material=M[accent])
    parts.append(finish(guard, subsurf=1))
    grip = tube(variant + " grip", [(hx, hy, hz - .085), (hx, hy, z0)], [width * .4, width * .42], n=10, material=M["leather"])
    displace(grip, .002, .01, kind='STUCCI')
    parts.append(finish(grip, subsurf=1))
    pommel = ellipsoid(variant + " pommel", (hx, hy, hz - .10), (width * .48, width * .48, width * .44), M[accent], 10, 6)
    parts.append(pommel)
    out = join(variant + "_hand." + side, parts)
    out["bone"] = "hand." + side
    out["gear"] = variant
    return out


def armor_variant(M, name, metal, accent, large, body_obj):
    out = []
    for k, s in ((-1, "r"), (1, "l")):
        a = J["upperarm." + s]
        lames = []
        for i in range(3 if large else 2):
            w = (.10 if large else .085) - i * .01
            cap = ellipsoid("lame", (a[0] + k * (.02 + i * .012), a[1] + .045 - i * .05, .0), (w, .05, w * .95), M[metal], 18, 8)
            lim = a[1] + .02 - i * .05
            for v in cap.data.vertices:
                if v.co.z < lim:
                    v.co.z = lim + (v.co.z - lim) * .15
            finish(cap, solidify=.008)
            lames.append(cap)
        trim = tube("trim", [(a[0] + k * .0, a[1] + .095, .07), (a[0] + k * .08, a[1] + .07, .06), (a[0] + k * .12, a[1] + .02, .0)], [.008] * 3, 6, M[accent])
        lames.append(finish(trim, subsurf=1))
        if large:
            spike = tube("spike", [(a[0] + k * .06, a[1] + .09, -.01), (a[0] + k * .15, a[1] + .19, -.03)], [.022, .002], 8, M[accent])
            lames.append(finish(spike, subsurf=1))
        o = join(name + "_upperarm." + s, lames)
        o["bone"] = "upperarm." + s
        o["gear"] = name
        out.append(o)
    # Fitted breastplate: the torso surface itself, pushed outside the jerkin and straps.
    lim = .15 if large else .12
    plate = region_copy("plate", body_obj, lambda x, up, f: f > .03 and (1.16 if large else 1.24) < up < 1.47 and abs(x) < lim, .036, M[metal])
    finish(plate, solidify=.009, offset=1, bevel=.003)
    gem = ellipsoid("gem", (0, 1.37, .152), (.026, .036, .015), M[accent], 8, 6)
    rim = tube("rim", [(-.03, 1.37, .146), (0, 1.41, .148), (.03, 1.37, .146), (0, 1.33, .148), (-.03, 1.37, .146)], [.006] * 5, 6, M["bronze"])
    o = join(name + "_chest", [plate, gem, finish(rim, subsurf=1)])
    o["bone"] = "chest"
    o["gear"] = name
    out.append(o)
    return out


def charm_variant(M, name, mat):
    # Hangs from the belt on the left hip.
    x = .085
    cord = tube("cord", [(x - .02, 1.0, .118), (x, .965, .13), (x + .02, 1.0, .118)], [.004] * 3, 6, M["leather"])
    disc = ellipsoid("disc", (x, .945, .132), (.03, .038, .01), M["bronze"], 12, 6)
    core = ellipsoid("core", (x, .945, .142), (.018, .025, .009), M[mat], 10, 6)
    o = join(name + "_spine", [finish(cord, subsurf=1), disc, core])
    o["bone"] = "spine"
    o["gear"] = name
    return [o]
