'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=n=>fs.readFileSync(path.join(__dirname,'../public',n),'utf8');
test('Arena art pack contains all six portraits and linked stylesheet',()=>{const svg=read('arena-portraits.svg');for(let i=0;i<6;i++)assert.ok(svg.includes('id="hero'+i+'"'));assert.match(read('index.html'),/arena-art-pack\.css\?v=\d+/);assert.doesNotThrow(()=>new vm.Script(read('arena-showcase.js')));assert.match(read('arena-showcase.js'),/arena-portraits\.svg#hero/);});
