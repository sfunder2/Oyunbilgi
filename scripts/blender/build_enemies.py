"""Build one horde enemy and export it to public/avci/models/forge/<id>.glb.

  python scripts/blender/build_enemies.py -- --enemy hortlak|gulyabani|cazi|kor-ceset [--preview out.webp] [--no-export]
"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import bpy  # noqa: E402,F401  (must load before bmesh)
import forge_kit as K  # noqa: E402
import forge_rig as R  # noqa: E402
import forge_bake as B  # noqa: E402
import enemy_parts as E  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(flag, default=None):
    return ARGS[ARGS.index(flag) + 1] if flag in ARGS else default


def main():
    name = arg("--enemy", "hortlak")
    K.reset_scene()
    B.SURFACES.update(E.PALETTES[name])
    M = B.materials()
    J, parts = E.BUILDERS[name](M)
    rig = R.armature(J)
    body = R.bind(rig, parts, J, target=int(arg("--tris", "6800")))
    if "--no-bake" not in ARGS:
        B.bake([body], M, int(arg("--size", "512")), prefix=name)
    R.animate(rig, name)
    if arg("--preview"):
        import forge_preview
        forge_preview.motion_sheet(rig, body, [], arg("--preview"), [
            (None, 0, "", 30), ("Running_C", 5, "", 40), ("2H_Melee_Attack_Chop" if name == "gulyabani" else "1H_Melee_Attack_Chop", 9, "", 25)])
    if "--no-export" not in ARGS:
        out = Path(arg("--out", str(HERE.parents[1] / "public/avci/models/forge" / (name + ".glb"))))
        R.export(out, [rig, body])


if __name__ == "__main__":
    main()
