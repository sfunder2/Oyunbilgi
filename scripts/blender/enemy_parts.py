"""Sürü düşmanları: Hortlak (koşucu), Gulyabani (dev), Cazı (büyücü), Kor Ceset (patlayan).

Original geometry on the shared 18-joint skeleton. Every enemy has its own joint table, so the
silhouettes differ from the isometric camera: low and long, wide and tall, robed, round and glowing.
Clip names are the ones Skeleton.cs already plays (forge_poses.ENEMY_CLIPS).
"""
import math
from forge_kit import (PI, loft, tube, block, ellipsoid, skin_body, finish, displace,
                       add_mod, bake_modifiers, shell)
import hero_parts as H


def joints(hips, spine, chest, head, shoulder, elbow, hand, hip_x, knee, foot, cape=None):
    J = {"root": (0, 0, 0), "hips": hips, "spine": spine, "chest": chest, "head": head,
         "cape": cape or (0, chest[1] + .15, chest[2] - .14)}
    for s, k in (("r", -1), ("l", 1)):
        J["upperarm." + s] = (k * shoulder[0], shoulder[1], shoulder[2])
        J["lowerarm." + s] = (k * elbow[0], elbow[1], elbow[2])
        J["hand." + s] = (k * hand[0], hand[1], hand[2])
        J["thigh." + s] = (k * hip_x, hips[1], hips[2])
        J["shin." + s] = (k * hip_x * knee[0], knee[1], knee[2])
        J["foot." + s] = (k * hip_x * foot[0], foot[1], foot[2])
    return J


def anatomy(J, mat, r, name="Body"):
    """Seamless skin-modifier body following a joint table; r holds the radii."""
    v, e, rad = [], [], []

    def add(p, q, parent=None):
        v.append(tuple(p)); rad.append(q if isinstance(q, tuple) else (q, q))
        if parent is not None:
            e.append((parent, len(v) - 1))
        return len(v) - 1

    pel = add(J["hips"], r["pelvis"])
    waist = add(H.lerp(J["spine"], J["chest"], .3), r["waist"], pel)
    ch = add(H.lerp(J["chest"], J["head"], .25), r["chest"], waist)
    nk = add(H.lerp(J["chest"], J["head"], .72), r["neck"], ch)
    hd = J["head"]
    h0 = add((0, hd[1] + .03, hd[2] + .02), r["head"], nk)
    add((0, hd[1] + .12, hd[2] + .02), r["head"] * .92, h0)
    for s, k in (("r", -1), ("l", 1)):
        sh = add(J["upperarm." + s], r["shoulder"], ch)
        ua = add(H.lerp(J["upperarm." + s], J["lowerarm." + s], .45), r["arm"], sh)
        el = add(J["lowerarm." + s], r["arm"] * .78, ua)
        fa = add(H.lerp(J["lowerarm." + s], J["hand." + s], .4), r["forearm"], el)
        wr = add(J["hand." + s], r["forearm"] * .66, fa)
        d = [b - a for a, b in zip(J["lowerarm." + s], J["hand." + s])]
        n = math.sqrt(sum(c * c for c in d))
        add([c + x / n * .07 for c, x in zip(J["hand." + s], d)], r["palm"], wr)
        th = add(H.lerp(J["thigh." + s], J["shin." + s], .3), r["thigh"], pel)
        kn = add(J["shin." + s], r["thigh"] * .66, th)
        cf = add(H.lerp(J["shin." + s], J["foot." + s], .35), r["calf"], kn)
        an = add(J["foot." + s], r["calf"] * .66, cf)
        f = J["foot." + s]
        add((f[0], .035, f[2] + .11), (r["calf"] * .8, .03), an)
    o = skin_body(name, v, e, rad, mat)
    add_mod(o, "SUBSURF", levels=1)
    bake_modifiers(o)
    return o


def rigid(o, bone):
    o["bone"] = bone
    return o


def claws(J, mat, length, width, count=3):
    out = []
    for s, k in (("r", -1), ("l", 1)):
        a, h = J["lowerarm." + s], J["hand." + s]
        d = [q - p for p, q in zip(a, h)]
        n = math.sqrt(sum(c * c for c in d))
        d = [c / n for c in d]
        base = [c + x * .08 for c, x in zip(h, d)]
        for i in range(count):
            off = (i - (count - 1) / 2) * width * 2.1
            p0 = (base[0], base[1], base[2] + off)
            p1 = (p0[0] + d[0] * length * .55 + k * .012, p0[1] + d[1] * length * .55, p0[2] + d[2] * length * .55 + off * .3)
            p2 = (p0[0] + d[0] * length - k * .02, p0[1] + d[1] * length, p0[2] + d[2] * length + .035)
            out.append(rigid(tube("claw", [p0, p1, p2], [width, width * .7, .002], 6, mat), "hand." + s))
    return out


def eyes(J, mat, dx, up, front, r):
    h = J["head"]
    return [rigid(ellipsoid("eye", (k * dx, h[1] + up, h[2] + front), (r, r * .75, r * .6), mat, 8, 6), "head") for k in (-1, 1)]


def jaw(J, M, w, up, front, teeth=6):
    h = J["head"]
    out = [rigid(ellipsoid("maw", (0, h[1] + up, h[2] + front), (w, w * .55, w * .5), M["black"], 10, 6), "head")]
    for i in range(teeth):
        x = (i - (teeth - 1) / 2) * w * 1.7 / teeth
        z = h[2] + front + w * .42 * math.sqrt(max(0, 1 - (x / w) ** 2))
        out.append(rigid(tube("tooth", [(x, h[1] + up + w * .5, z), (x, h[1] + up + w * .05, z + .004)], [.008, .001], 5, M["bone"]), "head"))
        out.append(rigid(tube("tooth", [(x + .004, h[1] + up - w * .5, z - .004), (x + .004, h[1] + up - w * .08, z)], [.007, .001], 5, M["bone"]), "head"))
    return out


def rags(J, mat, rx, rz, length, bones=("hips", "thigh.r", "thigh.l"), arcs=((-.45, .45), (.62, 1.38)), tatter=.18):
    out = []
    y = J["hips"][1] + .07
    z = J["hips"][2]
    for i, (a0, a1) in enumerate(arcs):
        def cut(th, i=i):
            return 1 + .06 * math.sin(th * 8 + i)
        rings = [((0, y, z), rx, rz, None), ((0, y - length * .5, z), rx * 1.12, rz * 1.14, cut), ((0, y - length, z), rx * 1.2, rz * 1.25, cut)]
        o = loft("Rag", rings, n=12, material=mat, arc=(a0 * PI, a1 * PI))
        # Torn hem: pull alternating bottom vertices up.
        verts = o.data.vertices
        for j in range(12):
            verts[24 + j].co.z += tatter * length * ((j * 7) % 5) / 4
        o = finish(o, subsurf=1, solidify=.008, offset=1)
        o["bones"] = list(bones)
        out.append(o)
    return out


# ---------------- Hortlak: low, long-armed sprinter ----------------

HORTLAK = joints((0, .74, -.06), (0, .83, -.03), (0, 1.0, .10), (0, 1.12, .34), (.20, 1.08, .14), (.33, .80, .20), (.33, .50, .38),
                 .11, (1.35, .42, .10), (1.25, .09, -.08))


def hortlak(M):
    J = HORTLAK
    body = anatomy(J, M["flesh"], dict(pelvis=(.095, .08), waist=(.075, .068), chest=(.135, .115), neck=.05, head=.078,
                                       shoulder=.06, arm=.044, forearm=.043, palm=(.036, .026), thigh=.066, calf=.044))
    out = [body]
    # Exposed spine ridge: reads from above as a row of pale spikes.
    pts = [(0, .84, -.15), (0, .95, -.11), (0, 1.06, -.04), (0, 1.15, .04), (0, 1.18, .13)]
    for i, p in enumerate(pts):
        h = .10 + .03 * math.sin(i / 4 * PI)
        out.append(rigid(tube("spine spike", [p, (0, p[1] + h * .7, p[2] - h * .35), (0, p[1] + h, p[2] - h * .85)], [.026, .017, .002], 7, M["bone"]),
                         "spine" if i < 2 else "chest"))
    for k in (-1, 1):
        for i in range(3):
            y = .93 + i * .055
            out.append(rigid(tube("rib", [(k * .02, y + .03, -.07 + i * .05), (k * .12, y + .02, .02 + i * .045), (k * .115, y - .03, .12 + i * .03)],
                                  [.013, .013, .005], 6, M["bone"]), "chest"))
    h = J["head"]
    snout = ellipsoid("snout", (0, h[1] + .03, h[2] + .09), (.058, .046, .065), M["flesh"], 12, 8)
    out.append(rigid(snout, "head"))
    out += eyes(J, M["ember"], .042, .085, .088, .017)
    out += jaw(J, M, .055, -.012, .10)
    for k in (-1, 1):
        out.append(rigid(tube("ear", [(k * .07, h[1] + .09, h[2]), (k * .13, h[1] + .15, h[2] - .05), (k * .165, h[1] + .20, h[2] - .13)], [.028, .02, .003], 7, M["flesh"], flat=.4), "head"))
    out += claws(J, M["bone"], .17, .013)
    out += rags(J, M["cloth"], .135, .115, .26)
    return J, out


# ---------------- Gulyabani: broad, tusked giant with a spiked club ----------------

GULYABANI = joints((0, .92, 0), (0, 1.06, .01), (0, 1.36, .03), (0, 1.66, .15), (.40, 1.52, .04), (.56, 1.17, .04), (.58, .82, .14),
                   .17, (1.12, .50, .04), (1.15, .10, 0))


def gulyabani(M):
    J = GULYABANI
    body = anatomy(J, M["flesh"], dict(pelvis=(.21, .17), waist=(.25, .21), chest=(.27, .20), neck=.12, head=.105,
                                       shoulder=.155, arm=.115, forearm=.105, palm=(.085, .062), thigh=.14, calf=.10))
    out = [body]
    belly = ellipsoid("belly", (0, 1.08, .10), (.26, .23, .20), M["flesh"], 18, 12)
    belly["bones"] = ["spine", "chest", "hips"]
    out.append(belly)
    # Matted fur mantle over shoulders and back.
    for i in range(26):
        a = PI * (.42 + 1.16 * i / 25)
        for row in range(2):
            rx, rz = .36 - row * .05, .23 - row * .03
            x, z = math.sin(a) * rx, math.cos(a) * rz
            y = 1.62 - row * .10 - .05 * abs(math.sin(a * 3))
            tuft = tube("fur", [(x * .72, y + .05, z * .72), (x * 1.05, y - .04, z * 1.1), (x * 1.12, y - .21, z * 1.24)], [.055, .048, .004], 5, M["fur"], flat=.55)
            tuft["bones"] = ["chest", "upperarm.r", "upperarm.l"]
            out.append(tuft)
    h = J["head"]
    out.append(rigid(ellipsoid("brow", (0, h[1] + .115, h[2] + .085), (.10, .03, .045), M["flesh"], 12, 6), "head"))
    out.append(rigid(ellipsoid("muzzle", (0, h[1] + .01, h[2] + .08), (.09, .06, .07), M["flesh"], 12, 8), "head"))
    out += eyes(J, M["ember"], .046, .085, .112, .018)
    out += jaw(J, M, .062, -.005, .115, 5)
    for k in (-1, 1):
        out.append(rigid(tube("tusk", [(k * .06, h[1] - .03, h[2] + .12), (k * .085, h[1] + .02, h[2] + .175), (k * .08, h[1] + .10, h[2] + .185)], [.021, .017, .002], 8, M["bone"]), "head"))
        out.append(rigid(tube("horn", [(k * .08, h[1] + .15, h[2]), (k * .20, h[1] + .20, h[2] - .01), (k * .28, h[1] + .30, h[2] + .04), (k * .27, h[1] + .41, h[2] + .12)],
                              [.045, .038, .024, .002], 9, M["horn"]), "head"))
        side = "l" if k > 0 else "r"
        a = J["lowerarm." + side]
        b = J["hand." + side]
        for t in (.35, .7):
            c = H.lerp(a, b, t)
            band = loft("bracer", [((c[0], c[1] + .035, c[2]), .108 - t * .03, .108 - t * .03, None), ((c[0], c[1] - .035, c[2]), .102 - t * .03, .102 - t * .03, None)], n=14, material=M["dark"], cap_start=False, cap_end=False)
            out.append(rigid(finish(band, solidify=.014, offset=1), "lowerarm." + side))
    # Iron-bound tree-trunk club, spikes all round.
    hx, hy, hz = J["hand.r"]
    club = tube("club", [(hx, hy + .16, hz - .06), (hx, hy - .02, hz + .12), (hx, hy - .20, hz + .42), (hx, hy - .34, hz + .72), (hx, hy - .38, hz + .82)],
                [.035, .038, .075, .125, .085], 10, M["wood"])
    displace(club, .02, .07)
    out.append(rigid(finish(club, subsurf=1), "hand.r"))
    for t, rr in ((.35, .095), (.72, .132)):
        y, z = hy - .20 - .14 * t, hz + .42 + .30 * t
        for i in range(7):
            a = i / 7 * 2 * PI + t
            # Spikes perpendicular to the club axis (roughly +front, -up).
            dx, dy, dz = math.cos(a), math.sin(a) * .9, math.sin(a) * .42
            out.append(rigid(tube("spike", [(hx + dx * rr * .6, y + dy * rr * .6, z + dz * rr * .6), (hx + dx * (rr + .10), y + dy * (rr + .10), z + dz * (rr + .10))], [.024, .002], 6, M["steel"]), "hand.r"))
    belt = loft("belt", [((0, .98, .03), .262, .222, None), ((0, .90, .015), .25, .21, None)], n=22, material=M["leather"], cap_start=False, cap_end=False)
    out.append(rigid(finish(belt, solidify=.02, offset=1), "hips"))
    skull = ellipsoid("belt skull", (0, .93, .255), (.06, .065, .04), M["bone"], 12, 8)
    out.append(rigid(skull, "hips"))
    for k in (-1, 1):
        out.append(rigid(ellipsoid("socket", (k * .022, .938, .288), (.016, .018, .012), M["black"], 8, 5), "hips"))
    out += rags(J, M["leather"], .25, .21, .40)
    return J, out


# ---------------- Cazı: antlered witch, casts from range ----------------

def cazi(M):
    import mage_parts as G
    J = H.J
    body = H.body(M, bulk=.86)[0]
    out = [body] + G.robe(M, body) + G.sleeves(M) + G.cowl(M)
    h = J["head"]
    # Bone mask with a long beak, inside and in front of the cowl.
    out.append(rigid(ellipsoid("mask", (0, h[1] + .085, .075), (.075, .098, .06), M["bone"], 14, 10), "head"))
    out.append(rigid(tube("beak", [(0, h[1] + .07, .11), (0, h[1] + .03, .20), (0, h[1] - .045, .27)], [.034, .022, .002], 8, M["bone"]), "head"))
    out += [rigid(ellipsoid("eye", (k * .032, h[1] + .105, .127), (.017, .02, .01), M["toxic"], 8, 6), "head") for k in (-1, 1)]
    for k in (-1, 1):
        base = (k * .06, h[1] + .22, -.01)
        tip = [(k * .20, h[1] + .40, -.04), (k * .27, h[1] + .60, .02)]
        out.append(rigid(tube("antler", [base, (k * .12, h[1] + .32, -.04)] + tip, [.022, .019, .014, .002], 7, M["horn"]), "head"))
        out.append(rigid(tube("tine", [(k * .15, h[1] + .35, -.04), (k * .13, h[1] + .49, .03)], [.013, .002], 6, M["horn"]), "head"))
        out.append(rigid(tube("tine", [(k * .21, h[1] + .43, -.03), (k * .33, h[1] + .47, .03)], [.012, .002], 6, M["horn"]), "head"))
    # Crooked staff with a caged toxic flame.
    hx, hy, hz = J["hand.r"]
    shaft = tube("staff", [(hx, hy - .62, hz + .03), (hx + .02, hy - .1, hz + .05), (hx - .02, hy + .45, hz + .02), (hx + .015, hy + .72, hz + .05), (hx + .09, hy + .88, hz + .05), (hx + .08, hy + .99, hz + .04), (hx, hy + 1.0, hz + .04)],
                 [.017, .018, .018, .017, .016, .012, .003], 8, M["wood"])
    displace(shaft, .008, .04)
    out.append(rigid(finish(shaft, subsurf=1), "hand.r"))
    out.append(rigid(ellipsoid("flame", (hx + .0, hy + .86, hz + .05), (.058, .078, .058), M["toxic"], 12, 8), "hand.r"))
    # Hanging charms on the back: visible from the high camera.
    for i in range(5):
        x = (i - 2) * .07
        out.append(rigid(ellipsoid("bead", (x, 1.36 - .05 * abs(i - 2), -.155), (.02, .03, .015), M["bone"], 8, 6), "chest"))
    return J, out


# ---------------- Kor Ceset: swollen body splitting over embers ----------------

KOR = joints((0, .60, 0), (0, .70, 0), (0, .98, .02), (0, 1.30, .08), (.33, 1.16, .02), (.47, .92, .04), (.50, .68, .12),
             .15, (1.15, .34, .03), (1.2, .08, 0))


def kor_ceset(M):
    J = KOR
    body = anatomy(J, M["flesh"], dict(pelvis=(.18, .16), waist=(.22, .19), chest=(.22, .18), neck=.08, head=.085,
                                       shoulder=.085, arm=.06, forearm=.055, palm=(.048, .036), thigh=.092, calf=.062))
    out = [body]
    core = ellipsoid("core", (0, .93, .05), (.33, .33, .30), M["ember"], 22, 14)
    core["bones"] = ["spine", "chest"]
    out.append(core)
    # Charred hide plates leave glowing cracks between them.
    rows = ((-42, 6), (-8, 8), (26, 8), (58, 6))
    for r, (lat, n) in enumerate(rows):
        for i in range(n):
            lon = 360 / n * (i + .5 * (r % 2))
            la, lo = math.radians(lat), math.radians(lon)
            d = (math.cos(la) * math.sin(lo), math.sin(la), math.cos(la) * math.cos(lo))
            c = (d[0] * .325, .93 + d[1] * .325, .05 + d[2] * .295)
            u = (math.cos(lo), 0, -math.sin(lo))
            w = (-math.sin(la) * math.sin(lo), math.cos(la), -math.sin(la) * math.cos(lo))
            width = PI * .33 * math.cos(la) / n * (1.0 + .10 * math.sin(i * 2.4 + r))
            pts = []
            for j in range(7):
                a = j / 7 * 2 * PI + i * .9
                q = .93 + .13 * math.sin(j * 5.1 + i * 1.7 + r)
                off = (math.cos(a) * width * q, math.sin(a) * .104 * q)
                p = [c[m] + u[m] * off[0] + w[m] * off[1] for m in range(3)]
                rel = [p[0] / .33, (p[1] - .93) / .33, (p[2] - .05) / .30]
                ln = math.sqrt(sum(x * x for x in rel))
                pts.append((rel[0] / ln * .345, .93 + rel[1] / ln * .345, .05 + rel[2] / ln * .315))
            from forge_kit import P, mesh_object, fix_normals
            mid = [sum(p[m] for p in pts) / 7 for m in range(3)]
            mid = [mid[0] + d[0] * .02, mid[1] + d[1] * .02, mid[2] + d[2] * .02]
            verts = [P(*p) for p in pts] + [P(*mid)]
            plate = mesh_object("plate", verts, [(j, (j + 1) % 7, 7) for j in range(7)], M["char"])
            fix_normals(plate)
            plate = finish(plate, solidify=.03, offset=0, smooth=False)
            plate["bones"] = ["spine", "chest"]
            out.append(plate)
    h = J["head"]
    out += eyes(J, M["ember"], .038, .07, .088, .02)
    out.append(rigid(ellipsoid("mouth", (0, h[1] - .005, h[2] + .085), (.045, .03, .025), M["ember"], 10, 6), "head"))
    for i in range(5):
        a = (i - 2) * .55
        out.append(rigid(tube("ember horn", [(math.sin(a) * .06, h[1] + .15, h[2] - .01), (math.sin(a) * .13, h[1] + .24 + .03 * math.cos(a), h[2] - .05)], [.024, .002], 6, M["char"]), "head"))
    for k, s in ((-1, "r"), (1, "l")):
        out.append(rigid(ellipsoid("glow fist", (J["hand." + s][0], J["hand." + s][1] - .06, J["hand." + s][2] + .02), (.05, .055, .05), M["ember"], 10, 7), "hand." + s))
    out += rags(J, M["cloth"], .26, .235, .22, tatter=.35)
    return J, out


BUILDERS = {"hortlak": hortlak, "gulyabani": gulyabani, "cazi": cazi, "kor-ceset": kor_ceset}
PALETTES = {
    "hortlak": {"flesh": ((.26, .30, .25), 0, .55, None), "cloth": ((.10, .035, .03), 0, .9, None)},
    "gulyabani": {"flesh": ((.20, .125, .095), 0, .6, None), "fur": ((.05, .035, .028), 0, .9, None), "horn": ((.20, .15, .10), 0, .5, None)},
    "cazi": {"cloth": ((.022, .055, .036), 0, .9, None), "garment": ((.03, .03, .025), 0, .9, None), "horn": ((.30, .24, .16), 0, .6, None),
             "toxic": ((.25, .9, .12), 0, .3, (.5, 2.6, .25))},
    "kor-ceset": {"flesh": ((.10, .055, .045), 0, .75, None), "char": ((.035, .026, .024), 0, .85, None), "cloth": ((.05, .035, .03), 0, .9, None),
                  "ember": ((.9, .25, .04), 0, .4, (1.9, .42, .04))},
}
