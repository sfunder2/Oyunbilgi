#!/usr/bin/env python3
"""Seamless PBR ground textures for the Forge arenas (original, procedural).

  python scripts/generate-avci-ground.py   -> unity/.../Art/{grave,snow}-ground{,-normal}.png

grave-ground: sunken cobbles, soil, moss and fallen leaves. snow-ground: wind-packed snow over
the same cobbles with frozen patches. Albedo and normal come from one height field.
"""
from pathlib import Path
import numpy as np
from PIL import Image

N = 1024
OUT = Path(__file__).resolve().parents[1] / "unity/com.oyunbilgi.avci/Art"
rng = np.random.default_rng(4207)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(cells, seed):
    """Tileable value noise with smooth interpolation."""
    g = np.random.default_rng(seed).random((cells, cells))
    p = np.arange(N) / N * cells
    i = p.astype(int)
    f = p - i
    f = f * f * (3 - 2 * f)
    j = (i + 1) % cells
    a = g[i][:, i] * (1 - f) + g[i][:, j] * f
    b = g[j][:, i] * (1 - f) + g[j][:, j] * f
    return a * (1 - f[:, None]) + b * f[:, None]


def fbm(cells, seed, octaves=5):
    out, amp, total = np.zeros((N, N)), 1.0, 0.0
    for o in range(octaves):
        if cells * 2 ** o > N:
            break
        out += amp * noise(cells * 2 ** o, seed + o)
        total += amp
        amp *= .5
    return out / total


def cobbles(cells=13, seed=9):
    """Tileable Worley: distance to nearest edge, and a stable id per stone."""
    r = np.random.default_rng(seed)
    jx, jy, ids = r.random((cells, cells)) * .76 + .12, r.random((cells, cells)) * .76 + .12, r.random((cells, cells))
    y, x = np.mgrid[0:N, 0:N] / N * cells
    x = x + (fbm(9, 31, 3) - .5) * .55
    y = y + (fbm(9, 47, 3) - .5) * .55
    cx, cy = np.floor(x).astype(int), np.floor(y).astype(int)
    d1 = np.full((N, N), 9.0)
    d2 = np.full((N, N), 9.0)
    who = np.zeros((N, N))
    for oy in range(-2, 3):
        for ox in range(-2, 3):
            gx, gy = cx + ox, cy + oy
            wx, wy = gx % cells, gy % cells
            d = np.hypot(gx + jx[wy, wx] - x, gy + jy[wy, wx] - y)
            near = d < d1
            d2 = np.where(near, d1, np.minimum(d2, d))
            who = np.where(near, ids[wy, wx], who)
            d1 = np.where(near, d, d1)
    return d2 - d1, who


def strokes(count, length, width, seed, bend=.5):
    """Tileable short curved strokes (grass blades, leaves): coverage and per-stroke tone."""
    r = np.random.default_rng(seed)
    cover, tone = np.zeros((N, N)), np.zeros((N, N))
    for _ in range(count):
        x, y, a = r.random() * N, r.random() * N, r.random() * 2 * np.pi
        t, ln = r.random(), length * (.6 + .8 * r.random())
        turn = (r.random() - .5) * bend
        for s in range(int(ln)):
            k = s / ln
            x += np.cos(a); y += np.sin(a); a += turn / ln * 3
            w = max(1, int(round(width * np.sin(np.pi * min(1, k + .12)))))
            ix = np.arange(int(x), int(x) + w) % N
            iy = np.arange(int(y), int(y) + w) % N
            cover[np.ix_(iy, ix)] = .55 + .45 * k
            tone[np.ix_(iy, ix)] = t
    return cover, tone


def mix(a, b, k):
    return a + (b - a) * k[..., None]


def rgb(r, g, b):
    return np.array([r, g, b], dtype=float)[None, None, :]


def save(name, albedo, height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(dx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    Image.fromarray((np.clip(albedo, 0, 1) * 255).astype(np.uint8)).save(OUT / (name + ".png"))
    Image.fromarray(((n * .5 + .5) * 255).astype(np.uint8)).save(OUT / (name + "-normal.png"))


edge, sid = cobbles()
grain, broad, mid = fbm(64, 3, 4), fbm(3, 71, 4), fbm(10, 13, 4)
exposed = smooth(.40, .58, broad)                      # where the old paving still shows
stone = smooth(.05, .17, edge) * smooth(.12, .30, exposed + (sid - .5) * .5)
dome = np.clip(edge * 2.2, 0, 1) ** .55
crack = smooth(.012, .0, np.abs(fbm(14, 91, 4) - .5)) * stone * (sid > .45)

soil = mix(rgb(.205, .165, .125), rgb(.31, .25, .185), grain)
soil = mix(soil, rgb(.13, .11, .095), smooth(.62, .8, mid))
rock = mix(rgb(.33, .34, .355), rgb(.50, .49, .47), np.clip(sid * .75 + grain * .45 - .1, 0, 1))
rock = mix(rock, rgb(.16, .16, .165), crack * .8)
rock *= (.72 + .34 * dome)[..., None]
albedo = mix(soil, rock, stone)
moss = smooth(.50, .66, fbm(6, 120, 5) + (1 - dome) * .10) * (1 - stone * .55)
grass, tone = strokes(9000, 17, 2.4, 5)
albedo = mix(albedo, mix(rgb(.12, .19, .085), rgb(.20, .27, .115), grain), moss * .85)
g = grass * smooth(.25, .6, moss + (1 - stone) * .22)
albedo = mix(albedo, mix(rgb(.17, .27, .10), rgb(.37, .42, .18), tone), np.clip(g, 0, 1) * .8)
leaf, lt = strokes(260, 9, 5.5, 8, 1.2)
albedo = mix(albedo, mix(rgb(.42, .20, .07), rgb(.50, .34, .12), lt), (leaf > 0) * .85)
height = stone * dome * .60 + grain * .13 + moss * .10 + g * .16 + (leaf > 0) * .08 - crack * .12
save("grave-ground", albedo, height, 5.0)

drift = fbm(4, 200, 5)
bare = smooth(.63, .74, fbm(5, 260, 4)) * stone
ripple = np.sin((np.mgrid[0:N, 0:N][0] / N * 22 + fbm(5, 300, 3) * 6) * 2 * np.pi) * .5 + .5
snow = mix(rgb(.60, .68, .80), rgb(.86, .90, .95), np.clip(drift * 1.25 - .1 + ripple * .08, 0, 1))
snow *= (.95 + .07 * grain)[..., None]
ice = smooth(.70, .75, fbm(4, 410, 4))
albedo = mix(snow, rock * .92 + .03, bare)
albedo = mix(albedo, mix(rgb(.32, .50, .64), rgb(.52, .70, .80), grain), ice * .9)
albedo = mix(albedo, rgb(.80, .90, .96), smooth(.010, .0, np.abs(fbm(11, 520, 4) - .5)) * ice)
twig, _ = strokes(120, 22, 1.6, 77, .8)
albedo = mix(albedo, rgb(.24, .20, .17), (twig > 0) * .7)
height = (drift * .9 + ripple * .07 + grain * .05) * (1 - bare) * (1 - ice) + bare * dome * .5 + ice * .45
save("snow-ground", albedo, height, 5.0)
print("ok")
