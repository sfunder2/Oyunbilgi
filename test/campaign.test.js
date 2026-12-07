'use strict';
const test = require('node:test');
const assert = require('node:assert');
const campaign = require('../src/campaign');
const { Room } = require('../src/game');

test('bölümler sırayla açılır, diyar boss ile tamamlanır', () => {
  const u = { username: 'aaa' };
  let s = campaign.snapshot(u);
  assert.strictEqual(s.realms.length, 6);
  assert.deepStrictEqual(s.realms[0].stages.map((x) => x.unlocked), [true, false, false, false, false]);
  assert.strictEqual(s.realms[1].unlocked, false);
  assert.throws(() => campaign.stageConfig(u, 0, 1), /açılmadı/);
  assert.throws(() => campaign.stageConfig(u, 9, 0), /Geçersiz/);
  const first = campaign.stageConfig(u, 0, 0);
  assert.strictEqual(first.variant, 'campaign');
  assert.strictEqual(first.enemy.name, 'Kırağı Yavrusu');
  for (let st = 0; st < 4; st++) campaign.record(u, { campaign: { realm: 0, stage: st }, variant: 'campaign', enemyDefeated: true, totalQuestions: 5 }, { correct: 5 });
  const boss = campaign.stageConfig(u, 0, 4);
  assert.deepStrictEqual([boss.variant, boss.bossId], ['boss', 'frost']);
  const r = campaign.record(u, { campaign: { realm: 0, stage: 4 }, variant: 'boss', bossDefeated: true, totalQuestions: 15 }, { correct: 14 });
  assert.deepStrictEqual([r.won, r.stars, r.first, r.gold], [true, 2, true, campaign.FIRST_CLEAR_GOLD.boss]);
  s = campaign.snapshot(u);
  assert.strictEqual(s.realms[0].complete, true);
  assert.strictEqual(s.realms[1].unlocked, true);
  assert.strictEqual(s.totalStars, 14);
  assert.strictEqual(u.wallet.gold, 4 * campaign.FIRST_CLEAR_GOLD.battle + campaign.FIRST_CLEAR_GOLD.boss);
});

test('yıldızlar ve tekrar oynama: en iyi sonuç kalır, altın bir kez verilir', () => {
  assert.deepStrictEqual([campaign.starsFor(false, 0), campaign.starsFor(true, 0), campaign.starsFor(true, 1), campaign.starsFor(true, 3)], [0, 3, 2, 1]);
  const u = { username: 'aaa' };
  const sum = { campaign: { realm: 0, stage: 0 }, variant: 'campaign', enemyDefeated: true, totalQuestions: 5 };
  assert.strictEqual(campaign.record(u, sum, { correct: 3 }).stars, 1);
  const again = campaign.record(u, sum, { correct: 5 });
  assert.deepStrictEqual([again.stars, again.best, again.first, again.gold], [3, 3, false, 0]);
  const lost = campaign.record(u, { ...sum, enemyDefeated: false }, { correct: 1 });
  assert.deepStrictEqual([lost.won, lost.best], [false, 3]);
});

test('macera savaşı: doğru cevap düşmana hasar verir, can bitince maç biter', () => {
  const events = [];
  let summary = null;
  const cfg = campaign.stageConfig({ username: 'aaa' }, 0, 0);
  const room = new Room({ code: 'ADV', mode: 'solo', host: 'aaa', config: { ...cfg, questionMs: 100000, revealMs: 0 }, emit: (e, d) => events.push([e, d]), onFinish: (s) => (summary = s) });
  try {
    room.join('aaa');
    room.start('aaa');
    const q = room.questionPayload();
    assert.strictEqual(q.enemy.hp, 300);
    assert.strictEqual(q.enemy.hero, null);
    assert.strictEqual(Object.hasOwn(q, 'answer'), false);
    assert.ok(room.current.q.category.match(cfg.theme));
    room.answer('aaa', (room.current.q.answer + 1) % room.current.q.options.length);
    assert.strictEqual(events.filter(([e]) => e === 'game:reveal').pop()[1].enemy.impact, 'counter');
  } finally {
    room.stop();
  }
  const r2 = new Room({ code: 'ADV2', mode: 'solo', host: 'aaa', config: { ...cfg, enemy: { ...cfg.enemy, hp: 50 }, questionMs: 100000, revealMs: 0 }, emit: (e, d) => events.push([e, d]), onFinish: (s) => (summary = s) });
  try {
    r2.join('aaa').card = { hero: { class: 'buyucu' } };
    r2.start('aaa');
    assert.strictEqual(r2.questionPayload().enemy.hero, 'buyucu');
    r2.answer('aaa', r2.current.q.answer);
    const reveal = events.filter(([e]) => e === 'game:reveal').pop()[1];
    assert.deepStrictEqual([reveal.enemy.hp, reveal.enemy.damage], [0, 50]);
  } finally {
    r2.stop();
  }
});

test('macera bölümü socket üzerinden açılır, kilitli bölüm reddedilir', async () => {
  const { createApp } = require('../src/app');
  const { io: ioc } = require('socket.io-client');
  const ctx = createApp({ gameConfig: { questionMs: 400, revealMs: 30, roundBreakMs: 30 } });
  await new Promise((r) => ctx.server.listen(0, r));
  const url = 'http://localhost:' + ctx.server.address().port;
  let s;
  try {
    const { token } = await (await fetch(url + '/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'gezgin', password: 'gizli123' }) })).json();
    s = ioc(url, { auth: { token }, transports: ['websocket'], forceNew: true });
    await new Promise((r) => s.once('connect', r));
    const call = (ev, p) => new Promise((r) => s.emit(ev, p, r));
    assert.match((await call('room:create', { mode: 'solo', campaign: { realm: 0, stage: 2 } })).error, /açılmadı/);
    assert.match((await call('room:create', { mode: 1, campaign: { realm: 0, stage: 0 } })).error, /tek oyunculu/);
    assert.match((await call('room:create', { mode: 'solo', variant: 'campaign' })).error, /haritadan/);
    const end = new Promise((r) => s.once('game:end', r));
    assert.ok((await call('room:create', { mode: 'solo', campaign: { realm: 0, stage: 0 } })).code);
    const summary = await end;
    assert.deepStrictEqual(summary.campaign, { realm: 0, stage: 0 });
    assert.strictEqual(summary.teams[0].members[0].campaign.won, false);
    const snap = await (await fetch(url + '/api/campaign', { headers: { Authorization: 'Bearer ' + token } })).json();
    assert.strictEqual(snap.realms[0].stages[0].stars, 0);
  } finally {
    s?.close();
    ctx.io.close();
  }
});
