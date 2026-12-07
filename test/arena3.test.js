'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Room}=require('../src/game');
const questions=require('../src/questions');
const season=require('../src/season');
const personal=require('../src/personalization');
const radar=require('../src/radar-topics');
const media=require('../src/media-questions');
const tournaments=require('../src/tournaments');
test('royale eliminates after two incorrect answers, preserves a surviving winner',()=>{
 const events=[];let summary;
 const room=new Room({code:'TEST',mode:'royale',host:'aaa',config:{introMs:0,revealMs:100000,questionMs:100000,rounds:1,questionsPerRound:3},emit:(e,d)=>events.push([e,d]),onFinish:s=>summary=s});
 try{room.join('aaa');room.join('bbb');room.start('aaa');for(let i=0;i<2;i++){const q=room.current.q;room.answer('aaa',q.answer);room.answer('bbb',(q.answer+1)%q.options.length);if(i===0){clearTimeout(room.timer);room.questionIndex++;room.askQuestion();}}assert.equal(room.players.get('bbb').eliminated,true);assert.equal(room.players.get('aaa').lives,2);room.finish();assert.equal(summary.winner,room.players.get('aaa').team);assert.equal(summary.totalQuestions,2);}finally{room.stop();}
});
test('boss reduces HP on correct answer and blocks jokers',()=>{const r=new Room({code:'BOSS',mode:'solo',host:'aaa',config:{variant:'boss',questionMs:100000,revealMs:100000},emit(){}});try{r.join('aaa');r.start('aaa');assert.throws(()=>r.useJoker('aaa','skip'));r.answer('aaa',r.current.q.answer);assert.ok(r.bossHP<900);}finally{r.stop();}});
test('media has four local categories and carries actual clues without exposing answer field in live payload',()=>{const cats=media.dynamic();assert.equal(Object.keys(cats).length,4);for(const load of Object.values(cats))for(const row of load()){assert.equal(row.length,5);assert.equal(new Set(row.slice(1)).size,4);assert.ok(row.image||row.audio);}const rounds=questions.buildRounds(6,3,()=>.4,'media');assert.ok(rounds.length>=4);assert.ok(rounds.flatMap(r=>r.questions).every(q=>q.image||q.audio));const r=new Room({code:'MED',mode:'solo',host:'aaa',config:{variant:'media',questionMs:100000},emit(){}});try{r.join('aaa');r.start('aaa');const payload=r.questionPayload();assert.ok(payload.image||payload.audio);assert.equal(Object.hasOwn(payload,'answer'),false);}finally{r.stop();}});
test('season month boundary, no solo farming, unlocked cosmetics persist',()=>{const store={data:{},save(){}};const u={username:'aaa',stats:{},platform:{categories:{'FPS ve Nişancı':{correct:40,total:50}}}};const now=Date.UTC(2026,11,31,20,59);const summary={mode:1,winner:'A',teams:[{id:'A',members:[{username:'aaa',points:3000}]}]};season.record(store,summary,now);season.record(store,{...summary,mode:'solo'},now);assert.equal(season.snapshot(store,'aaa',now).me.points,3000);assert.equal(season.bounds(now+60000).id,'2027-01');assert.equal(personal.skills(u)[0].level,3);personal.save(store,u,{favorites:['minecraft'],equipped:'gold'},now+60000);assert.equal(personal.snapshot(store,u,now+60000).equipped,'gold');assert.throws(()=>personal.save(store,u,{equipped:'legend'},now));});
test('radar topics validate and produce distinct playable questions',()=>{assert.equal(radar.resolve('__proto__'),null);const rounds=radar.rounds(questions.BANK,'minecraft',questions.shuffle,questions.makeQuestion,()=>.5);assert.ok(rounds.length);assert.ok(rounds.flatMap(r=>r.questions).every(q=>/minecraft/i.test(q.text)));});
test('32 player bracket accepts exactly 32 distinct entrants',()=>{const store={data:{},save(){}};const t=tournaments.create(store,'p0','Arena Cup',32);for(let i=1;i<32;i++)tournaments.join(store,t.id,'p'+i);assert.equal(t.status,'playing');assert.equal(t.rounds[0].length,16);});


test('earned inventory frames stay equipped after the season changes', () => {
  const store = { data: {}, save() {} };
  const user = { username: 'arena', stats: {} };
  const now = Date.UTC(2026, 11, 31, 20, 59);
  assert.throws(() => personal.save(store, user, { equipped: 'frost' }, now), /henüz açılmadı/);
  season.record(store, { mode: 1, winner: 'A', teams: [{ id: 'A', members: [{ username: user.username, points: 4000 }] }] }, now);
  const inventory = personal.save(store, user, { equipped: 'frost' }, now);
  assert.equal(inventory.pass.tiers[19].rewardId, 'frost');
  assert.equal(inventory.rewards.find(item => item.id === 'frost').unlocked, true);
  assert.equal(personal.snapshot(store, user, now + 60000).equipped, 'frost');
});
