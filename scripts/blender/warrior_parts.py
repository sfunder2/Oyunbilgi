"""Savaşçı (warrior): plate armour over mail, great helm, tabard, longsword and shield.

Same joint table, clip names and gear node prefixes as the hunter, so the model
can be loaded by the current runtime for testing. Gear mapping:
  weapon_*_hand.r = longsword, weapon_*_hand.l = shield (iron / ember / void),
  armor_ward/guard = extra plate sets, charm_* = belt token.
"""
import math
from mathutils import Vector
from forge_kit import P, PI, loft, tube, block, ellipsoid, finish, displace, join, shell, region_copy, mesh_object, fix_normals
from hero_parts import J, lerp, ring


def armour(M, body):
    out = []
    # Fitted cuirass from the anatomical torso, plus overlapping fauld lames.
    cuirass = region_copy("Cuirass", body, lambda x, up, f: 1.08 < up < 1.50 and abs(x) < (.17 if up > 1.38 else .2), .03, M["steel"])
    out.append(finish(cuirass, solidify=.01, offset=1, bevel=.004))
    out[-1]["bone"] = "chest"
    ridge = tube("Cuirass ridge", [(0, 1.46, .13), (0, 1.33, .158), (0, 1.16, .138)], [.009, .011, .008], 8, M["steel"], flat=.6)
    out.append(finish(ridge, subsurf=1))
    out[-1]["bone"] = "chest"
    for i, up in enumerate((1.07, 1.02, .97)):
        lame = loft("Fauld", [((0, up + .03, .0), .17 + i * .01, .125 + i * .008, None), ((0, up - .025, .0), .18 + i * .012, .132 + i * .008, None)],
                    n=28, material=M["steel"], cap_start=False, cap_end=False)
        out.append(finish(lame, solidify=.006, offset=1, bevel=.002))
        out[-1]["bone"] = "spine" if i == 0 else "hips"
    gorget = loft("Gorget", [((0, 1.46, -.005), .14, .11, None), ((0, 1.53, -.01), .085, .08, None)], n=24, material=M["dark"], cap_start=False, cap_end=False)
    out.append(finish(gorget, solidify=.008, offset=1, subsurf=1))
    out[-1]["bone"] = "chest"
    for k, s in ((-1, "r"), (1, "l")):
        a = J["upperarm." + s]
        for i in range(3):
            pl = shell("Pauldron", (a[0] + k * (.01 + i * .016), a[1] + .03 - i * .042, -.004), (.10 - i * .01, .08, .095 - i * .008),
                       M["steel"], cut=-.15, tilt=(0, 0, -k * (20 + i * 8)), thickness=.008)
            pl["bone"] = "upperarm." + s
            out.append(pl)
        trim = tube("Pauldron trim", [(a[0] - k * .02, a[1] + .1, .08), (a[0] + k * .07, a[1] + .085, .07), (a[0] + k * .12, a[1] + .03, .0)], [.007] * 3, 6, M["bronze"])
        out.append(finish(trim, subsurf=1))
        out[-1]["bone"] = "upperarm." + s
        ua, lo, ha = J["upperarm." + s], J["lowerarm." + s], J["hand." + s]
        rere = loft("Rerebrace", [(lerp(ua, lo, t), .056, .055, None) for t in (.3, .85)], n=14, material=M["steel"], cap_start=False, cap_end=False)
        out.append(finish(rere, solidify=.006, offset=1, subsurf=1))
        out[-1]["bone"] = "upperarm." + s
        couter = shell("Couter", (lo[0], lo[1], lo[2] - .03), (.05, .05, .045), M["steel"], cut=-.2, tilt=(-80, 0, 0), thickness=.007)
        couter["bone"] = "lowerarm." + s
        out.append(couter)
        vam = loft("Vambrace", [(lerp(lo, ha, t), .05 - .008 * t, .048 - .008 * t, None) for t in (.12, .5, .92)], n=14, material=M["steel"], cap_start=False, cap_end=False)
        out.append(finish(vam, solidify=.006, offset=1, subsurf=1))
        out[-1]["bone"] = "lowerarm." + s
        gaunt = ellipsoid("Gauntlet", (ha[0] + k * .012, ha[1] - .04, ha[2] + .012), (.04, .055, .036), M["dark"], 14, 8)
        gaunt["bone"] = "hand." + s
        out.append(gaunt)
        th, sh = J["thigh." + s], J["shin." + s]
        cuisse = loft("Cuisse", [((th[0] * 1.03, up, .01), .082 - .01 * i, .084 - .01 * i, None) for i, up in enumerate((.82, .68, .54))], n=16,
                      material=M["steel"], cap_start=False, cap_end=False, arc=(-PI * .55, PI * .55))
        out.append(finish(cuisse, solidify=.007, offset=1, subsurf=1))
        out[-1]["bone"] = "thigh." + s
        knee = shell("Poleyn", (sh[0], .50, .04), (.058, .07, .05), M["steel"], cut=-.2, tilt=(80, 0, 0), thickness=.008)
        knee["bone"] = "shin." + s
        out.append(knee)
        greave = loft("Greave", [((sh[0], .45, .01), .062, .066, None), ((sh[0], .30, .0), .064, .066, None), ((sh[0], .12, .01), .05, .056, None)],
                      n=16, material=M["steel"], cap_start=False, cap_end=False)
        out.append(finish(greave, solidify=.007, offset=1, subsurf=1))
        out[-1]["bone"] = "shin." + s
        sab = loft("Sabaton", [((sh[0], .13, .0), .052, .056, None), ((sh[0], .085, .035), .055, .075, None), ((sh[0], .06, .08), .05, .085, None),
                               ((sh[0], .045, .13), .042, .06, None), ((sh[0], .038, .17), .02, .02, None)], n=16, material=M["dark"], cap_start=False)
        out.append(finish(sab, subsurf=1, bevel=.002))
        out[-1]["bone"] = "foot." + s
        sole = ellipsoid("Sole", (sh[0], .016, .07), (.054, .016, .135), M["black"], 16, 6)
        sole["bone"] = "foot." + s
        out.append(sole)
    return out


def helm(M):
    """Great helm with a visor slit, cheek guards and a crest."""
    out = []
    dome = loft("Helm", [
        ((0, 1.52, .0), .098, .108, None), ((0, 1.60, .006), .106, .116, None), ((0, 1.69, .004), .106, .114, None),
        ((0, 1.76, -.004), .088, .096, None), ((0, 1.80, -.01), .045, .05, None), ((0, 1.815, -.012), .002, .002, None)],
        n=24, material=M["steel"], cap_start=False)
    out.append(finish(dome, subsurf=1, solidify=.006, offset=1))
    slit = block("Visor slit", (0, 1.665, .118), (.13, .016, .02), M["black"])
    out.append(finish(slit, bevel=.004))
    for k in (-1, 1):
        eye = ellipsoid("Eye", (k * .03, 1.665, .124), (.012, .004, .004), M["ember"], 8, 4)
        out.append(eye)
        for i in range(3):
            hole = ellipsoid("Breath hole", (k * (.02 + i * .016), 1.59, .121 - i * .004), (.005, .005, .004), M["black"], 6, 4)
            out.append(hole)
    band = loft("Helm band", [((0, 1.625, .005), .112, .122, None), ((0, 1.64, .005), .112, .122, None)], n=24, material=M["bronze"], cap_start=False, cap_end=False)
    out.append(finish(band, solidify=.004, offset=1))
    crest = tube("Crest", [(0, 1.79, .07), (0, 1.84, .0), (0, 1.83, -.08), (0, 1.76, -.14)], [.012, .02, .018, .008], 8, M["cloth"], flat=2.4)
    displace(crest, .004, .02)
    out.append(finish(crest, subsurf=1))
    for o in out:
        o["bone"] = "head"
    return out


def tabard(M):
    out = []
    for name, front, sign in (("Tabard front", .13, 1), ("Tabard back", -.13, -1)):
        verts, faces = [], []
        rows, cols = 6, 6
        for j in range(rows + 1):
            t = j / rows
            up = 1.0 - .48 * t
            w = .085 + .02 * t
            for i in range(cols + 1):
                u = i / cols * 2 - 1
                hem = .025 * math.cos(u * PI) if j == rows else 0
                verts.append(P(u * w, up + hem, front + sign * (.02 * t + .01 * math.cos(u * PI / 2))))
        for j in range(rows):
            for i in range(cols):
                a = j * (cols + 1) + i
                faces.append((a, a + 1, a + cols + 2, a + cols + 1))
        o = mesh_object(name, verts, faces, M["cloth"])
        fix_normals(o)
        displace(o, .004, .04)
        o = finish(o, subsurf=2, solidify=.006, offset=0)
        o["bones"] = ["hips", "thigh.r", "thigh.l"]
        out.append(o)
    emblem = ellipsoid("Emblem", (0, .86, .158), (.04, .05, .006), M["bronze"], 12, 6)
    emblem["bone"] = "hips"
    out.append(emblem)
    belt = ring("Belt", (0, .99, .004), .158, .118, .03, .012, M["leather"])
    belt["bone"] = "spine"
    out.append(belt)
    buckle = block("Buckle", (0, .99, .132), (.05, .044, .014), M["bronze"])
    out.append(finish(buckle, bevel=.005))
    out[-1]["bone"] = "spine"
    return out


def sword(M, variant, metal, accent, length):
    hx, hy, hz = J["hand.r"]
    z0 = hz + .09
    n = 12
    verts, faces = [], []
    w0 = .03
    for i in range(n + 1):
        t = i / n
        w = w0 * (1 - .35 * t) * (1 - max(0, t - .86) / .14 * .97)
        th = .007 * (1 - .5 * t) + .001
        zz = z0 + t * length
        for a, b in ((-1, 0), (0, 1), (1, 0), (0, -1)):
            verts.append(P(hx + a * w, hy + b * th, zz))
    for i in range(n):
        for j in range(4):
            a = i * 4 + j
            b = i * 4 + (j + 1) % 4
            faces.append((a, b, b + 4, a + 4))
    faces.append((3, 2, 1, 0))
    faces.append(tuple(n * 4 + j for j in range(4)))
    blade = mesh_object(variant + " blade", verts, faces, M[metal])
    fix_normals(blade)
    parts = [finish(blade, subsurf=1)]
    fuller = tube("fuller", [(hx, hy + .006, z0 + .03), (hx, hy + .005, z0 + length * .7)], [.006, .003], 6, M[accent], flat=.3)
    parts.append(finish(fuller, subsurf=1))
    guard = tube("guard", [(hx - .09, hy, z0 + .01), (hx, hy, z0), (hx + .09, hy, z0 + .01)], [.01, .014, .01], 8, M[accent])
    parts.append(finish(guard, subsurf=1))
    grip = tube("grip", [(hx, hy, hz - .1), (hx, hy, z0)], [.016, .017], 10, M["leather"])
    displace(grip, .0015, .008, kind='STUCCI')
    parts.append(finish(grip, subsurf=1))
    parts.append(ellipsoid("pommel", (hx, hy, hz - .115), (.022, .022, .02), M[accent], 10, 6))
    o = join(variant + "_hand.r", parts)
    o["bone"], o["gear"] = "hand.r", variant
    return o


def shield(M, variant, face, accent, boss_mat, size):
    """Heater shield on the left forearm, facing outward."""
    hx, hy, hz = J["hand.l"]
    lx, ly, lz = J["lowerarm.l"]
    cx, cy, cz = (hx + lx) / 2 + .075, (hy + ly) / 2 + .02, (hz + lz) / 2 + .01
    verts, faces = [], []
    rows, cols = 10, 10
    for j in range(rows + 1):
        t = j / rows
        half = size * .5 * (1 if t < .45 else math.cos((t - .45) / .55 * PI / 2) ** .8)
        for i in range(cols + 1):
            u = i / cols * 2 - 1
            curve = .05 * (1 - u * u) * size
            verts.append(P(cx + curve, cy + size * .62 - t * size * 1.2, cz + u * half))
    for j in range(rows):
        for i in range(cols):
            a = j * (cols + 1) + i
            faces.append((a, a + cols + 1, a + cols + 2, a + 1))
    sh = mesh_object(variant + " shield", verts, faces, M[face])
    fix_normals(sh)
    parts = [finish(sh, solidify=.018, offset=-1, bevel=.004, subsurf=1)]
    rim = [(cx + .052 * size * (1 - (i / cols * 2 - 1) ** 2) + .004, cy + size * .62, cz + (i / cols * 2 - 1) * size * .5) for i in range(cols + 1)]
    rim_side = []
    for j in range(rows + 1):
        t = j / rows
        half = size * .5 * (1 if t < .45 else math.cos((t - .45) / .55 * PI / 2) ** .8)
        rim_side.append((cx + .004, cy + size * .62 - t * size * 1.2, cz + half))
    edge = tube("rim", rim_side + [(p[0], p[1], cz - (p[2] - cz)) for p in rim_side[::-1]], [.008] * (2 * len(rim_side)), 6, M[accent])
    parts.append(finish(edge, subsurf=1))
    top = tube("rim top", rim, [.008] * len(rim), 6, M[accent])
    parts.append(finish(top, subsurf=1))
    boss = shell("boss", (cx + .055 * size, cy + .03, cz), (.045, .05, .045), M[boss_mat], cut=0, tilt=(0, 0, -90), thickness=.006)
    parts.append(boss)
    o = join(variant + "_hand.l", parts)
    # Turn the face 40 degrees toward the front so the device reads in the isometric camera.
    from mathutils import Matrix
    pivot = P(cx, cy, cz)
    o.data.transform(Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(-40), 4, 'Z') @ Matrix.Translation(-pivot))
    o["bone"], o["gear"] = "hand.l", variant
    return o


def gear(M, body):
    out = []
    for variant, metal, accent, face, length, size in (
            ("weapon_iron", "steel", "bronze", "leather", .78, .44),
            ("weapon_ember", "edge", "ember", "dark", .88, .48),
            ("weapon_void", "void", "soul", "dark", .96, .52)):
        out.append(sword(M, variant, metal, accent, length))
        out.append(shield(M, variant, face, accent, metal if metal != "void" else "dark", size))
    for name, metal, accent, large in (("armor_ward", "steel", "bronze", False), ("armor_guard", "dark", "soul", True)):
        for k, s in ((-1, "r"), (1, "l")):
            a = J["upperarm." + s]
            parts = [shell("plate", (a[0] + k * .03, a[1] + .07, -.004), (.11 if large else .1, .07, .1), M[metal], cut=-.1, tilt=(0, 0, -k * 18), thickness=.009)]
            spike = tube("spike", [(a[0] + k * .05, a[1] + .12, -.01), (a[0] + k * (.16 if large else .11), a[1] + (.24 if large else .17), -.03)], [.02, .002], 8, M[accent])
            parts.append(finish(spike, subsurf=1))
            o = join(name + "_upperarm." + s, parts)
            o["bone"], o["gear"] = "upperarm." + s, name
            out.append(o)
        plate = region_copy("plate", body, lambda x, up, f: f > .03 and 1.22 < up < 1.46 and abs(x) < .12, .05, M[metal])
        finish(plate, solidify=.008, offset=1, bevel=.003)
        gem = ellipsoid("gem", (0, 1.36, .165), (.028, .038, .016), M[accent], 8, 6)
        o = join(name + "_chest", [plate, gem])
        o["bone"], o["gear"] = "chest", name
        out.append(o)
    for name, mat in (("charm_soul", "soul"), ("charm_night", "void")):
        disc = ellipsoid("disc", (-.09, .955, .14), (.03, .038, .01), M["bronze"], 12, 6)
        core = ellipsoid("core", (-.09, .955, .15), (.018, .025, .009), M[mat], 10, 6)
        o = join(name + "_spine", [disc, core])
        o["bone"], o["gear"] = "spine", name
        out.append(o)
    return out
