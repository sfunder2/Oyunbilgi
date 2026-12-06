'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=n=>fs.readFileSync(path.join(__dirname,'../public',n),'utf8');
test('Arena 3.1 markup: unique IDs, valid navigation targets and all seven modes',()=>{
 const html=read('index.html');
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length);
 for(const [,target] of html.matchAll(/data-(?:goto|ux-go)="([^"]+)"/g))assert.ok(ids.includes(target),target);
 const variants=[...html.matchAll(/data-variant="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(variants,['classic','sprint','marathon','conquest','royale','boss','media']);
 for(const id of ['options','dOptions','roomList','homeMe','favoriteChoices','seasonBoard','cupForm','radarTopic','joinForm','quickForm','modeCards','uxPageHead'])assert.ok(ids.includes(id),id);
});
test('Arena browser scripts compile and stylesheet is linked',()=>{
 const html=read('index.html');
 assert.match(html,/href="arena-ux\.css\?v=1"/);
 assert.doesNotThrow(()=>new vm.Script(read('app.js')));
 assert.doesNotThrow(()=>new vm.Script(read('arena-media.js')));
 assert.match(read('arena-ux.css'),/prefers-reduced-motion/);
});
