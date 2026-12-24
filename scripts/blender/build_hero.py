"""Build a Forge class character in Blender and export it to public/avci/models/forge/.

--class hunter (default) -> hero-v2.glb · --class warrior -> warrior.glb · --class mage -> mage.glb

Run with Blender 4.2+ (or the `bpy` Python module 4.2+):
  blender -b -t 4 --python scripts/blender/build_hero.py -- [--preview out.png] [--keep out.blend]
  python scripts/blender/build_hero.py -- [--preview out.png]

Contract kept with the Unity runtime (Hunter.cs, Models.cs):
  * the 18 joint names and bind positions of the previous Forge hero,
  * the 11 clip names and durations (hit keyed at 32 % of each combo clip),
  * gear nodes weapon_iron/ember/void_hand.{r,l}, armor_ward/guard_*, charm_soul/night_spine,
  * material names forge_* so LitMaterialGenerator keeps metal/cloth response.
"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import bpy  # noqa: E402
import forge_kit as K  # noqa: E402
import hero_parts as H  # noqa: E402
import forge_rig as R  # noqa: E402
import forge_bake as B  # noqa: E402

ROOT = HERE.parents[1]
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(flag, default=None):
    return ARGS[ARGS.index(flag) + 1] if flag in ARGS else default


CLASS = arg("--class", "hunter")
ASCENDANT = "--ascendant" in ARGS
OUTPUT = {"hunter": "hero-v2.glb", "warrior": "warrior.glb", "mage": "mage.glb"}
PALETTE = {
    "hunter": {},
    "warrior": {"cloth": (.012, .022, .07), "garment": (.03, .03, .033)},
    "mage": {"cloth": (.032, .016, .06), "garment": (.05, .03, .024)},
}


def build_warrior():
    import warrior_parts as W
    K.reset_scene()
    M = B.materials(PALETTE["warrior"])
    body = H.body(M, bulk=1.12)[0]
    parts = [body]
    parts += W.armour(M, body)
    parts += W.helm(M)
    parts += W.tabard(M)
    parts += H.long_cape(M, length=1.05, width=1.15)
    return M, parts, W.gear(M, body)


def build_mage():
    import mage_parts as G
    K.reset_scene()
    M = B.materials(PALETTE["mage"])
    body = H.body(M, bulk=.95)[0]
    parts = [body]
    parts += G.robe(M, body)
    parts += G.sleeves(M)
    parts += G.cowl(M)
    return M, parts, G.gear(M, body)


def build():
    if CLASS == "warrior":
        return build_warrior()
    if CLASS == "mage":
        return build_mage()
    K.reset_scene()
    M = B.materials()
    parts = []
    parts += H.body(M)
    parts += H.coat(M, parts[0])
    parts += H.hood(M)
    parts += H.long_cape(M)
    parts += H.straps(M)
    parts += H.limbs(M)
    parts += H.details(M)
    parts += H.base_pauldron(M)
    gear = []
    for variant, length, width, metal, accent, curve, serr in (
            ("weapon_iron", .50, .036, "steel", "bronze", .4, False),
            ("weapon_ember", .60, .041, "edge", "ember", .7, True),
            ("weapon_void", .68, .045, "void", "soul", 1.1, False)):
        for side in ("r", "l"):
            gear.append(H.blade(M, variant, side, length, width, metal, accent, curve, serr))
    gear += H.armor_variant(M, "armor_ward", "steel", "bronze", False, parts[0])
    gear += H.armor_variant(M, "armor_guard", "dark", "soul", True, parts[0])
    gear += H.charm_variant(M, "charm_soul", "soul")
    gear += H.charm_variant(M, "charm_night", "void")
    return M, parts, gear


def main():
    M, parts, gear = build()
    if ASCENDANT:
        import ascendant_parts as A
        parts += A.class_detail(M, CLASS)
        gear += A.legendary(M, CLASS, parts[0])
    rig = R.armature(H.J)
    body = R.bind(rig, parts, H.J)
    R.attach_gear(rig, gear)
    if "--no-bake" not in ARGS:
        B.bake([body] + gear, M, int(arg("--size", "1024")), prefix=CLASS)
    R.animate(rig, CLASS + "-ascendant" if ASCENDANT else "hero")
    if arg("--preview"):
        import forge_preview
        forge_preview.render(rig, body, gear, arg("--preview"), arg("--pose"), arg("--frame"), arg("--loadout", "weapon_iron"))
    if arg("--motion"):
        import forge_preview
        # Running mid-stride, slice impact (32 % of 12.5 frames), dodge low point, cast.
        forge_preview.motion_sheet(rig, body, gear, arg("--motion"), [
            ("Running_A", 5, "weapon_iron", 30), ("Dualwield_Melee_Attack_Slice", 5, "weapon_ember,armor_ward,charm_soul", 25),
            ("Dodge_Forward", 4, "weapon_void,armor_guard,charm_night", 70), ("Spellcast_Shoot", 9, "weapon_void,armor_guard,charm_night", 20)])
    if arg("--loadouts"):
        import forge_preview
        forge_preview.motion_sheet(rig, body, gear, arg("--loadouts"), [
            (None, 0, "weapon_iron", 25), (None, 0, "weapon_ember,armor_ward,charm_soul", 25),
            (None, 0, "weapon_void,armor_guard,charm_night", 25)])
    if arg("--keep"):
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(arg("--keep")).resolve()))
    if "--no-export" not in ARGS:
        out = Path(arg("--out", str(ROOT / "public/avci/models/forge" / ("ascendant" if ASCENDANT else "") / OUTPUT[CLASS])))
        R.export(out, [rig, body] + gear)


if __name__ == "__main__":
    main()
