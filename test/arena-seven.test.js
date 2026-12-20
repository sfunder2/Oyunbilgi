'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createTeams} = require('../src/teams');
const shop = require('../src/shop');

test('Kupa Türkiye pazartesi sınırını, eşitliği ve günlük sınırı korur', () => {
  const duel = (day,winner,status='finished') => ({
    day, status, result:{winner}, a:{teamId:'a',name:'Ay'}, b:{teamId:'b',name:'Güneş'}
  });
  const store = {data:{teams:{a:{id:'a', members:['ada']}},duels:[
    duel('2026-12-20','a'), duel('2026-12-21','b','scheduled'),
    duel('2026-12-21','draw'), duel('2026-12-21','b')
  ]}};
  let time = Date.parse('2026-12-20T20:59Z');
  const teams = createTeams({store,now:()=>time});
  assert.equal(teams.weeklyCup('ada').leaders[0].points,3);
  time += 60000;
  const cup = teams.weeklyCup('ada');
  assert.equal(cup.monday,'2026-12-21');
  assert.equal(cup.sunday,'2026-12-27');
  assert.equal(cup.previous[0].name,'Ay');
  assert.equal(cup.leaders[0].mine,true);
  assert.deepEqual(cup.leaders.map(x=>[x.rank,x.points,x.played]),[[1,1,1],[1,1,1]]);
});

test('Zafer sandığı günlük tek hak, normal sandık ilerlemesi bağımsız', () => {
  const u = {};
  const t = Date.parse('2026-12-20T20:59Z');
  shop.award(u,{won:true},t);
  shop.award(u,{won:true},t);
  assert.equal(u.wallet.chests,1);
  assert.equal(shop.award(u,{bossDefeated:true},t+60000).chestCount,2);
  assert.equal(u.wallet.chests,3);
  assert.equal(u.wallet.progress,0);
});

test('Silah ve kostüm ayrı kuşanılır, sahiplik ve yuva doğrulanır', () => {
  const store = {save(){}}, user = {wallet:{gold:300}};
  shop.buy(store,user,'weapon-tide');
  shop.buy(store,user,'cloak-amber');
  assert.equal(shop.equipped(user).weapon.id,'weapon-tide');
  assert.throws(()=>shop.equip(store,user,'weapon','weapon-rose'));
  assert.throws(()=>shop.equip(store,user,'weapon','cloak-amber'));
  shop.equip(store,user,'cloak',null);
  assert.equal(shop.equipped(user).cloak,undefined);
});
