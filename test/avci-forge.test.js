'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const dir=path.join(root,'public/avci/models/forge');
function glb(name){
  const b=fs.readFileSync(path.join(dir,name+'.glb'));
  assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);
  assert.equal(b.readUInt32LE(8),b.length);
  const n=b.readUInt32LE(12);assert.equal(b.toString('ascii',16,20),'JSON');
  const j=JSON.parse(b.toString('utf8',20,20+n));
  assert.equal(b.toString('ascii',24+n,28+n),'BIN\0');
  return {j,b,bin:28+n};
}
const playerClips=['Idle','Running_A','Walking_A','Dualwield_Melee_Attack_Slice','Dualwield_Melee_Attack_Chop','Dualwield_Melee_Attack_Stab','Dodge_Forward','Spellcast_Shoot','Death_A','Cheer','Hit_A'];
const enemyClips=['Running_C','Walking_D_Skeletons','1H_Melee_Attack_Chop','2H_Melee_Attack_Chop','Death_C_Skeletons','Spawn_Ground_Skeletons','Taunt','Hit_A'];
test('Forge GLBs contain original skinned humanoids, embedded textures and all sampled animation channels',()=>{
  for(const name of ['hero','revenant','guardian']){
    const {j,b,bin}=glb(name);
    assert.ok(b.length<700*1024,name+' mobile download budget');
    assert.equal(j.skins.length,1);assert.equal(j.skins[0].joints.length,18);
    const nodes=j.nodes.map(n=>n.name);for(const n of ['root','hips','spine','chest','head','upperarm.l','shin.r'])assert.ok(nodes.includes(n),n);
    assert.equal(j.images.length,3);assert.ok(j.images.every(i=>i.mimeType==='image/png'&&Number.isInteger(i.bufferView)));
    assert.ok(j.materials.every(m=>m.name.startsWith('forge_')));
    assert.ok(j.materials.some(m=>m.pbrMetallicRoughness.metallicFactor>.6&&m.pbrMetallicRoughness.baseColorTexture));
    assert.ok(j.meshes[0].primitives.every(p=>p.attributes.JOINTS_0!==undefined&&p.attributes.WEIGHTS_0!==undefined&&p.attributes.TEXCOORD_0!==undefined));
    let flex=false;
    for(const primitive of j.meshes[0].primitives){
      const w=j.accessors[primitive.attributes.WEIGHTS_0];
      const offset=bin+(j.bufferViews[w.bufferView].byteOffset||0)+(w.byteOffset||0);
      for(let i=0;i<w.count;i++){
        const vals=Array.from({length:4},(_,k)=>b.readFloatLE(offset+i*16+k*4));
        assert.ok(vals.every(v=>v>=0&&v<=1));
        assert.ok(Math.abs(vals.reduce((a,b)=>a+b,0)-1)<.0001);
        if(vals[1]>.01)flex=true;
      }
    }
    assert.ok(flex,name+' has actual multi-joint flex weights');
    const triangles=j.meshes.flatMap(m=>m.primitives).reduce((s,p)=>s+j.accessors[p.indices].count/3,0);
    assert.ok(triangles>4000&&triangles<15000,name+' triangles '+triangles);
    assert.deepEqual(j.animations.map(a=>a.name).sort(),(name==='hero'?playerClips:enemyClips).slice().sort());
    for(const a of j.animations){
      assert.ok(a.channels.length>=17,a.name);
      assert.ok(a.channels.every(c=>j.skins[0].joints.includes(c.target.node)));
      let changed=false;
      for(const s of a.samplers){
        const input=j.accessors[s.input],output=j.accessors[s.output];
        assert.equal(input.count,output.count);assert.ok(input.count>=8);
        if(output.type!=='VEC4')continue;
        const off=bin+(j.bufferViews[output.bufferView].byteOffset||0)+(output.byteOffset||0);
        const first=Array.from({length:4},(_,k)=>b.readFloatLE(off+k*4));
        for(let i=0;i<output.count;i++){
          const q=Array.from({length:4},(_,k)=>b.readFloatLE(off+i*16+k*4));
          assert.ok(Math.abs(Math.hypot(...q)-1)<.0001,a.name);
          if(q.some((v,k)=>Math.abs(v-first[k])>.005))changed=true;
        }
      }
      assert.ok(changed,name+' '+a.name+' must actually move');
    }
    if(name==='hero'){
      for(const variant of ['weapon_iron','weapon_ember','weapon_void','armor_ward','armor_guard','charm_soul','charm_night']){
        assert.ok(nodes.some(n=>n.startsWith(variant+'_')),variant+' actual attachment mesh');
      }
    }
  }
});
test('Forge runtime loot: deterministic bounded drops, valid offer serial, real stats, visual swap and old build isolation',()=>{
  const game=read('unity/com.oyunbilgi.avci/Runtime/AvciGame.cs');
  const gear=read('unity/com.oyunbilgi.avci/Runtime/ForgeGear.cs');
  const hunter=read('unity/com.oyunbilgi.avci/Runtime/Hunter.cs');
  const editor=read('unity/com.oyunbilgi.avci/Editor/AvciBuild.cs');
  assert.deepEqual([...gear.matchAll(/case (\d+): return/g)].map(m=>Number(m[1])),[6,14,23,36,50,64]);
  assert.match(game,/DropGear\(s.transform.position, ForgeGear.DropAt\(kills\)\)/);
  assert.match(game,/!lootOpen \|\| offeredGear == null \|\| serial != offerSerial \|\| over/);
  assert.match(game,/Hunter.Equip\(offeredGear\)/);
  assert.match(game,/offeredGear = null; lootOpen = false/);
  assert.match(game,/quizOpen \|\| upgradeOpen \|\| lootOpen/);
  assert.match(hunter,/bladeDamage \+ Gear.weapon.damage/);
  assert.match(hunter,/bladeReach \+ Gear.weapon.reach/);
  assert.match(hunter,/dmg \* \(1f - Gear.armor.defense\)/);
  assert.match(hunter,/maxHp \+= change/);
  assert.match(hunter,/Gear.charm.spirit/);
  assert.match(hunter,/r.enabled = n.StartsWith\(Gear.weapon.visual\)/);
  assert.match(editor,/new\[\] \{ "avci", "avci-arpg", "avci-horde" \}/);
  assert.match(game,/horde-forge-1/);
});
test('Forge UI validates authoritative offers and loadout; atlas mapping is exact',async()=>{
  const {readOffer,readLoadout,gearArt}=await import('../public/avci-arpg/forge-ui.mjs');
  const base={title:'Demir',id:'iron',detail:'Temel',slot:'Weapon',rarity:'normal',damage:0,reach:0,health:0,defense:0,spirit:0,radius:0};
  const ember={...base,id:'ember',title:'Kor Dişleri',rarity:'rare',damage:5,reach:.25};
  assert.equal(readOffer(JSON.stringify({serial:1,current:base,offered:ember})).offered.damage,5);
  for(const payload of [{serial:0,current:base,offered:ember},{serial:1,current:base,offered:{...ember,slot:'Armor'}},{serial:1,current:base,offered:{...ember,damage:-1}},{serial:1,current:base,offered:base},{}])assert.equal(readOffer(JSON.stringify(payload)),null);
  const loadout={weapon:ember,armor:{...base,id:'ward',slot:'Armor'},charm:{...base,id:'soul',slot:'Charm'}};
  assert.equal(readLoadout(JSON.stringify(loadout)).weapon.title,'Kor Dişleri');
  assert.equal(readLoadout(JSON.stringify({...loadout,armor:ember})),null);
  assert.deepEqual(gearArt('ember'),[0,0]);assert.deepEqual(gearArt('night'),[2,1]);assert.equal(gearArt('empty'),null);
});
