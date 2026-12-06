'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { achievements, ladder, profile } = require('../src/progress');
const { leagueOf } = require('../src/ranking');
const { createApp } = require('../src/app');

const user = (stats = {}, daily = {}) => ({ username: 'deneme', stats: { matches: 0, wins: 0, correct: 0, answered: 0, points: 0, elo: 1000, ...stats }, daily });

test('Şampiyon ligi 1750 ELO ile başlar', () => {
  assert.strictEqual(leagueOf(1749).name, 'Elmas');
  assert.strictEqual(leagueOf(1750).name, 'Şampiyon');
});

test('lig merdiveni: sıradaki lig ve ilerleme', () => {
  const l = ladder(1175);
  assert.strictEqual(l.current, 'Gümüş');
  assert.strictEqual(l.next.name, 'Altın');
  assert.strictEqual(l.next.remaining, 75);
  assert.ok(l.progress > 0.4 && l.progress < 0.6);
  assert.strictEqual(l.steps[0].name, 'Bronz');
  assert.strictEqual(l.steps[l.steps.length - 1].name, 'Şampiyon');
  const top = ladder(2000);
  assert.strictEqual(top.next, null);
  assert.strictEqual(top.progress, 1);
});

test('başarılar sayaçlardan türer; gizli olanlar kazanılana kadar saklanır', () => {
  const fresh = achievements(user());
  assert.ok(fresh.every((a) => !a.done));
  const hidden = fresh.filter((a) => a.hidden);
  assert.ok(hidden.length >= 2);
  assert.ok(hidden.every((a) => a.name === 'Gizli başarı' && a.icon === '❓'));
  const done = achievements(user({ matches: 12, wins: 10, elo: 1300, bestWinStreak: 5 }, { perfects: 1 }));
  const byId = Object.fromEntries(done.map((a) => [a.id, a]));
  assert.ok(byId.first_match.done && byId.ten_wins.done && byId.gold.done);
  assert.ok(!byId.diamond.done);
  assert.strictEqual(byId.perfect_daily.name, 'Kusursuz'); // gizli ama kazanıldı → açığa çıkar
  assert.ok(byId.unbeaten.done);
});

test('profil: kategori isabeti ve ELO geçmişi', () => {
  const p = profile(user({ elo: 1100, eloHistory: [{ t: 'x', elo: 1016 }] }), { xp: 120, level: 1, categories: { Retro: { correct: 3, total: 4 }, Boş: { correct: 0, total: 0 } } });
  assert.strictEqual(p.categories.length, 1);
  assert.strictEqual(p.categories[0].accuracy, 75);
  assert.strictEqual(p.eloHistory.length, 1);
  assert.strictEqual(p.league, 'Gümüş');
});

test('/api/profile giriş ister ve oyuncunun profilini döndürür', async () => {
  const srv = createApp({});
  await new Promise((r) => srv.server.listen(0, r));
  const url = `http://localhost:${srv.server.address().port}`;
  try {
    assert.strictEqual((await fetch(`${url}/api/profile`)).status, 401);
    const reg = await (await fetch(`${url}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'profil1', password: 'gizli123' }) })).json();
    const res = await fetch(`${url}/api/profile`, { headers: { Authorization: `Bearer ${reg.token}` } });
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.username, 'profil1');
    assert.strictEqual(body.ladder.current, 'Gümüş' === body.league ? 'Gümüş' : body.league);
    assert.ok(Array.isArray(body.achievements) && body.achievements.length >= 10);
  } finally { srv.io.close(); }
});
