'use strict';
// Düşman türleri, seviye eğrisi ve seviye ödülü kartları: C# kaynağı ile sayfa ve model dosyaları uyumlu mu?
// Unity derlemesi ve oynanış bu testlerin kanıtı değildir.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const runtime='unity/com.oyunbilgi.avci/Runtime/';
const kinds=read(runtime+'EnemyKinds.cs');
const defs=[...kinds.matchAll(/id = "([a-z-]+)", title = "([^"]+)", model = "([^"]+)", brain = EnemyBrain\.(\w+)/g)].map(m=>({id:m[1],title:m[2],model:m[3],brain:m[4]}));

function glb(file){
  const b=fs.readFileSync(path.join(root,'public/avci/models',file));
  assert.equal(b.toString('ascii',0,4),'glTF');
  return {bytes:b.length,j:JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)))};
}

test('six enemy kinds on five models with five behaviours',()=>{
  assert.deepEqual(defs.map(d=>d.id),['iskelet','hortlak','kor-ceset','cazi','gulyabani','alaz-cini']);
  assert.equal(new Set(defs.map(d=>d.model)).size,5);
  assert.equal(new Set(defs.map(d=>d.brain)).size,5);
});

for(const d of defs.filter(d=>d.id!=='iskelet')){
  test(d.title+': model keeps the skeleton, clip and mobile budget contract',()=>{
    const {j,bytes}=glb(d.model);
    assert.ok(bytes<800*1024,'download '+Math.round(bytes/1024)+' KiB');
    assert.equal(j.skins.length,1);assert.equal(j.skins[0].joints.length,18);
    assert.ok(j.nodes.some(n=>n.name==='spine'),'upper body mixing transform');
    assert.deepEqual(j.animations.map(a=>a.name).sort(),['Running_C','Walking_D_Skeletons','1H_Melee_Attack_Chop','2H_Melee_Attack_Chop','Death_C_Skeletons','Spawn_Ground_Skeletons','Taunt','Hit_A'].sort());
    const tris=j.meshes.flatMap(m=>m.primitives).reduce((s,p)=>s+j.accessors[p.indices].count/3,0);
    assert.ok(tris>3000&&tris<8000,'triangles '+tris);
    const generator=read(runtime+'LitMaterialGenerator.cs');
    for(const m of j.materials.filter(m=>m.emissiveFactor?.some(Boolean)||m.emissiveTexture))assert.ok(generator.includes('case "'+m.name+'"'),m.name+' glows in Unity');
  });
}

test('every class wears its own model; a failed download never blocks the run',()=>{
  const cs=read(runtime+'PlayerClasses.cs'),game=read(runtime+'AvciGame.cs');
  const models=[...cs.matchAll(/id = \w+Id, model = "([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(models,['forge/ascendant/warrior.glb','forge/ascendant/hero-v2.glb','forge/ascendant/mage.glb']);
  for(const m of models)assert.ok(fs.existsSync(path.join(root,'public/avci/models',m)));
  assert.match(game,/if \(dressing > 0\) \{ startQueued = true;/);
  assert.match(game,/finally\s*\{\s*if \(model\) Destroy\(model\);\s*if \(--dressing == 0 && startQueued\)/);
});

test('leveling is slower than the old curve and still reaches several choices in a run',()=>{
  const m=read(runtime+'RunUpgrades.cs').match(/EssenceFor\(int level\) => (\d+) \+ \(level - 1\) \* (\d+);/);
  assert.ok(m);
  const levels=(total,base,step)=>{let level=1;while(total>=base+(level-1)*step){total-=base+(level-1)*step;level++;}return level;};
  // Ölçüm: eski derlemede 45 saniyede 107 düşman yeniliyordu.
  for(const souls of [107,300,550]){
    const before=levels(souls,5,3),now=levels(souls,+m[1],+m[2]);
    assert.ok(now<before*.8,souls+' souls: '+before+' -> '+now);
  }
  assert.ok(levels(550,+m[1],+m[2])>=8,'enough choices to build a style');
});

test('offer cards: page knows exactly the ids Unity can send; three skills and one element per level',async()=>{
  const {UPGRADES,readUpgradeOffer,upgradeText,enemyWarning}=await import('../public/avci-arpg/upgrade-ui.mjs');
  const {findClass}=await import('../public/avci-arpg/classes.mjs');
  const cs=read(runtime+'RunUpgrades.cs');
  const ids=s=>[...s.matchAll(/new\("([a-z-]+)", \d+\)/g)].map(m=>m[1]);
  const skills=ids(cs.match(/Skills =\s*\{([\s\S]*?)\};/)[1]),elements=ids(cs.match(/Elements = \{(.*)\};/)[1]);
  assert.ok(skills.length>=10);assert.deepEqual(elements,['ates','buz','yildirim','kan']);
  assert.deepEqual(Object.keys(UPGRADES).sort(),[...skills,...elements,'bileme'].sort());
  assert.match(cs,/SkillChoices = 3/);
  const hunter=read(runtime+'Hunter.cs'),game=read(runtime+'AvciGame.Upgrades.cs');
  for(const id of [...skills,...elements,'bileme'])assert.ok(hunter.includes('case "'+id+'"')||game.includes('Upgrades.Rank("'+id+'")'),id+' has an effect');
  const option=(id,kind='yetenek',rank=0,max=5)=>({id,kind,rank,max});
  const offer={level:2,options:[option('keskin'),option('can'),option('bicak'),option('buz','element',0,3)]};
  assert.deepEqual(readUpgradeOffer(JSON.stringify(offer)),offer);
  for(const bad of ['2|0|0|0','{bozuk',JSON.stringify({...offer,level:1}),JSON.stringify({...offer,options:[option('__proto__')]}),JSON.stringify({...offer,options:[option('can'),option('can')]}),JSON.stringify({...offer,options:[option('can','yetenek',5,5)]})])assert.equal(readUpgradeOffer(bad),null);
  assert.equal(upgradeText(option('firtina'),findClass('savasci')).title,'Deprem Darbesi');
  assert.notEqual(upgradeText(option('ates','element',0)).text,upgradeText(option('ates','element',1)).text);
  for(const d of defs.slice(1))assert.ok(enemyWarning(d.id).startsWith(d.title),d.id);
  assert.equal(enemyWarning('constructor'),null);
});
