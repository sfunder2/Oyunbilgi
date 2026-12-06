'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const map=require('../src/conquest-map');
test('adjacency symmetric and expansion restricted to borders',()=>{const b=map.create();for(const t of b)for(const n of map.neighbors(t.id))assert.ok(map.neighbors(n).includes(t.id));assert.equal(map.legal(b,'A').length,30);assert.ok(map.transfer(b,0,'A'));assert.deepEqual(map.legal(b,'A').sort((a,b)=>a-b),map.neighbors(0).sort((a,b)=>a-b));assert.equal(map.transfer(b,29,'A'),false);});
test('enemy territory can be captured and continent bonus follows ownership',()=>{const b=map.create();for(const id of [0,1,2,3,4])assert.ok(map.transfer(b,id,'A'));assert.equal(map.strength(b,'A'),7);assert.ok(map.transfer(b,5,'B'));assert.ok(map.transfer(b,1,'B'));assert.equal(map.strength(b,'A'),4);assert.equal(map.strength(b,'B'),2);});
