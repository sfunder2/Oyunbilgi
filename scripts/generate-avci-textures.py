"""Deterministic, original seamless PBR textures for Gölge Avcısı.
Optional art-tool dependencies: Python 3, NumPy, Pillow.
The generated PNGs are committed; the game/build does not need Python.
"""
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[1] / "unity/com.oyunbilgi.avci/Art"
N = 512
rng = np.random.default_rng(42075)


def noise(sx, sy=None):
    """Periodic cubic interpolation of a random grid (no visible tile seams)."""
    sy = sy or sx
    grid = rng.random((sy, sx))
    x = np.arange(N) * sx / N
    y = np.arange(N) * sy / N
    ix, iy = x.astype(int), y.astype(int)
    tx, ty = x - ix, y - iy
    tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
    a = grid[iy[:, None] % sy, ix[None, :] % sx]
    b = grid[iy[:, None] % sy, (ix[None, :] + 1) % sx]
    c = grid[(iy[:, None] + 1) % sy, ix[None, :] % sx]
    d = grid[(iy[:, None] + 1) % sy, (ix[None, :] + 1) % sx]
    return (a * (1 - tx) + b * tx) * (1 - ty[:, None]) + (c * (1 - tx) + d * tx) * ty[:, None]


def blend(a, b, t):
    return np.array(a) * (1 - t[..., None]) + np.array(b) * t[..., None]


def save(name, color, height, strength):
    color = np.clip(color, 0, 255).astype(np.uint8)
    Image.fromarray(color).save(OUT / f"{name}.png", optimize=True)
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength
    # Images run downward; UV y runs upward. Flip image-space y for tangent normals.
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    norm = np.stack((-dx, dy, np.ones_like(height)), axis=-1)
    norm /= np.linalg.norm(norm, axis=-1, keepdims=True)
    Image.fromarray(np.clip((norm * .5 + .5) * 255, 0, 255).astype(np.uint8)).save(
        OUT / f"{name}-normal.png", optimize=True
    )


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    broad, patch, grain, grit = noise(5), noise(19), noise(72), noise(200)
    moss = np.clip((broad * .7 + patch * .3 - .28) * 2.0, 0, 1)
    ground = blend((58, 47, 39), (61, 76, 52), moss)
    ground *= (.75 + .28 * patch + .16 * grain + .15 * grit)[..., None]
    chips = np.clip((noise(54) - .79) * 5, 0, 1)
    ground = blend(ground, (107, 101, 83), chips * .65)
    save("cemetery-ground", ground, patch * .25 + grain * .35 + grit * .12 + chips * .35, 4.0)

    cloudy, pores, grit = noise(7), noise(45), noise(180)
    # Jagged weathered fissures, including continuity at tile boundaries.
    vein = noise(12) + (noise(58) - .5) * .13 + (noise(120) - .5) * .022
    crack = np.clip(1 - abs(vein - .5) * 43, 0, 1) * np.clip((noise(17)-.34)*2.5, 0, 1)
    stone = blend((77, 80, 76), (146, 145, 133), np.clip(cloudy * .7 + pores * .3, 0, 1))
    m = np.clip((noise(8) - .65) * 2.8, 0, 1)
    stone = blend(stone, (63, 79, 51), m * .65)
    stone *= (1 - crack * .25 + (grit - .5) * .15)[..., None]
    save("weathered-stone", stone, cloudy * .23 + pores * .22 + grit * .15 - crack * .2, 4.0)

    ridges = noise(48, 5)
    knots = noise(10, 3)
    grain = noise(120, 28)
    bark = blend((45, 34, 27), (111, 89, 66), ridges)
    bark *= (.72 + knots * .22 + grain * .21)[..., None]
    save("ancient-bark", bark, ridges * .5 + knots * .15 + grain * .12, 3.0)


if __name__ == "__main__":
    main()
