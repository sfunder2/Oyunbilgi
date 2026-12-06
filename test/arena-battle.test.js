'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {hit,bossState,pass}=require('../src/arena-progression');
test('boss critical hit on third correct answer, wrong answer resets streak',()=>{let s=bossState(900,0,0);for(let i=0;i<3;i++)s=hit(s.hp,s.streak,{correct:true,points:100});assert.equal(s.hp,550);assert.equal(s.damage,150);assert.equal(s.phase,2);s=hit(s.hp,s.streak,{correct:false,points:0});assert.equal(s.streak,0);assert.equal(s.hp,550);});
test('boss damage capped at remaining health',()=>{const s=hit(20,2,{correct:true,points:150});assert.equal(s.hp,0);assert.equal(s.damage,20);assert.equal(s.phase,4);});
test('season track has fifty milestones, no fake progression',()=>{assert.equal(pass(0).level,0);assert.equal(pass(199).tiers[0].unlocked,false);assert.equal(pass(200).tiers[0].unlocked,true);assert.equal(pass(10000).tiers.filter(t=>t.unlocked).length,50);assert.equal(pass(12000).level,50);});
test('battle client parses and both UI anchors exist',()=>{const dir=path.join(__dirname,'../public');assert.doesNotThrow(()=>new vm.Script(fs.readFileSync(path.join(dir,'arena-battle.js'),'utf8')));const html=fs.readFileSync(path.join(dir,'index.html'),'utf8');assert.match(html,/id="bossWorld"/);assert.match(html,/id="battlePass"/);});
