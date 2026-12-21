# Gölge Avcısı — Karakter Dövmesi

This draft is stacked on the horde-survival PR #79. It replaces the three
KayKit placeholders in the **new build only** with original, proportionate
stylized dark-fantasy geometry and a real run equipment loop. It does not
copy characters, interfaces or assets from commercial games.

## Actual assets and evidence

- `public/avci/models/forge/hero.glb` — hooded hunter, leather/cloth/forged
  armor, two blades, alternate shoulder armor and visible talismans.
- `revenant.glb` — exposed skeletal anatomy, ragged tabard and short blade.
- `guardian.glb` — distinct horned, armored elite and broad blade.
- Each uses an 18-joint glTF skin, normal and UV attributes, embedded original
  128×128 metal/cloth/bone microdetail PNG maps, PBR material parameters,
  a low-poly mobile-oriented mesh and custom animation channels. The flexible
  seams blend two joints; armored parts and bones intentionally remain rigid.
  Hero has 11 clips; revenant and guardian each have eight. Existing C# clip
  names remain compatible. Run/idle and attack are still independently layered
  on the spine in Unity; the hero's hit is keyed at 32%, enemy contact at 58%.
- Six equipment icons in `gear-atlas.webp` are rendered from the actual
  equipment geometry, not concept images.
- [Actual model lineup](art/forge-lineup.webp). Blender Cycles render from the
  three generated GLBs; not a Unity screenshot.
- [Actual three equipment loadouts](art/forge-motion.webp). Blender render of
  the starter, rare and epic gear variants; not a Unity screenshot or video.

All modeling, geometry, microdetail textures and animation curves are original
procedural assets created by `scripts/generate-avci-forge.py`; no external art
or copied proprietary game assets. The earlier CC0 KayKit files and licenses
remain intact for the previously published versions. These are stylized
production-oriented first-pass assets, not photorealistic AAA sculpts or mocap.
High-detail face/hair, sophisticated cloth simulation and manual animation
polish are not part of this batch.

Reproduction (Python 3 + NumPy + Pillow; Blender 4.3.2 for renders):

```sh
python scripts/generate-avci-forge.py
blender -b -t 4 --python scripts/validate-avci-forge.py
blender -b -t 6 --python scripts/render-avci-forge.py -- docs/art/forge-lineup.webp
blender -b -t 6 --python scripts/render-avci-forge.py -- docs/art/forge-motion.webp --motion
blender -b -t 6 --python scripts/render-avci-gear.py
```

## Equipment

Six guaranteed opportunities at kill counts 6, 14, 23, 36, 50, 64. Drops are
physical glowing pickups. Move within 2 m of a drop: time pauses and the
player compares the equipped item with the discovered item, then equips or
leaves it. Three slots (weapon, armor, charm); rarity is normal, rare, epic.
Only one offer per serial can be consumed; repeated or stale commands are
rejected. If a player ignores the object, it stays on the floor. Only six
objects can be dropped per run.

| Slot | Rare | Epic |
|---|---|---|
| Weapon | Kor Dişleri: +5 blade damage, +0.25 m | Gece Yarıkları: +11 damage, +0.50 m |
| Armor | Yemin Omuzluğu: +20 max HP, 12% damage reduction | Gece Muhafızı Zırhı: +36 max HP, 20% reduction |
| Charm | Ruh Düğümü: +5 spirit damage, +0.3 m storm radius | Gece Çekirdeği: +11 spirit damage, +0.65 m radius |

Equipment modifies real combat values; weapon pairs, shoulder armor and
talismans swap visible modeled attachment meshes. Every run starts with
starter gear. No client-side loot is persisted or grants account currency/XP;
existing server-validated quiz XP is preserved.

## Independent build

New shell: `/avci-forge.html`, handshake `horde-forge-1`.
New output: `public/unity/avci-forge/Build/`. The earlier `avci`, `avci-arpg`,
and `avci-horde` binaries must not be overwritten. The HTML bridge supports
all three newer protocols, including #79's `horde-survivor-1`.

Use Unity 6000.7.1f1 (URP) on Mac mini, linking the local package from this branch.

```sh
Unity -batchmode -quit -projectPath ~/UnityProjects/AvciUnity \
  -buildTarget WebGL \
  -executeMethod Oyunbilgi.Avci.Editor.AvciBuild.CommandLine -logFile -
npm ci
npm test
npm start
```

Verify all four avci-forge loader/framework/data/wasm files. Open
`http://localhost:3000/avci-forge.html`. Before merge:

- Compile cleanly; inspect PBR maps, emission and double-sided cloth in Unity.
- Check skinned meshes, exact gear attachment names, grip alignment, model facing,
  run/idle/upper-body blends, contact timing, dash, death. Validate the authored
  Blender motion curves actually look fluid in the game's legacy animation system.
- Test all six pickups, stale/duplicate selection, leaving loot, max HP,
  damage reduction, weapon reach, bolt/storm bonus, visual swaps, retry and
  visibility pause. Confirm no client gear persists into account state.
- Test real Android/iOS portrait/landscape and desktop. Measure asset load,
  actual FPS/memory, input latency. Art previews and GLB tests cannot establish
  a Unity/mobile result. Target 30 FPS on midrange devices; not measured.
- Add new WebGL binaries and genuine game screenshots/video; run CI. Only
  merge after PR #79 (or coordinate a squash) and independent validation.

A follow-up source branch adds [combat presentation and verification](unity-combat-polish.md):
the editor geometry checks and device playtest are required before the new
Forge binary can be considered release-ready.
