'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
test('atmosphere script compiles and interface has opt-in controls',()=>{const dir=path.join(__dirname,'../public');const read=n=>fs.readFileSync(path.join(dir,n),'utf8');assert.doesNotThrow(()=>new vm.Script(read('arena-atmosphere.js')));assert.doesNotThrow(()=>new vm.Script(read('app.js')));assert.match(read('index.html'),/id="atmosphereBtn"[^>]*aria-pressed="false"/);assert.match(read('arena-atmosphere.css'),/prefers-reduced-motion/);});
