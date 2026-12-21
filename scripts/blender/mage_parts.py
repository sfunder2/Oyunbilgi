"""Büyücü (mage): long robe, bell sleeves, cowl with a bronze mask, grimoire and staff.

Gear mapping for the current runtime: weapon_*_hand.r = staff, weapon_*_hand.l = focus orb,
armor_ward/guard = mantle sets, charm_* = amulet.
"""
import math
from forge_kit import P, PI, loft, tube, block, ellipsoid, finish, displace, join, shell, region_copy
from hero_parts import J, lerp, ring


def robe(M, body):
    out = []
    top = region_copy("Robe torso", body, lambda x, up, f: .92 < up < 1.50 and abs(x) < (.17 if up > 1.36 else .2), .014, M["cloth"])
    out.append(finish(top, solidify=.007, offset=1))
    out[-1]["skin"] = True
    out[-1]["bones"] = ["hips", "spine", "chest", "upperarm.r", "upperarm.l"]

    def folds(th):
        return 1 + .045 * math.sin(th * 9) + .02 * math.sin(th * 23)
    rings = [((0, .99, .0), .158, .114, None), ((0, .86, -.01), .19, .14, folds), ((0, .6, -.02), .25, .2, folds),
             ((0, .32, -.03), .3, .25, folds), ((0, .07, -.04), .34, .29, folds)]
    for name, arc, bones in (("Robe skirt back", (PI * .5, PI * 1.5), ["hips", "thigh.r", "thigh.l"]),
                             ("Robe skirt left", (PI * .06, PI * .52), ["hips", "thigh.l"]),
                             ("Robe skirt right", (-PI * .52, -PI * .06), ["hips", "thigh.r"])):
        sk = loft(name, rings, n=14, material=M["cloth"], arc=arc)
        displace(sk, .007, .06)
        sk = finish(sk, subsurf=1, solidify=.007, offset=1)
        sk["bones"] = bones
        out.append(sk)
    # Under-robe visible in the front split.
    under = loft("Under robe", [((0, .95, .0), .15, .11, None), ((0, .5, .0), .17, .14, None), ((0, .1, .0), .2, .17, None)],
                 n=10, material=M["garment"], arc=(-PI * .2, PI * .2))
    under = finish(under, subsurf=1, solidify=.005, offset=1)
    under["bones"] = ["hips", "thigh.r", "thigh.l"]
    out.append(under)
    # Trim lines down the front edges.
    for k in (-1, 1):
        th = k * PI * .06
        pts = [(math.sin(th) * rx * 1.01, c[1], c[2] + math.cos(th) * rz * 1.01) for c, rx, rz, _ in rings]
        t = tube("Robe trim", pts, [.007] * len(pts), 6, M["bronze"], flat=.5)
        t = finish(t, subsurf=1)
        t["bones"] = ["hips", "thigh.l" if k > 0 else "thigh.r"]
        out.append(t)
    sash = ring("Sash", (0, 1.0, .004), .16, .118, .05, .008, M["leather"])
    sash["bone"] = "spine"
    out.append(sash)
    knot = ellipsoid("Sash knot", (.07, .99, .118), (.03, .028, .016), M["leather"], 10, 6)
    knot["bone"] = "spine"
    out.append(knot)
    tail = tube("Sash tail", [(.07, .98, .12), (.08, .86, .13), (.075, .74, .13)], [.018, .016, .012], 8, M["leather"], flat=.3)
    tail = finish(tail, subsurf=1)
    tail["bones"] = ["hips", "thigh.l"]
    out.append(tail)
    # Grimoire on the right hip with a bronze clasp.
    book = block("Grimoire", (-.17, .9, .05), (.05, .15, .11), M["leather"], rot=(0, 0, 10))
    out.append(finish(book, bevel=.006, bevel_segments=2))
    out[-1]["bone"] = "hips"
    pages = block("Pages", (-.168, .9, .05), (.044, .135, .1), M["bone"], rot=(0, 0, 10))
    out.append(finish(pages, bevel=.002))
    out[-1]["bone"] = "hips"
    clasp = block("Clasp", (-.198, .9, .05), (.008, .04, .03), M["bronze"], rot=(0, 0, 10))
    out.append(finish(clasp, bevel=.002))
    out[-1]["bone"] = "hips"
    return out


def sleeves(M):
    out = []
    for k, s in ((-1, "r"), (1, "l")):
        ua, lo, ha = J["upperarm." + s], J["lowerarm." + s], J["hand." + s]
        upper = loft("Sleeve upper", [(lerp(ua, lo, t), .058 + .004 * t, .056 + .004 * t, None) for t in (.1, .55, 1.0)],
                     n=14, material=M["cloth"], cap_start=False, cap_end=False)
        upper = finish(upper, solidify=.005, offset=1, subsurf=1)
        upper["bones"] = ["upperarm." + s, "lowerarm." + s]
        out.append(upper)
        # Bell sleeve: flares below the elbow and drops toward the wrist.
        def hang(th):
            return 1 + .25 * max(0, -math.cos(th - PI))
        bell = loft("Bell sleeve", [(lerp(lo, ha, 0), .06, .06, None), (lerp(lo, ha, .55), .085, .08, None),
                                    ((ha[0], ha[1] - .02, ha[2]), .11, .1, None)], n=16, material=M["cloth"], cap_start=False, cap_end=False)
        displace(bell, .005, .03)
        bell = finish(bell, solidify=.006, offset=1, subsurf=1)
        bell["bone"] = "lowerarm." + s
        out.append(bell)
        cuff = ring("Sleeve cuff", (ha[0], ha[1] - .025, ha[2]), .112, .102, .022, .005, M["bronze"])
        cuff["bone"] = "lowerarm." + s
        out.append(cuff)
        hand = ellipsoid("Hand wrap", (ha[0] + k * .012, ha[1] - .045, ha[2] + .012), (.034, .05, .03), M["garment"], 12, 8)
        hand["bone"] = "hand." + s
        out.append(hand)
        sh = J["shin." + s]
        shoe = loft("Shoe", [((sh[0], .1, .0), .045, .05, None), ((sh[0], .07, .04), .048, .075, None),
                             ((sh[0], .05, .1), .04, .07, None), ((sh[0], .04, .16), .018, .025, None)], n=14, material=M["leather"], cap_start=False)
        shoe = finish(shoe, subsurf=1)
        shoe["bone"] = "foot." + s
        out.append(shoe)
    return out


def cowl(M):
    """Deep cowl with a pointed top, bronze half-mask and glowing eyes; rune mantle."""
    def peak(th):
        return 1 + .14 * max(0, -math.cos(th)) ** 2
    hood = loft("Hood", [
        ((0, 1.48, -.03), .15, .13, None), ((0, 1.57, -.025), .125, .128, peak), ((0, 1.67, -.025), .12, .13, peak),
        ((0, 1.77, -.05), .1, .11, peak), ((0, 1.86, -.1), .055, .06, None), ((0, 1.93, -.17), .002, .002, None)],
        n=22, material=M["cloth"], arc=(PI * .28, PI * 1.72))
    displace(hood, .006, .05)
    hood = finish(hood, subsurf=2, solidify=.012, offset=1)
    mask = shell("Mask", (0, 1.64, .03), (.082, .075, .075), M["bronze"], cut=-.05, tilt=(90, 0, 0), thickness=.006)
    mask["bone"] = "head"
    eyes = join("Eyes", [ellipsoid("Eye", (k * .03, 1.665, .109), (.014, .005, .005), M["void"], 8, 4) for k in (-1, 1)])
    eyes["bone"] = "head"
    gem = ellipsoid("Brow gem", (0, 1.70, .1), (.012, .016, .008), M["void"], 8, 6)
    gem["bone"] = "head"
    mantle = loft("Mantle", [((0, 1.5, -.02), .15, .115, None), ((0, 1.44, -.025), .24, .155, None), ((0, 1.33, -.03), .28, .18, None)],
                  n=28, material=M["dark"], arc=(PI * .2, PI * 1.8))
    mantle = finish(mantle, subsurf=1, solidify=.01, offset=1)
    mantle["skin"] = True
    runes = []
    for i in range(7):
        th = PI * .32 + i * (PI * 1.36) / 6
        up = 1.36
        runes.append(ellipsoid("Rune", (math.sin(th) * .282, up, math.cos(th) * .182 - .03), (.012, .012, .006), M["soul"], 6, 4))
    rune = join("Mantle runes", runes)
    rune["bone"] = "chest"
    amulet_chain = tube("Amulet chain", [(-.07, 1.47, .08), (0, 1.36, .13), (.07, 1.47, .08)], [.004] * 3, 6, M["bronze"])
    amulet_chain = finish(amulet_chain, subsurf=1)
    amulet_chain["bone"] = "chest"
    return [hood, mask, eyes, gem, mantle, rune, amulet_chain]


def staff(M, variant, wood, crystal, cage, length):
    hx, hy, hz = J["hand.r"]
    # Held upright through the fist; top above the head.
    bot, top = (hx, hy - .55, hz + .02), (hx, hy - .55 + length, hz + .02)
    shaft = tube(variant + " shaft", [bot, ((bot[0] + top[0]) / 2, (bot[1] + top[1]) / 2, hz + .03), top], [.016, .014, .013], 10, M[wood])
    displace(shaft, .002, .015)
    parts = [finish(shaft, subsurf=1)]
    for t in (.3, .62):
        y = bot[1] + (top[1] - bot[1]) * t
        parts.append(ring("band", (hx, y, hz + .025), .018, .018, .03, .004, M[cage], n=12))
    head_y = top[1] + .07
    parts.append(ellipsoid("crystal", (hx, head_y, hz + .02), (.03, .06, .03), M[crystal], 8, 6))
    prongs = []
    for i in range(4):
        a = i * PI / 2
        prongs.append(tube("prong", [(hx, top[1], hz + .02), (hx + math.cos(a) * .045, head_y - .02, hz + .02 + math.sin(a) * .045),
                                     (hx + math.cos(a) * .022, head_y + .07, hz + .02 + math.sin(a) * .022)], [.006, .005, .002], 6, M[cage]))
    parts += [finish(p, subsurf=1) for p in prongs]
    o = join(variant + "_hand.r", parts)
    o["bone"], o["gear"] = "hand.r", variant
    return o


def focus(M, variant, crystal, cage, r):
    hx, hy, hz = J["hand.l"]
    c = (hx + .01, hy - .05, hz + .11)
    orb = ellipsoid("orb", c, (r, r, r), M[crystal], 14, 8)
    hoop = ring("hoop", c, r * 1.35, r * 1.35, .008, .004, M[cage], n=20)
    o = join(variant + "_hand.l", [orb, hoop])
    o["bone"], o["gear"] = "hand.l", variant
    return o


def gear(M, body):
    out = []
    for variant, wood, crystal, cage, length, r in (("weapon_iron", "wood", "soul", "bronze", 1.55, .03),
                                                     ("weapon_ember", "dark", "ember", "bronze", 1.62, .036),
                                                     ("weapon_void", "dark", "void", "edge", 1.7, .042)):
        out.append(staff(M, variant, wood, crystal, cage, length))
        out.append(focus(M, variant, crystal, cage, r))
    for name, metal, accent, large in (("armor_ward", "steel", "bronze", False), ("armor_guard", "dark", "void", True)):
        for k, s in ((-1, "r"), (1, "l")):
            a = J["upperarm." + s]
            parts = [shell("mantle plate", (a[0] + k * .02, a[1] + .06, -.004), (.095 if large else .085, .06, .09), M[metal], cut=-.1, tilt=(0, 0, -k * 22), thickness=.007)]
            if large:
                parts.append(ellipsoid("rune stone", (a[0] + k * .07, a[1] + .1, .04), (.016, .022, .01), M[accent], 8, 6))
            o = join(name + "_upperarm." + s, parts)
            o["bone"], o["gear"] = "upperarm." + s, name
            out.append(o)
        collar = shell("collar", (0, 1.43, -.03), (.2 if large else .17, .1, .15), M[metal], cut=.1, thickness=.007)
        gem = ellipsoid("gem", (0, 1.37, .16), (.024, .032, .014), M[accent], 8, 6)
        o = join(name + "_chest", [collar, gem])
        o["bone"], o["gear"] = "chest", name
        out.append(o)
    for name, mat in (("charm_soul", "soul"), ("charm_night", "void")):
        disc = ellipsoid("amulet", (0, 1.33, .138), (.03, .036, .01), M["bronze"], 12, 6)
        core = ellipsoid("core", (0, 1.33, .148), (.018, .024, .008), M[mat], 10, 6)
        o = join(name + "_spine", [disc, core])
        o["bone"], o["gear"] = "spine", name
        out.append(o)
    return out
