const test=require('node:test');
const assert=require('node:assert/strict');
const mod=import('../public/avci-arpg/graphics.mjs');
test('invalid graphics preference defaults to auto',async()=>{
 const {validPreset}=await mod;
 for(const p of [null,'__proto__','unknown','constructor',undefined])assert.equal(validPreset(p),'auto');
 for(const p of ['auto','performance','balanced','high','ultra'])assert.equal(validPreset(p),p);
});
test('high DPI can use additional native pixels; balanced is sharper on phones within its budget',async()=>{
 const {renderSize}=await mod;
 assert.deepEqual(renderSize(390,844,3,true,'balanced'),{width:585,height:1266});
 assert.deepEqual(renderSize(390,844,3,true,'ultra'),{width:1170,height:2532});
 assert.deepEqual(renderSize(1366,768,2,false,'high'),{width:2732,height:1536});
 assert.deepEqual(renderSize(1920,1080,1,false,'ultra'),{width:1920,height:1080});
});
test('large canvases are bounded and proportional, including extreme landscape',async()=>{
 const {renderSize,PRESETS}=await mod;
 for(const [w,h] of [[7680,4320],[10000,200],[390,844],[2560,1440]])for(const mobile of [true,false])for(const p of Object.keys(PRESETS)){
   const s=renderSize(w,h,4,mobile,p),budget=PRESETS[p][mobile?'touch':'desktop'][1];
   assert.ok(s.width<=4096 && s.height<=4096 && s.width*s.height<=budget);
   assert.ok(Math.abs(s.width/w-s.height/h)<1/Math.min(w,h));
 }
});
test('auto quality has slow-down and recovery hysteresis, but never auto-selects ultra',async()=>{
 const {nextAutoTier}=await mod;
 assert.equal(nextAutoTier('balanced',2,0),'balanced');
 assert.equal(nextAutoTier('balanced',3,0),'performance');
 assert.equal(nextAutoTier('performance',20,0),'performance');
 assert.equal(nextAutoTier('performance',0,11),'performance');
 assert.equal(nextAutoTier('performance',0,12),'balanced');
 assert.equal(nextAutoTier('balanced',0,12),'high');
 assert.equal(nextAutoTier('high',0,12),'high');
});
