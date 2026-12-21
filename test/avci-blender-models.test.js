'use strict';
// Blender-built hero (scripts/blender/build_hero.py). Checks the contract the Unity
// runtime relies on, so hero-v2.glb can replace forge/hero.glb without C# changes.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const dir=path.resolve(__dirname,'../public/avci/models/forge');
const MODELS=['hero-v2','warrior','mage'];

function glb(name){
  const b=fs.readFileSync(path.join(dir,name+'.glb'));
  assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length);
  const n=b.readUInt32LE(12);assert.equal(b.toString('ascii',16,20),'JSON');
  return {j:JSON.parse(b.toString('utf8',20,20+n)),b,bin:28+n};
}
const clips=['Idle','Running_A','Walking_A','Dualwield_Melee_Attack_Slice','Dualwield_Melee_Attack_Chop','Dualwield_Melee_Attack_Stab','Dodge_Forward','Spellcast_Shoot','Death_A','Cheer','Hit_A'];
const joints=['root','hips','spine','chest','head','cape',...['r','l'].flatMap(s=>['upperarm','lowerarm','hand','thigh','shin','foot'].map(b=>b+'.'+s))];
const gear=['weapon_iron_hand.r','weapon_iron_hand.l','weapon_ember_hand.r','weapon_ember_hand.l','weapon_void_hand.r','weapon_void_hand.l',
  'armor_ward_upperarm.r','armor_ward_upperarm.l','armor_ward_chest','armor_guard_upperarm.r','armor_guard_upperarm.l','armor_guard_chest','charm_soul_spine','charm_night_spine'];

for(const name of MODELS){
test(name+': Blender model keeps the Unity joint, clip, gear and material contract',()=>{
  const {j,b}=glb(name);
  assert.ok(b.length<1900*1024,'download budget '+Math.round(b.length/1024)+' KiB');
  const names=j.nodes.map(n=>n.name);
  assert.equal(j.skins.length,1);
  assert.deepEqual(j.skins[0].joints.map(i=>names[i]).sort(),joints.slice().sort());
  for(const g of gear){
    const i=names.indexOf(g);assert.ok(i>=0,g);
    const bone=g.slice(g.lastIndexOf('_')+1);
    const parent=j.nodes.findIndex(n=>(n.children||[]).includes(i));
    assert.equal(names[parent],bone,g+' is a child of its socket joint');
    assert.ok(Number.isInteger(j.nodes[i].mesh)&&j.nodes[i].skin===undefined,g+' rigid socket mesh');
  }
  assert.deepEqual(j.animations.map(a=>a.name).sort(),clips.slice().sort());
  const surfaces=new Set(['forge_leather','forge_cloth','forge_garment','forge_black','forge_steel','forge_edge','forge_dark','forge_bronze','forge_bone','forge_wood','forge_soul','forge_ember','forge_void']);
  assert.ok(j.materials.every(m=>surfaces.has(m.name)),'only forge_* surfaces');
  assert.ok(j.materials.every(m=>m.pbrMetallicRoughness.baseColorTexture),'every surface samples the baked albedo');
  assert.ok(j.images.length>=3&&j.images.every(i=>i.mimeType==='image/jpeg'&&Number.isInteger(i.bufferView)),'embedded baked textures');
  const tris=j.meshes.flatMap(m=>m.primitives).reduce((s,p)=>s+j.accessors[p.indices].count/3,0);
  assert.ok(tris>12000&&tris<26000,'triangles '+tris);
});

test(name+': skin weights are normalized and clips actually move',()=>{
  const {j,b,bin}=glb(name);
  const body=j.nodes.find(n=>n.skin!==undefined);
  let blended=0;
  for(const p of j.meshes[body.mesh].primitives){
    const w=j.accessors[p.attributes.WEIGHTS_0];assert.equal(w.componentType,5126);
    const off=bin+(j.bufferViews[w.bufferView].byteOffset||0)+(w.byteOffset||0);
    const stride=j.bufferViews[w.bufferView].byteStride||16;
    for(let i=0;i<w.count;i++){
      const v=[0,1,2,3].map(k=>b.readFloatLE(off+i*stride+k*4));
      assert.ok(Math.abs(v.reduce((a,c)=>a+c,0)-1)<.002);
      if(v[1]>.05)blended++;
    }
  }
  assert.ok(blended>500,'smooth multi-joint deformation, not rigid segments');
  for(const a of j.animations){
    assert.ok(a.channels.length>=17,a.name);
    const moved=a.samplers.some(s=>{
      const o=j.accessors[s.output];if(o.type!=='VEC4')return false;
      const off=bin+(j.bufferViews[o.bufferView].byteOffset||0)+(o.byteOffset||0);
      const first=[0,1,2,3].map(k=>b.readFloatLE(off+k*4));
      for(let i=1;i<o.count;i++)if([0,1,2,3].some(k=>Math.abs(b.readFloatLE(off+i*16+k*4)-first[k])>.01))return true;
      return false;
    });
    assert.ok(moved,a.name+' animates');
  }
});
}
