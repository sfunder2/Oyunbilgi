'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const map=require('../src/conquest-map');
test('30 unique territories across six continents; ownership cannot be overwritten',()=>{
 const board=map.create();assert.equal(board.length,30);assert.equal(new Set(board.map(t=>t.id)).size,30);assert.equal(new Set(board.map(t=>t.continent)).size,6);
 for(let i=1;i<=30;i++){const id=map.target(board,i);assert.notEqual(id,null);assert.equal(map.settle(board,id,i%2?'A':'B'),true);assert.equal(map.settle(board,id,'B'),false);}
 assert.equal(map.target(board,31),null);const s=map.snapshot(board,null,null);assert.equal(s.tiles.filter(t=>t.owner==='A').length,15);assert.equal(s.continents.reduce((n,c)=>n+c.A+c.B,0),30);
});
test('ties remain neutral and snapshots cannot mutate server state',()=>{const b=map.create();assert.equal(map.settle(b,0,null),false);const s=map.snapshot(b,0,null);s.tiles[0].owner='B';assert.equal(b[0].owner,null);});
test('browser script parses and markup contains both conquest surfaces',()=>{const publicDir=path.join(__dirname,'../public');assert.doesNotThrow(()=>new vm.Script(fs.readFileSync(path.join(publicDir,'arena-world.js'),'utf8')));const h=fs.readFileSync(path.join(publicDir,'index.html'),'utf8');for(const id of ['empireMap','empireResult','skillTree'])assert.ok(h.includes('id="'+id+'"'));});
