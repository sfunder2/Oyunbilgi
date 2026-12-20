'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const shop=require('../src/shop');
test('Beş sınıfın iskeleti, ağırlıkları ve saldırı pozu',async()=>{
  const {forge}=await import('../public/arena-rig.mjs');
  for(const [name,form] of Object.entries({buyucu:'staff',avci:'axe',stratejist:'sword',pilot:'hammer',nisanci:'bow'})){
    const rig=forge(name);
    assert.equal(rig.form,form);
    assert.equal(rig.skeleton.bones.length,17);
    for(const mesh of rig.root.children.filter(m=>m.isSkinnedMesh)){
      const attrs=mesh.geometry.attributes;
      assert.equal(attrs.skinWeight.count,attrs.position.count);
      for(let i=0;i<attrs.skinWeight.count;i++)assert.ok(Math.abs(attrs.skinWeight.getX(i)+attrs.skinWeight.getY(i)-1)<1e-6);
    }
    const arm=rig.skeleton.getBoneByName('arm-1');
    rig.pose(0,'idle',0,0);const rest=arm.rotation.x;
    rig.pose(0,'attack',.5,0);assert.ok(arm.rotation.x>rest+1);
    rig.pose(0,'attack',1,0);assert.ok(Math.abs(arm.rotation.x-rest)<.001);
    rig.dispose();
  }
});
test('Kuşanılan eşyalar 3D modele yansır ve çıkarılınca sınıf silahı geri gelir',async()=>{
  const {forge}=await import('../public/arena-rig.mjs');
  const u={wallet:{gold:2000}},store={save(){}};
  shop.buy(store,u,'cloak-sun');
  shop.buy(store,u,'weapon-thunder');
  const dressed=forge('nisanci',shop.equipped(u));
  assert.equal(dressed.form,'hammer');
  shop.equip(store,u,'weapon',null);
  const normal=forge('nisanci',shop.equipped(u));
  assert.equal(normal.form,'bow');
  dressed.dispose();normal.dispose();
});
