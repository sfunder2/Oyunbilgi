'use strict';
// Özel (asimetrik) odalar: 1vs5, 3vs300, 50vs35 gibi farklı takım boyutları.
const test = require('node:test');
const assert = require('node:assert');
const { io: ioc } = require('socket.io-client');
const { createApp } = require('../src/app');
const { Room, parseMode, modeLabel, MAX_CUSTOM_TEAM } = require('../src/game');

const FAST = { questionMs: 400, revealMs: 30, roundBreakMs: 30, quickStartMs: 40, introMs: 0 };
const room = (mode) => new Room({ code: 'T', mode, host: 'h', emit: () => {} });

test('özel oda modu ayrıştırılır ve sınırlar uygulanır', () => {
  assert.deepStrictEqual(parseMode('1v5'), { solo: false, teamSize: 5, teamSizes: { A: 1, B: 5 }, custom: '1v5' });
  assert.deepStrictEqual(parseMode('3v300').teamSizes, { A: 3, B: 300 });
  assert.deepStrictEqual(parseMode('50v35').teamSizes, { A: 50, B: 35 });
  assert.strictEqual(parseMode('20v20').custom, '20v20'); // eşit ama 5'ten büyük: özel oda
  assert.deepStrictEqual(parseMode('3v3'), { solo: false, teamSize: 3 }); // sıradan 3vs3 ile aynı
  for (const bad of ['0v5', '5v0', `1v${MAX_CUSTOM_TEAM + 1}`, '1v', 'v5', '1x5', '-1v5', '1.5v2', '1v5v7']) assert.strictEqual(parseMode(bad), null, bad);
  assert.strictEqual(modeLabel('2v30'), '2vs30');
  assert.strictEqual(modeLabel(3), '3vs3');
});

test('özel odada takım kapasiteleri ayrı, yeni gelen doluluk oranı düşük tarafa geçer', () => {
  const r = room('1v5');
  assert.strictEqual(r.capacity, 6);
  assert.strictEqual(r.asymmetric, true);
  // İlk gelen 5 kişilik tarafa gider (ikisi de boş, büyük taraf öncelikli); tek kişilik taraf rakibe kalır.
  assert.strictEqual(r.join('h').team, 'B');
  assert.strictEqual(r.join('a', 'A').team, 'A');
  assert.strictEqual(r.join('b', 'A').team, 'B'); // dolu takımı isteyen boş yeri olan tarafa yerleşir
  assert.throws(() => r.switchTeam('b', 'A'), /dolu/);
  for (const u of ['c', 'd', 'e']) assert.strictEqual(r.join(u).team, 'B');
  assert.strictEqual(r.full, true);
  assert.throws(() => r.join('z'), /Oda dolu/);
  const s = r.state();
  assert.deepStrictEqual(s.teamSizes, { A: 1, B: 5 });
  assert.deepStrictEqual(s.teams.map((t) => [t.id, t.size, t.members.length]), [['A', 1, 1], ['B', 5, 5]]);
  assert.strictEqual(r.summary().modeLabel, '1vs5');
});

test('özel odada takım değiştirme hedef takımın kendi kapasitesine bakar', () => {
  const r = room('2v30');
  r.join('h', 'A');
  r.join('x', 'A');
  r.join('y', 'B');
  assert.throws(() => r.switchTeam('y', 'A'), /dolu/);
  assert.strictEqual(r.switchTeam('x', 'B'), true);
  assert.strictEqual(r.switchTeam('y', 'A'), true);
  assert.strictEqual(r.canStart(), true);
});

async function startServer() {
  const ctx = createApp({ gameConfig: FAST });
  await new Promise((r) => ctx.server.listen(0, r));
  return { ...ctx, url: `http://localhost:${ctx.server.address().port}` };
}
async function register(url, username) {
  const res = await fetch(`${url}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password: 'gizli123' }) });
  return (await res.json()).token;
}
function client(url, token) {
  const s = ioc(url, { auth: { token }, transports: ['websocket'], forceNew: true });
  s.call = (event, payload) => new Promise((r) => s.emit(event, payload, r));
  return new Promise((resolve, reject) => { s.once('connect', () => resolve(s)); s.once('connect_error', reject); });
}

test('1vs3 özel oda baştan sona oynanır: tek kişi ortalamayla kazanabilir, ELO değişmez', async () => {
  const srv = await startServer();
  const names = ['tekkurt', 'kalaba1', 'kalaba2', 'kalaba3'];
  const sockets = [];
  try {
    for (const n of names) sockets.push(await client(srv.url, await register(srv.url, n)));
    const [solo, ...crowd] = sockets;

    assert.strictEqual((await solo.call('room:quick', { mode: '1v3' })).ok, false); // hızlı eşleşmede yok
    assert.strictEqual((await solo.call('room:create', { mode: `1v${MAX_CUSTOM_TEAM + 1}` })).ok, false);
    assert.strictEqual((await solo.call('room:create', { mode: '1v3', variant: 'boss' })).ok, false);

    const { code } = await solo.call('room:create', { mode: '1v3' });
    assert.ok(code);
    assert.strictEqual((await solo.call('room:team', { team: 'A' })).ok, true);
    for (const s of crowd) assert.strictEqual((await s.call('room:join', { code })).ok, true);
    const r = srv.rooms.get(code);
    assert.deepStrictEqual(r.state().teams.map((t) => t.members.length), [1, 3]);
    assert.strictEqual(r.summary().asymmetric, true);

    // Tek kişi hep doğru; kalabalıktan yalnızca biri doğru bilir. Toplam puan kalabalıkta olsa da ortalama tek kişide.
    const pick = (s, ok) => s.on('game:question', () => {
      const ans = r.current.q.answer;
      s.emit('game:answer', { choice: ok ? ans : (ans + 1) % r.current.q.options.length });
    });
    pick(solo, true);
    crowd.forEach((s, i) => pick(s, i === 0));
    const ended = new Promise((res) => solo.once('game:end', res));
    assert.strictEqual((await solo.call('room:start')).ok, true);
    const summary = await ended;

    assert.strictEqual(summary.mode, '1v3');
    assert.strictEqual(summary.asymmetric, true);
    assert.deepStrictEqual(summary.teamSizes, { A: 1, B: 3 });
    const [a, b] = summary.teams;
    assert.strictEqual(summary.winner, 'A');
    assert.ok(a.score > b.score);
    const crowdTotal = b.members.reduce((n, m) => n + m.points, 0);
    assert.ok(crowdTotal > 0 && b.score === Math.round((crowdTotal / 3) * 10) / 10);
    assert.ok(summary.teams.every((t) => t.members.every((m) => m.elo.before === 1000 && m.elo.after === 1000)));
    assert.ok(a.members[0].reward); // ödül ve istatistik normal işlenir
  } finally {
    sockets.forEach((s) => s.close());
    srv.io.close();
  }
});
