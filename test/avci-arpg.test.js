'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createApp } = require('../src/app');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root,p),'utf8');

test('ARPG joystick: deadzone, screen direction, clamping and locale-invariant bridge', async () => {
  const {joystickVector,moveMessage} = await import('../public/avci-arpg/input.mjs');
  const rect = {left:20,top:100,width:120,height:120};
  assert.deepEqual(joystickVector(80,160,rect),{x:0,y:0});
  assert.deepEqual(joystickVector(84,160,rect),{x:0,y:0});
  assert.equal(joystickVector(80,100,rect).y,1);
  assert.equal(joystickVector(80,220,rect).y,-1);
  assert.equal(joystickVector(150,160,rect).x,1);
  const diagonal=joystickVector(200,20,rect);
  assert.ok(diagonal.x>0 && diagonal.y>0);
  assert.ok(Math.abs(Math.hypot(diagonal.x,diagonal.y)-1)<1e-9);
  assert.equal(moveMessage({x:0,y:0}),'hareket|0.000|0.000');
  assert.equal(moveMessage({x:3,y:4}),'hareket|0.600|0.800');
  assert.equal(moveMessage({x:NaN,y:Infinity}),'hareket|0.000|0.000');
});

test('ARPG damage feedback rejects invalid viewport or damage; renders actual numeric hits',async()=>{
  const {readHit}=await import('../public/avci-arpg/input.mjs');
  assert.deepEqual(readHit('{"x":0.54,"y":0.65,"amount":34,"heavy":true}'),{x:.54,y:.65,amount:34,heavy:true});
  for (const invalid of ['3','{"x":-1,"y":0.5,"amount":20}','{"x":0.5,"y":1.1,"amount":20}','{"x":0.5,"y":0.5,"amount":"90"}','{"x":0.5,"y":0.5,"amount":-1}']) assert.equal(readHit(invalid),null);
});

test('Horde UI formats elapsed time and validates upgrade offers without inventing progress',async()=>{
  const {clock,upgradeChoices}=await import('../public/avci-arpg/horde-ui.mjs');
  assert.equal(clock(180),'03:00');assert.equal(clock(61.9),'01:01');assert.equal(clock(-5),'00:00');assert.equal(clock(Infinity),'00:00');
  const first=upgradeChoices('2|0|0|0');assert.equal(first.level,2);assert.equal(first.choices.length,3);
  const third=upgradeChoices('4|1|0|1');assert.deepEqual(third.choices.map(c=>c[2]),[1,0,1]);
  assert.match(upgradeChoices('11|0|9|0').choices[1][1],/azami can/);
  for(const bad of [null,'2|||','2|1|0|0','3|-1|2|0','NaN|0|0|0','1|0|0|0','2|0|0|0|0'])assert.equal(upgradeChoices(bad),null);
});

test('Horde source: continuous pressure, movement during swings, bounded objects and distinct build',()=>{
  const game=read('unity/com.oyunbilgi.avci/Runtime/AvciGame.cs');
  const hunter=read('unity/com.oyunbilgi.avci/Runtime/Hunter.cs');
  const camera=read('unity/com.oyunbilgi.avci/Runtime/OrbitCamera.cs');
  const editor=read('unity/com.oyunbilgi.avci/Editor/AvciBuild.cs');
  const ui=read('public/avci-arpg/arpg.mjs');
  const models=read('unity/com.oyunbilgi.avci/Runtime/Models.cs');
  assert.match(game,/RunSeconds = 180f/);
  assert.match(game,/BossAt = 150f/);
  assert.match(game,/elapsed >= RunSeconds && bossDefeated/);
  assert.match(game,/public void OnPlayerDied\(\) => Finish\(false\)/);
  assert.match(game,/liveCap = low \? 28 : 46/);
  assert.match(game,/live < target && spawnPending < 2/);
  assert.match(game,/ReturnPooled\(s\)/);
  assert.match(game,/drops.Count >= DropCap/);
  assert.match(game,/bolts.Count < 5/);
  assert.match(game,/e.Generation == bolt.generation/);
  const upgrades=read('unity/com.oyunbilgi.avci/Runtime/AvciGame.Upgrades.cs');
  assert.match(upgrades,/essence -= nextEssence/);
  assert.match(upgrades,/!upgradeOpen \|\| offer == null \|\| option < 0 \|\| option >= offer\.options\.Length/);
  assert.match(game,/bridge\.Event\("surum", "horde-forge-1"\)/);
  assert.match(ui,/data === 'horde-survivor-1'/);
  assert.match(ui,/data === 'isometric-arpg-1'/);
  assert.match(camera,/view\.orthographic = true/);
  assert.match(hunter,/speed = 8\.2f/);
  assert.match(hunter,/Move\(direction.normalized \* speed \* Kit.MoveScale \* magnitude \* dt\)/);
  assert.ok(hunter.indexOf('Move(direction.normalized') < hunter.indexOf('if (hitT >= 0)'));
  assert.match(hunter,/anim.Upper\(clip, anim.Length\(clip\) \/ duration\)/);
  assert.match(models,/AddMixingTransform\(spine, true\)/);
  assert.match(game,/models.Preload\(PlayerClasses.Default.model, EnemyKinds.Iskelet.model, "forge\/guardian.glb"\)/);
  assert.match(models,/GearNode\(r\)/);
  assert.match(ui,/data === 'horde-forge-1'/);
  assert.match(hunter,/webMoveExpires = Time\.unscaledTime \+ \.35f/);
  assert.doesNotMatch(game,/Time\.timeScale = \.12f/);
  assert.doesNotMatch(hunter,/Cursor\.lockState/);
  assert.match(ui,/pointercancel/);assert.match(ui,/lostpointercapture/);assert.match(ui,/input-reset/);
  assert.match(ui,/\/api\/avci\/soru/);assert.match(ui,/\/api\/avci\/cevap/);
  assert.match(ui,/\/unity\/avci-horde\/Build\/avci-horde/);
  assert.match(ui,/\/unity\/avci-arpg\/Build\/avci-arpg/);
  assert.match(editor,/Path\.Combine\(repo, "public", "unity", "avci-forge"\)/);
  assert.match(editor,/PlayerSettings\.WebGL\.wasm2023 = false/);
  assert.match(read('public/avci-unity/avci-unity.js'),/\/unity\/avci\/Build\//);
});

test('HTTP: isolated ARPG beta HTML, ES modules, stylesheet, old Unity route and missing-build fallback', async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'avci-arpg-test-'));
  const srv=createApp({dataFile:path.join(dir,'test.json')});
  try{
    await new Promise(resolve=>srv.server.listen(0,resolve));
    const base='http://127.0.0.1:'+srv.server.address().port;
    for(const p of ['/avci-arpg.html','/avci-horde.html','/avci-forge.html','/avci-arpg/arpg.mjs','/avci-arpg/input.mjs','/avci-arpg/horde-ui.mjs','/avci-arpg/forge-ui.mjs','/avci-arpg/classes.mjs','/avci-arpg/combat-audio.mjs','/avci-arpg/arpg.css','/avci-unity.html']){
      const response=await fetch(base+p);
      assert.equal(response.status,200,p);
      if(p.endsWith('.mjs'))assert.match(response.headers.get('content-type'),/javascript/);
      await response.text();
    }
    const page=await(await fetch(base+'/avci-arpg.html')).text();
    for(const id of ['joystick','attackBtn','dodgeBtn','bilgiBtn','potionBtn','intro','end','seals','damage']) assert.ok(page.includes('id="'+id+'"'),id);
    const horde=await(await fetch(base+'/avci-horde.html')).text();
    for(const id of ['joystick','attackBtn','dodgeBtn','bilgiBtn','potionBtn','upgrade','upgradeOpts','essenceBar','survivalTime','runBar']) assert.ok(horde.includes('id="'+id+'"'),id);
    assert.match(horde,/data-mode="horde"/);
    const forge=await(await fetch(base+'/avci-forge.html')).text();
    for(const id of ['gearWeapon','gearArmor','gearCharm','loot','equipLoot','leaveLoot','offeredArt','audioToggle'])assert.ok(forge.includes('id="'+id+'"'),id);
    assert.match(forge,/data-forge="true"/);
    for(const asset of ['hero.glb','revenant.glb','guardian.glb','gear-atlas.webp']){
      const r=await fetch(base+'/avci/models/forge/'+asset);assert.equal(r.status,200,asset);
      const bytes=Buffer.from(await r.arrayBuffer());assert.ok(bytes.length>1000);
      if(asset.endsWith('.glb'))assert.equal(bytes.toString('ascii',0,4),'glTF');
      else assert.equal(bytes.toString('ascii',8,12),'WEBP');
    }
    const previous=await fetch(base+'/unity/avci/Build/avci.wasm.br',{method:'HEAD'});
    assert.equal(previous.status,200);
    assert.equal(previous.headers.get('content-encoding'),'br');
    const newLoader=await fetch(base+'/unity/avci-arpg/Build/avci-arpg.loader.js',{method:'HEAD'});
    // New build can be supplied later from the Mac; before it exists the loader must clearly fail.
    if (!fs.existsSync(path.join(root,'public/unity/avci-arpg/Build/avci-arpg.loader.js'))) assert.equal(newLoader.status,404);
    else assert.equal(newLoader.status,200);
    const hordeLoader=await fetch(base+'/unity/avci-horde/Build/avci-horde.loader.js',{method:'HEAD'});
    if (!fs.existsSync(path.join(root,'public/unity/avci-horde/Build/avci-horde.loader.js'))) assert.equal(hordeLoader.status,404);
    else assert.equal(hordeLoader.status,200);
    const forgeLoader=await fetch(base+'/unity/avci-forge/Build/avci-forge.loader.js',{method:'HEAD'});
    assert.equal(forgeLoader.status,fs.existsSync(path.join(root,'public/unity/avci-forge/Build/avci-forge.loader.js'))?200:404);
  }finally{
    srv.server.closeAllConnections?.();
    await new Promise(resolve=>srv.server.close(resolve));
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
