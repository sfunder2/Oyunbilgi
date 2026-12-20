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

test('ARPG source: finite mission, bridge version, input release and isolated build target',()=>{
  const game=read('unity/com.oyunbilgi.avci/Runtime/AvciGame.cs');
  const hunter=read('unity/com.oyunbilgi.avci/Runtime/Hunter.cs');
  const camera=read('unity/com.oyunbilgi.avci/Runtime/OrbitCamera.cs');
  const editor=read('unity/com.oyunbilgi.avci/Editor/AvciBuild.cs');
  const ui=read('public/avci-arpg/arpg.mjs');
  assert.match(game,/FinalWave = 3/);
  assert.match(game,/if \(wave == FinalWave\) \{ Finish\(true\)/);
  assert.match(game,/public void OnPlayerDied\(\) => Finish\(false\)/);
  assert.match(game,/spawnPending == 0/);
  assert.match(game,/bridge\.Event\("surum", "isometric-arpg-1"\)/);
  assert.match(ui,/data === 'isometric-arpg-1'/);
  assert.match(camera,/view\.orthographic = true/);
  assert.match(hunter,/MaxLunge = 1\.65f/);
  assert.match(hunter,/webMoveExpires = Time\.unscaledTime \+ \.35f/);
  assert.match(hunter,/webHeldExpires = Time\.unscaledTime \+ \.5f/);
  assert.doesNotMatch(hunter,/Cursor\.lockState/);
  assert.match(ui,/pointercancel/);assert.match(ui,/lostpointercapture/);assert.match(ui,/input-reset/);
  assert.match(ui,/\/api\/avci\/soru/);assert.match(ui,/\/api\/avci\/cevap/);
  assert.match(ui,/\/unity\/avci-arpg\/Build\/avci-arpg/);
  assert.match(editor,/Path\.Combine\(repo, "public", "unity", "avci-arpg"\)/);
  assert.match(editor,/PlayerSettings\.WebGL\.wasm2023 = false/);
  // The old page must still reference its original build and wrapper.
  assert.match(read('public/avci-unity/avci-unity.js'),/\/unity\/avci\/Build\//);
});

test('HTTP: isolated ARPG beta HTML, ES modules, stylesheet, old Unity route and missing-build fallback', async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'avci-arpg-test-'));
  const srv=createApp({dataFile:path.join(dir,'test.json')});
  try{
    await new Promise(resolve=>srv.server.listen(0,resolve));
    const base='http://127.0.0.1:'+srv.server.address().port;
    for(const p of ['/avci-arpg.html','/avci-arpg/arpg.mjs','/avci-arpg/input.mjs','/avci-arpg/arpg.css','/avci-unity.html']){
      const response=await fetch(base+p);
      assert.equal(response.status,200,p);
      if(p.endsWith('.mjs'))assert.match(response.headers.get('content-type'),/javascript/);
      await response.text();
    }
    const page=await(await fetch(base+'/avci-arpg.html')).text();
    for(const id of ['joystick','attackBtn','dodgeBtn','bilgiBtn','potionBtn','intro','end','seals','damage']) assert.ok(page.includes('id="'+id+'"'),id);
    const previous=await fetch(base+'/unity/avci/Build/avci.wasm.br',{method:'HEAD'});
    assert.equal(previous.status,200);
    assert.equal(previous.headers.get('content-encoding'),'br');
    const newLoader=await fetch(base+'/unity/avci-arpg/Build/avci-arpg.loader.js',{method:'HEAD'});
    // New build can be supplied later from the Mac; before it exists the loader must clearly fail.
    if (!fs.existsSync(path.join(root,'public/unity/avci-arpg/Build/avci-arpg.loader.js'))) assert.equal(newLoader.status,404);
    else assert.equal(newLoader.status,200);
  }finally{
    srv.server.closeAllConnections?.();
    await new Promise(resolve=>srv.server.close(resolve));
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
