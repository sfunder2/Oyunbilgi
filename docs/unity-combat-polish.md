# Gölge Avcısı — Savaş sunumu ve mobil okunabilirlik

Stacked on the original character/equipment Forge PR #80. Build target remains
`public/unity/avci-forge`; the published builds remain unchanged. The new changes
are source code, not a shipped Unity WebGL build. No copied game assets.

## What changes

- **Combat feel:** an enemy's recoil is integrated with exponential decay instead
  of teleporting on contact. Ordinary enemies use the authored upper-body
  `Hit_A` animation; elite windups cannot be stunlocked. Hit tint uses material
  property blocks, not cloned materials, and is cleared on pooled activation.
  Light/heavy hits apply a bounded, directional camera impulse. There is no
  global hit-stop, so mobile input and the survival timer remain responsive.
- **Blade presentation:** a single reusable dynamic mesh renders tapered 3D
  vertex-coloured slash ribbons, directional impact streaks, dash streaks,
  expanding spirit shockwaves, and soft contact shadows. The weapon's actual
  equipped ID selects iron/gold, ember/orange or void/violet effects. One
  URP transparent vertex-colour shader is retained through an editor-created
  material referenced by the scene.
- **Boss fairness:** a filled ground sector has the same radius and half-angle
  as the actual damage predicate. The elite stops tracking the player during
  the final 0.23 s of its windup. Ground effects interpolate the actual
  terrain triangles from cached vertex heights instead of repeatedly evaluating
  noise; this also aligns character motion with the rendered terrain.
- **Movement:** partial stick deflection uses authored walking, full stick
  deflection uses run; motion stays immediate during swings. Dash displacement
  is clipped to the remaining dash time. Reused enemies explicitly reset
  animation state. A quiz spell no longer instantly restarts the previous swing.
- **Lighting:** cooler neutral moon key, warmer ground bounce, toned-down bloom
  and vignette, contact shadows on both quality tiers. These are authored
  settings, not an approved in-game render.
- **Audio:** an original synthesized Web Audio mix with one reusable noise
  buffer, compressor, per-event rate limits and 24 active voices. Separate
  light/heavy/kill/elite-down cues. Forge pause menu toggles the shared mute
  preference, including currently sounding voices. The older ARPG and Horde
  shells still accept their previous protocols.

## Budget and accessibility

- Mobile/low: at most 16 transient mesh effects; high: at most 32. Hit streaks
  have 5/9 segments respectively. Prioritize slash/dash over secondary impacts.
  Contact shadows use 10/16 segments. One reusable mesh/material for these
  effects; existing particle limits and 28/46 enemy caps remain unchanged.
- No per-hit scene object or material created by the new presentation.
- Reduced-motion preference removes secondary movement effects, camera
  impulses and hit tint, while retaining readable boss sector and blade arc.
- These are explicit implementation budgets, **not measured device FPS**.

## Verification / handoff

```sh
npm ci
npm test
DATA_FILE=/tmp/avci-forge-dev.json PORT=3000 npm start
ARENA_CHROMIUM=/path/to/chromium npm run test:arpg-shell
```

The browser test is a mock Unity bridge (UI and input only). It now checks the
mute toggle in both portrait and landscape. The Node tests execute the audio
logic against an instrumented Web Audio substitute and check source contracts.
Neither test executes Unity gameplay.

Run the actual C# geometry/checks in the Unity editor on the Mac mini:

```sh
Unity -batchmode -quit -projectPath ~/UnityProjects/AvciUnity \
  -executeMethod Oyunbilgi.Avci.Editor.CombatChecks.Run -logFile -
```

Look for `COMBAT_CHECKS_OK` (sector, frame-independent recoil, shader support,
mesh reuse, shadow geometry, epic slash colour, expiry, mobile budget and
reduced motion). This editor check is newly implemented, not yet run here.
Then regenerate the Forge scene and build with
`Oyunbilgi.Avci.Editor.AvciBuild.CommandLine` as in [unity-forge.md](unity-forge.md).

Before merging:
- Inspect shader compilation and actual bloom/colours/contact shadows in URP.
  Check no ground penetration, clipping, excessive additive brightness, or
  visual overload; inspect all three weapon effects.
- Test hero and enemy animation layering, recovery, recoil, pooling and
  hit/kill sound cues. Check boss sector and hit collision while dodging on the
  locked side. Test pause, upgrade, loot, failed/successful quiz and retry.
- Record real gameplay on multiple devices, portrait/landscape; measure CPU/GPU
  frame time, input responsiveness and memory. Target 30 FPS on mid-range
  hardware, not claimed. Include video/screenshot evidence, add generated
  Forge WebGL binary, and retain older binaries. Merge only after PRs #79/#80
  and the independent validation gates.

This batch does not add new AAA sculpt assets, persistent account inventory,
or character classes. Gear remains run-local and server-validated quiz XP
is unchanged.
