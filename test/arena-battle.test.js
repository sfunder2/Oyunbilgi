'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {resolveHit,bossState,pass}=require('../src/arena-progression');
test('boss critical hit on third correct answer, wrong answer resets streak',()=>{let s=bossState(900,0,0);for(let i=0;i<3;i++)s=resolveHit(s,{correct:true,points:100});assert.equal(s.hp,550);assert.equal(s.damage,150);assert.equal(s.phase,2);s=resolveHit(s,{correct:false,points:0});assert.equal(s.streak,0);assert.equal(s.hp,550);});
test('boss damage capped at remaining health',()=>{const s=resolveHit(bossState(20,2,0),{correct:true,points:150});assert.equal(s.hp,0);assert.equal(s.damage,20);assert.equal(s.phase,4);});
test('season track has fifty milestones, no fake progression',()=>{assert.equal(pass(0).level,0);assert.equal(pass(199).tiers[0].unlocked,false);assert.equal(pass(200).tiers[0].unlocked,true);assert.equal(pass(10000).tiers.filter(t=>t.unlocked).length,50);assert.equal(pass(12000).level,50);});
test('battle client parses and both UI anchors exist',()=>{const dir=path.join(__dirname,'../public');assert.doesNotThrow(()=>new vm.Script(fs.readFileSync(path.join(dir,'arena-battle.js'),'utf8')));const html=fs.readFileSync(path.join(dir,'index.html'),'utf8');assert.match(html,/id="bossWorld"/);assert.match(html,/id="battlePass"/);});

test('frost shield tracks consecutive answers and stays broken', () => {
  const correct = { correct: true, points: 100 };
  const first = resolveHit(bossState(900, 0, 0, 'frost'), correct);
  assert.equal(first.hp, 900);
  assert.equal(first.impact, 'block');
  assert.equal(first.shield.charge, 1);
  const wrong = resolveHit(first, { correct: false });
  assert.equal(wrong.shield.charge, 0);
  const broken = resolveHit(resolveHit(wrong, correct), correct);
  assert.equal(broken.impact, 'shatter');
  assert.equal(broken.hp, 800);
  assert.equal(resolveHit(broken, null).shield.active, false);
});

test('flame armor yields to a critical and the shadow mark clears on a hit', () => {
  const correct = { correct: true, points: 100 };
  const armor = resolveHit(bossState(290, 0, 0), correct);
  assert.equal(armor.impact, 'armor');
  assert.equal(armor.damage, 50);
  assert.equal(resolveHit(resolveHit(armor, correct), correct).damage, 150);
  const marked = resolveHit(bossState(900, 0, 0, 'shadow'), null);
  assert.equal(marked.marked, true);
  const dispel = resolveHit(marked, correct);
  assert.equal(dispel.impact, 'dispel');
  assert.equal(dispel.damage, 50);
  assert.equal(dispel.marked, false);
  assert.equal(resolveHit(dispel, correct).damage, 100);
});
