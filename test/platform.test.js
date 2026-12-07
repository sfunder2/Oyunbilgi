'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {modeConfig,elo,rank,profile,recordProgress,recommend,friendRequest,acceptFriend}=require('../src/platform');
test('mode presets and invalid fallback',()=>{assert.equal(modeConfig('sprint').questionMs,8000);assert.equal(modeConfig('__proto__').rounds,5);});
test('rating is symmetric and draws equal',()=>{assert.equal(elo(1000,1000,1),1012);assert.equal(elo(1000,1000,0),988);assert.equal(elo(1000,1000,.5),1000);assert.equal(rank(1800),'Şampiyon');assert.equal(rank(1200),'Gümüş');assert.equal(rank(1250),'Altın');});
test('solo earns XP without rating changes and category coaching',()=>{const u={username:'A',stats:{matches:1,wins:0,answered:2,correct:1}};recordProgress({mode:'solo',winner:null,teams:[{id:'A',members:[{username:'A',correct:1,categories:{Tarih:{correct:0,total:1}}}]}]},()=>u);const p=profile(u);assert.equal(p.xp,20);assert.equal(p.rating,1000);assert.equal(recommend(p)[0].category,'Tarih');});
test('friendship requires recipient acceptance',()=>{const a={username:'A'},b={username:'B'},store={data:{},save(){}};friendRequest(store,'A','B');const id=store.data.friendRequests[0].id;assert.throws(()=>acceptFriend(store,a,id,()=>a));acceptFriend(store,b,id,()=>a);assert.deepEqual(a.platform.friends,['B']);assert.deepEqual(b.platform.friends,['A']);});
