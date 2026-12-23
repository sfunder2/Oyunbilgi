'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const mod=import('../public/avci-arpg/run-build.mjs');
const option=(id,kind='yetenek',rank=0,max=5)=>({id,kind,rank,max});
const offer=(level,...options)=>({level,options});

test('only a matching Unity confirmation records a selected rank, duplicate input and stale ack are rejected',async()=>{
  const {createRunBuild}=await mod;
  const j=createRunBuild();
  assert.equal(j.open(offer(2,option('hiz'))),true);
  assert.equal(j.open(offer(2,option('hiz'))),false);
  assert.equal(j.select(-1),false);assert.equal(j.select(1),false);
  assert.equal(j.select(0),true);assert.equal(j.select(0),false);
  assert.equal(j.confirm('3'),false);assert.deepEqual(j.entries(),[]);
  assert.equal(j.confirm('2'),true);assert.equal(j.confirm('2'),false);
  assert.equal(j.entries()[0].rank,1);
  assert.equal(j.open(offer(2,option('hiz'))),false);
  assert.equal(j.open(offer(3,option('hiz','yetenek',1,5))),true);
  j.select(0);j.confirm('3');assert.equal(j.entries()[0].rank,2);
  j.reset();assert.deepEqual(j.entries(),[]);assert.equal(j.hasOffer(),false);
});
test('pair suggestion requires a confirmed complementary skill and never awards combat values',async()=>{
  const {createRunBuild}=await mod;
  const j=createRunBuild();
  j.open(offer(2,option('kan','element',0,3),option('hiz')));
  assert.equal(j.suggested(),null);j.select(0);j.confirm('2');
  j.open(offer(3,option('hiz'),option('ates','element',0,3)));
  assert.match(j.suggested(),/Çeviklik \+ Kan/);
  assert.deepEqual(j.activePairs(),[]);j.select(0);j.confirm('3');
  assert.equal(j.activePairs().length,1);
  assert.equal(j.suggested(),null);
  assert.equal(j.open(offer(4,option('fake'))),false);
  assert.equal(j.open(offer(4,option('hiz','yetenek',5,5))),false);
  assert.equal(j.entries().length,2);
});
test('class portraits match shipping class IDs and are optimized WebP assets',async()=>{
  const {classArt}=await mod;const {CLASSES}=await import('../public/avci-arpg/classes.mjs');
  let total=0;
  for(const c of CLASSES){
    const asset=classArt(c.id),b=fs.readFileSync(path.join(__dirname,'../public',asset));
    assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');
    assert.ok(b.length>1024&&b.length<65000);total+=b.length;
  }
  assert.ok(total<150000);assert.equal(classArt('__proto__'),null);
});
test('release entry points target Forge; prior game remains accessible and binary exists',()=>{
  const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
  const html=read('public/index.html'),forge=read('public/avci-forge.html');
  assert.equal([...html.matchAll(/data-avci-mode onclick="location.href='\/avci-forge.html'"/g)].length,2);
  assert.match(forge,/href="\/avci.html"/);
  for(const id of ['pauseBuild','endBuild','synergyHint','reloadGame'])assert.match(forge,new RegExp('id="'+id+'"'));
  const ui=read('public/avci-arpg/arpg.mjs');
  assert.match(ui,/runBuild.confirm\(level\)/);assert.match(ui,/runBuild.select\(i\)/);assert.match(ui,/runBuild.suggested\(\)/);
  for(const suffix of ['data.br','framework.js.br','loader.js','wasm.br'])
    assert.ok(fs.statSync(path.join(root,'public/unity/avci-forge/Build/avci-forge.'+suffix)).size>1000);
});
