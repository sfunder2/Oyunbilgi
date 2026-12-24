'use strict';
// New GLBs and bridge contracts; this is NOT a Unity compile or playtest.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'public/avci/models/forge/ascendant');
const original=path.dirname(dir),rt=path.join(root,'unity/com.oyunbilgi.avci/Runtime');
function read(p){return fs.readFileSync(p,'utf8')}
function glb(file){const b=fs.readFileSync(file);assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length);const n=b.readUInt32LE(12);return {b,j:JSON.parse(b.toString('utf8',20,20+n)),bin:28+n}}
const extras={warrior:['Sword_Attack_Slash','Sword_Attack_Backhand','Shield_Bash','Block'],mage:['Staff_Cast_Missile','Staff_Cast_Nova','Teleport'],'hero-v2':['Shadow_Step']};
for(const [name,clips] of Object.entries(extras))test('Ascendant '+name+': separate actual rig and legendary geometry with animated poses',()=>{
 const {b,j,bin}=glb(path.join(dir,name+'.glb')),old=glb(path.join(original,name+'.glb'));
 assert.ok(b.length<3*1024*1024,'3 MiB download cap, actual '+b.length);
 assert.notDeepEqual(b,old.b,'new version distinct from live 9.1 asset');
 assert.equal(j.skins.length,1);assert.equal(j.skins[0].joints.length,18);
 const names=j.nodes.map(x=>x.name);
 for(const [prefix,slots] of [['weapon_dawn',['hand.r','hand.l']],['armor_dawn',['upperarm.r','upperarm.l','chest']],['charm_dawn',['spine']]]){
   for(const socket of slots){
     const node=names.indexOf(prefix+'_'+socket);assert.ok(node>=0,prefix+' '+socket);
     assert.equal(j.nodes[node].skin,undefined);
     assert.ok(Number.isInteger(j.nodes[node].mesh));
     assert.equal(names[j.nodes.findIndex(n=>(n.children||[]).includes(node))],socket);
   }
 }
 assert.ok(j.images.length>=3,'baked textures');
 const triangles=j.meshes.flatMap(m=>m.primitives).reduce((v,p)=>v+j.accessors[p.indices].count/3,0);
 assert.ok(triangles>=12000&&triangles<=36000,'mesh budget: '+triangles);
 for(const animation of old.j.animations)assert.ok(j.animations.some(a=>a.name===animation.name),'old clip '+animation.name);
 for(const clip of clips){
   const a=j.animations.find(a=>a.name===clip);assert.ok(a,clip);
   assert.ok(a.channels.length>=17);
   let moves=false;
   for(const s of a.samplers){
     const o=j.accessors[s.output];if(o.type!=='VEC4')continue;
     const v=j.bufferViews[o.bufferView],off=bin+(v.byteOffset||0)+(o.byteOffset||0),stride=v.byteStride||16;
     const first=Array.from({length:4},(_,k)=>b.readFloatLE(off+k*4));
     for(let i=0;i<o.count;i++){
       const q=Array.from({length:4},(_,k)=>b.readFloatLE(off+i*stride+k*4));
       assert.ok(Math.abs(Math.hypot(...q)-1)<.003,clip+' normalized quaternion');
       if(q.some((v,k)=>Math.abs(v-first[k])>.01))moves=true;
     }
   }
   assert.ok(moves,clip+' is not merely a renamed static pose');
 }
});
test('9.2 champion and final boss remain separate; bounded legendary loot',()=>{
 const game=read(path.join(rt,'AvciGame.cs')),skeleton=read(path.join(rt,'Skeleton.cs')),gear=read(path.join(rt,'ForgeGear.cs'));
 assert.match(game,/ChampionTimes = \{ 42f, 87f, 126f \}/);
 assert.match(game,/championsSpawned < ChampionTimes.Length/);
 assert.match(game,/spawnPending\+\+; live\+\+; _ = SpawnOne\(false, true\)/);
 assert.match(game,/if \(s.Champion\)[\s\S]*?ForgeGear.ChampionDrop\(championsDefeated\)/);
 assert.match(game,/if \(s.elite\) \{ bossDefeated = true/);
 assert.match(skeleton,/elite = isElite; Champion = champion/);
 assert.match(gear,/1 => Dawn, 2 => Aegis, 3 => Crown, _ => null/);
 for(const id of ['dawn','aegis','crown'])assert.match(gear,new RegExp('"'+id+'", "[^"]+", "legendary"'));
});
test('impact hold is local + short; real engine handshake is required at release',()=>{
 const models=read(path.join(rt,'Models.cs')),game=read(path.join(rt,'AvciGame.cs'));
 assert.match(models,/held.speed = 0f/);assert.match(models,/Mathf.Clamp\(seconds, 0f, .065f\)/);
 assert.match(models,/held.speed = heldSpeed/);
 assert.doesNotMatch(models,/Time\.timeScale/);
 assert.match(game,/Hunter.ImpactPose\(forceful\)/);
 assert.match(game,/bridge.Event\("combat-revision", "9.2"\)/);
 assert.match(read(path.join(root,'.github/workflows/arena-main-ci.yml')), /AVCI_REQUIRE_92: "1"/);
});
test('legendary gear remains validated by Unity offer serial, and distinct art mapping',async()=>{
 const {gearArt,readOffer}=await import('../public/avci-arpg/forge-ui.mjs');
 assert.deepEqual(['dawn','aegis','crown'].map(gearArt),[[0,0],[1,0],[2,0]]);
 const iron={id:'iron',title:'Gözcü',detail:'Temel',rarity:'normal',slot:'Weapon',damage:0,reach:0,health:0,defense:0,spirit:0,radius:0};
 const dawn={...iron,id:'dawn',title:'Şafağın Yemini',rarity:'legendary',damage:18,reach:.75};
 assert.equal(readOffer(JSON.stringify({serial:9,current:iron,offered:dawn})).offered.rarity,'legendary');
 assert.equal(readOffer(JSON.stringify({serial:0,current:iron,offered:dawn})),null);
});
