'use strict';
const test = require('node:test');
const assert = require('node:assert');
const shop = require('../src/shop');
const duel = require('../src/duel');

const store = () => ({ data: {}, save() {} });
const T = Date.parse('2026-12-07T12:00:00Z');

test('maç ödülü: altın formülü, günlük sınır ve sandık', () => {
  const u = { username: 'aaa' };
  assert.deepStrictEqual(shop.award(u, { correct: 5, won: true }, T), { gold: 25, chest: false, capped: false });
  assert.deepStrictEqual(shop.award(u, { correct: 0, bossDefeated: true }, T), { gold: 30, chest: false, capped: false });
  assert.strictEqual(shop.award(u, { correct: 1 }, T).chest, true);
  assert.strictEqual(u.wallet.chests, 1);
  for (let i = 0; i < 30; i++) shop.award(u, { correct: 15, won: true }, T);
  assert.strictEqual(u.wallet.today.gold, shop.DAILY_CAP);
  assert.strictEqual(u.wallet.gold, shop.DAILY_CAP);
  assert.strictEqual(u.wallet.chests, shop.MAX_CHESTS);
  const next = shop.award(u, { correct: 3 }, T + 86400000);
  assert.strictEqual(next.gold, 11);
});

test('satın alma, kuşanma ve doğrulama', () => {
  const u = { username: 'aaa', wallet: { gold: 160 } };
  assert.throws(() => shop.buy(store(), u, 'fx-storm'), /Yeterli altının yok/);
  assert.throws(() => shop.buy(store(), u, 'yok'), /Böyle bir eşya yok/);
  const s = shop.buy(store(), u, 'fx-frost');
  assert.strictEqual(s.gold, 10);
  assert.deepStrictEqual(s.equipped, { fx: { id: 'fx-frost', name: 'Buz Kesiği', color: '#7fe3ff' } });
  assert.throws(() => shop.buy(store(), u, 'fx-frost'), /zaten sende/);
  assert.throws(() => shop.equip(store(), u, 'fx', 'fx-ember'), /sende değil/);
  assert.throws(() => shop.equip(store(), u, 'ring', 'fx-frost'), /yuvaya takılamaz/);
  assert.deepStrictEqual(shop.equip(store(), u, 'fx', null).equipped, {});
});

test('sandık: eşya ya da altın verir, sandıksız açılmaz', () => {
  const u = { username: 'aaa', wallet: { chests: 2 } };
  const item = shop.openChest(store(), u, () => 0.1);
  assert.strictEqual(item.reward.kind, 'item');
  assert.ok(u.wallet.owned.includes(item.reward.item.id));
  assert.notStrictEqual(item.reward.item.rarity, 'destansı');
  const gold = shop.openChest(store(), u, () => 0.9);
  assert.strictEqual(gold.reward.kind, 'gold');
  assert.ok(gold.reward.gold >= 40 && gold.reward.gold <= 120);
  assert.throws(() => shop.openChest(store(), u), /sandığın yok/);
});

test('düello kuşanılan efekti ve unvanı taşır', () => {
  const look = { fx: { color: '#7fe3ff' }, title: { name: 'Bilge' } };
  const s = duel.state([{ id: 'A', name: 'A', score: 0, members: [{ look }] }, { id: 'B', name: 'B', score: 0, members: [{}] }], 100);
  assert.deepStrictEqual([s.teams[0].fx, s.teams[0].title, s.teams[1].fx], ['#7fe3ff', 'Bilge', undefined]);
});

test('/api/shop uçları oturum ister ve satın alır', async () => {
  const { createApp } = require('../src/app');
  const ctx = createApp({});
  await new Promise((r) => ctx.server.listen(0, r));
  const url = 'http://localhost:' + ctx.server.address().port;
  try {
    const post = (p, body, token) => fetch(url + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
    assert.strictEqual((await fetch(url + '/api/shop')).status, 401);
    const { token } = await (await post('/api/register', { username: 'tuccar', password: 'gizli123' })).json();
    ctx.auth.getUser('tuccar').wallet = { gold: 500 };
    const bought = await (await post('/api/shop/buy', { id: 'ring-jade' }, token)).json();
    assert.strictEqual(bought.gold, 300);
    assert.strictEqual(bought.equipped.ring.id, 'ring-jade');
    assert.strictEqual((await post('/api/shop/chest', {}, token)).status, 400);
  } finally {
    ctx.io.close();
  }
});
