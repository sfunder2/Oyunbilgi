const test=require('node:test');
const assert=require('node:assert/strict');
const mod=import('../public/avci-arpg/replay.mjs');
const store=()=>{const m=new Map();return {getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v)};};
test('first win and record goals, isolated by region and class',async()=>{
 const {readRecord,recordRun,challengeFor,challengeProgress}=await mod;
 const s=store(), run={kills:20,seconds:120,level:4,success:false};
 assert.equal(challengeFor(null).kind,'win');
 assert.equal(recordRun(s,'mezarlik','savasci',run).achieved,false);
 assert.equal(recordRun(s,'mezarlik','savasci',{...run,kills:44,success:true}).achieved,true);
 const rec=readRecord(s,'mezarlik','savasci');assert.deepEqual(rec,{kills:44,seconds:120,level:4,won:true});
 const challenge=challengeFor(rec);assert.equal(challenge.target,45);assert.equal(challengeProgress(challenge,46),'45 / 45 düşman');
 assert.equal(recordRun(s,'mezarlik','savasci',{...run,kills:45}).achieved,true);
 assert.equal(readRecord(s,'donmus-orman','savasci'),null);assert.equal(readRecord(s,'mezarlik','buyucu'),null);
});
test('invalid results do not create records; blocked storage is handled',async()=>{
 const {recordRun,readRecord}=await mod;
 const s=store();assert.equal(recordRun(s,'mezarlik','savasci',{kills:20}),null);
 assert.equal(readRecord(s,'mezarlik','savasci'),null);
 const valid={kills:1,seconds:5,level:1,success:false};
 assert.equal(recordRun(null,'mezarlik','savasci',valid).persisted,false);
});
