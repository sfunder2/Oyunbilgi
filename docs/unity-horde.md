# Gölge Avcısı — Gece Hücumu

> Sonraki, bağımsız karakter ve ekipman taslağı için [unity-forge.md](unity-forge.md) kılavuzu.
PR #78 is the currently published isometric test. Player feedback: it still feels
slow, stiff and sparse. This source iteration changes the loop to an original
horde-survival action RPG, combining tactical movement, continuous attacks and
run-only upgrades. It does not reproduce any third-party game's characters,
artwork, levels or interface.

## New gameplay

- Move while attacking, without global hitstop or mandatory lunges. Automatic
  nearest-target melee, independent homing spirit bolt, broad third combo hit.
  An optional manual attack, fast invulnerable dash, potion and optional
  server-validated Bilgi Vuruşu remain available.
- The hero's upper-body attacks layer over running using the existing CC0
  skeleton's spine; quick animation transitions, 8.2 movement speed and
  temporarily taller/slimmer silhouettes; bind-pose oversized head geometry is reduced around the neck when imported meshes are readable (head/eyes/jaw share pivot). **These are not new high-detail
  character models.** The animation layer, mesh-readability fallback, silhouette and weapon timing
  require Unity/real-device validation.
- Continuous pressure for three minutes. A strengthened existing elite
  (Gece Muhafızı) enters at 150 seconds. Victory requires surviving 180 seconds
  AND defeating the guardian; death ends the run. Up to 28 (low) or 46
  (normal) regular live targets, plus the guardian; verify actual frame rate.
- Enemies drop physical soul gems; move close to magnetize them. Level up and
  choose damage/range, attack/move speed, or spirit storm (area pulse and bolt
  improvement); damage and upgrades only last for the current run. No new
  account XP, persistent items or currency are awarded by the client. Existing
  server-side question/XP flow is unchanged.
- Move tall gravestones and campfire outside the movement radius, add an original flat ritual floor and boundary to clarify the playable area. The camera is pulled back to show more of the horde.
- Reuse normal enemies, projectiles and pickup objects. Maximum 75 gem
  objects (overflow value merges into existing gems), maximum five in-flight
  ranged bolts; spawn concurrency bounded. No measured performance claims.

## Build on Mac mini

The new shell is `/avci-horde.html` with protocol `horde-survivor-1`. It never
loads the older Unity binary. The previous `/avci-arpg.html` and
`/avci-unity.html` binaries remain untouched. The former ARPG and Horde use a
mode-aware shared HTML bridge. New build directory: `public/unity/avci-horde/Build/`.

Link the Unity 6000.7.1f1 URP project's package to this feature branch, then:

```sh
Unity -batchmode -quit -projectPath ~/UnityProjects/AvciUnity \
  -buildTarget WebGL \
  -executeMethod Oyunbilgi.Avci.Editor.AvciBuild.CommandLine -logFile -
npm ci
npm test
npm start
```

Test `http://localhost:3000/avci-horde.html`. Build must contain the four
`avci-horde` loader/framework/data/wasm files. `npm run test:arpg-shell` uses
a mocked bridge for the old and new UI in portrait and landscape. It does NOT
test Unity simulation, animations or hardware performance.

## Merge gate

- [ ] Unity compiles with no errors; spine mixing works with imported legacy
  clips; moving feet and upper-body attacks animate together; no pink materials.
- [ ] Capture actual Unity WebGL screenshots/video on desktop and Android/iOS.
  Verify silhouette, attack direction, timing, movement responsiveness and
  camera framing. Assess whether characters still need a new production rig.
- [ ] Sustained movement during melee, dodge/cooldown, fresh spawn distribution,
  ranged bolt collision, pooling/reuse, three-minute objective and boss.
- [ ] Gems collect, upgrade screen pauses time, one choice per level (including
  duplicate taps), controls resume from neutral; test all three upgrade paths,
  death/restart, pause, background/foreground and quiz/XP.
- [ ] Measure FPS, memory, loading time on true mobile; tune density, VFX and
  spawn cadence based on evidence. Check older published ARPG shell still works.
- [ ] Add only new binary files, run CI and review genuine screenshots; merge
  only after validation. Lobby promotion is a separate decision.

## Next visual milestone

Replace the stylized CC0 placeholder hero and skeletal enemies with original
high-quality, proportionate rigged models; distinct weapons and enemy roles,
attack/idle/run blending, cloak and hair secondary motion, material detail.
Then add meaningful loot and equipment builds, encounter variety and maps.
