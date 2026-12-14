'use strict';
// Merkezi XP ödülü: her eylem XP verir, sınırlar ve azalan getiri kötüye kullanımı keser.
const test = require('node:test');
const assert = require('node:assert');
const xp = require('../src/xp');
const { createApp } = require('../src/app');

const T0 = Date.parse('2026-12-14T09:00:00Z');
const fresh = () => ({ username: 'aaa', stats: {} });

test('maç XP: katılım + doğru başına + galibiyet ve boss bonusu', () => {
  const u = fresh();
  assert.strictEqual(xp.grant(u, 'match', { correct: 3 }, T0).xp, 40);
  assert.strictEqual(xp.grant(u, 'match', { correct: 3, won: true, bossDefeated: true }, T0).xp, 90);
  assert.strictEqual(u.platform.xp, 130);
  assert.strictEqual(xp.grant(u, 'bilinmeyen', {}, T0), null);
});

test('günlük sınırlar, tek seferlik ödüller ve bekleme süresi', () => {
  const u = fresh();
  assert.ok(xp.grant(u, 'daily_login', {}, T0));
  assert.strictEqual(xp.grant(u, 'daily_login', {}, T0 + 1000), null, 'günde bir kez');
  assert.ok(xp.grant(u, 'daily_login', {}, T0 + 86400000), 'ertesi gün yeniden');

  assert.strictEqual(xp.grant(u, 'rpg_region', { key: 'koy' }, T0).xp, 25);
  assert.strictEqual(xp.grant(u, 'rpg_region', { key: 'koy' }, T0 + 86400000 * 3), null, 'bölge bir kez');

  // Hikâye cevapları: 2,5 sn bekleme ve günde en fazla 100 XP
  let t = T0, total = 0;
  assert.ok(xp.grant(u, 'rpg_answer', {}, t));
  assert.strictEqual(xp.grant(u, 'rpg_answer', {}, t + 500), null, 'çok hızlı');
  total = 5;
  for (let i = 0; i < 40; i++) { t += 3000; total += xp.grant(u, 'rpg_answer', {}, t)?.xp || 0; }
  assert.strictEqual(total, 100);
});

test('günlük toplam yükseldikçe kazanç azalır', () => {
  const u = fresh();
  let t = T0;
  // Boss + galibiyet + 60 doğru: 660 ham XP; üçüncü maç SOFT_CAP'i (1500) aşar
  const gains = [];
  for (let i = 0; i < 8; i++) gains.push(xp.grant(u, 'match', { correct: 60, won: true, bossDefeated: true }, (t += 1000)).xp);
  assert.deepStrictEqual(gains.slice(0, 2), [660, 660]);
  assert.strictEqual(gains[2], 180 + 240, 'SOFT_CAP sınırında yarı fiyata geçiş');
  assert.strictEqual(gains[3], 330);
  assert.strictEqual(gains[5], 165, 'HARD_CAP üstünde dörtte bir');
  const next = xp.grant(u, 'match', { correct: 1 }, t + 86400000);
  assert.strictEqual(next.xp, 20, 'yeni günde tam kazanç');
});

test('seviye atlama bildirimi', () => {
  const u = fresh();
  const g = xp.grant(u, 'match', { correct: 19 }, T0); // 200 XP = seviye 2
  assert.strictEqual(g.level, 2);
  assert.strictEqual(g.levelUp, true);
});

test('Hikâye olayları sunucudaki listeyle doğrulanır', () => {
  const u = fresh();
  assert.strictEqual(xp.rpg(u, { event: 'battle', id: 'hafiz', result: 'yenildi' }, T0).xp, 40);
  assert.strictEqual(xp.rpg(u, { event: 'battle', id: 'hafiz', result: 'affedildi' }, T0), null, 'aynı savaş bir kez');
  assert.throws(() => xp.rpg(u, { event: 'battle', id: 'uydurma' }, T0), /Geçersiz savaş/);
  assert.throws(() => xp.rpg(u, { event: 'region', id: 'bahce' }, T0), /Geçersiz bölge/);
  assert.throws(() => xp.rpg(u, { event: 'xp', amount: 99999 }, T0), /Geçersiz olay/);
  assert.strictEqual(xp.rpg(u, { event: 'ending' }, T0).xp, 150);
});

test('HTTP: giriş, günlük sorular ve Hikâye XP verir; /api/xp bugünü özetler', async () => {
  const clock = { t: T0 };
  const srv = createApp({ now: () => clock.t });
  await new Promise((r) => srv.server.listen(0, r));
  const url = `http://localhost:${srv.server.address().port}`;
  const call = async (token, method, path, body) => {
    const res = await fetch(url + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json() };
  };
  try {
    const token = (await call(null, 'POST', '/api/register', { username: 'oyuncu', password: 'gizli123' })).body.token;
    const me = await call(token, 'GET', '/api/me');
    assert.strictEqual(me.body.xpGrant.xp, 15);
    assert.strictEqual((await call(token, 'GET', '/api/me')).body.xpGrant, null);

    await call(token, 'POST', '/api/daily/start');
    const qs = srv.daily.questionsFor(srv.daily.istanbulDay());
    let last;
    for (const q of qs) { clock.t += 1000; last = await call(token, 'POST', '/api/daily/answer', { choice: q.answer }); }
    assert.strictEqual(last.body.done, true);
    assert.strictEqual(last.body.xpGrant.xp, 20 + 100 + 50 + 5, 'tam doğru + kusursuz + 1 günlük seri');

    const rpg = await call(token, 'POST', '/api/xp/rpg', { event: 'battle', id: 'bocek', result: 'yenildi' });
    assert.strictEqual(rpg.body.xpGrant.xp, 50);
    assert.strictEqual((await call(token, 'POST', '/api/xp/rpg', { event: 'battle', id: '__proto__' })).status, 400);
    assert.strictEqual((await call(null, 'POST', '/api/xp/rpg', { event: 'answer' })).status, 401);

    const today = (await call(token, 'GET', '/api/xp')).body;
    assert.strictEqual(today.xp, 15 + 175 + 50);
    assert.strictEqual(srv.auth.getUser('oyuncu').platform.xp, 240);
  } finally {
    srv.server.closeAllConnections?.();
    await new Promise((r) => srv.server.close(r));
    srv.io?.close?.();
  }
});
