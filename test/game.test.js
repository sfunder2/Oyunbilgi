'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { io: ioc } = require('socket.io-client');
const { createApp } = require('../src/app');

const FAST = { questionMs: 400, revealMs: 30, roundBreakMs: 30, quickStartMs: 40 };

async function startServer() {
  const ctx = createApp({ gameConfig: FAST });
  await new Promise((r) => ctx.server.listen(0, r));
  const url = `http://localhost:${ctx.server.address().port}`;
  return { ...ctx, url };
}

async function register(url, username) {
  const res = await fetch(`${url}/api/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password: 'gizli123' }),
  });
  return (await res.json()).token;
}

function client(url, token) {
  const s = ioc(url, { auth: { token }, transports: ['websocket'], forceNew: true });
  s.call = (event, payload) => new Promise((r) => s.emit(event, payload, r));
  return new Promise((resolve, reject) => {
    s.once('connect', () => resolve(s));
    s.once('connect_error', reject);
  });
}

test('kayıt ve giriş kuralları', async () => {
  const srv = await startServer();
  try {
    const post = (p, body) => fetch(srv.url + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.strictEqual((await post('/api/register', { username: 'ab', password: 'gizli123' })).status, 400);
    assert.strictEqual((await post('/api/register', { username: 'Ayşe', password: '123' })).status, 400);
    assert.strictEqual((await post('/api/register', { username: 'Ayşe', password: 'gizli123' })).status, 200);
    assert.strictEqual((await post('/api/register', { username: 'ayşe', password: 'gizli123' })).status, 400);
    assert.strictEqual((await post('/api/login', { username: 'Ayşe', password: 'yanlis' })).status, 400);
    assert.strictEqual((await post('/api/login', { username: 'Ayşe', password: 'gizli123' })).status, 200);
    await assert.rejects(client(srv.url, 'gecersiz'));
  } finally {
    srv.io.close();
  }
});

test('2vs2 maçı baştan sona oynanır, puanlar ve liderlik tablosu güncellenir', async () => {
  const srv = await startServer();
  const names = ['ali', 'veli', 'can', 'cem'];
  const sockets = [];
  try {
    for (const n of names) sockets.push(await client(srv.url, await register(srv.url, n)));
    const [ali, veli, can, cem] = sockets;

    const { code } = await ali.call('room:create', { mode: 2 });
    assert.ok(code);
    assert.strictEqual((await veli.call('room:join', { code, team: 'A' })).ok, true);
    await can.call('room:join', { code, team: 'B' });
    await cem.call('room:join', { code, team: 'B' });
    const missing = await ali.call('room:join', { code: 'YOKOYLE' });
    assert.strictEqual(missing.ok, false);

    // Sadece oda sahibi başlatabilir.
    assert.strictEqual((await can.call('room:start')).ok, false);

    let questions = 0;
    const room = srv.rooms.get(code);
    // A takımı hep doğru, B takımı hep yanlış cevap verir.
    for (const [s, team] of [[ali, 'A'], [veli, 'A'], [can, 'B'], [cem, 'B']]) {
      s.on('game:question', () => {
        if (s === ali) questions++;
        const correct = room.current.q.answer;
        s.emit('game:answer', { choice: team === 'A' ? correct : (correct + 1) % 4 });
      });
    }
    const ended = new Promise((r) => ali.once('game:end', r));
    assert.strictEqual((await ali.call('room:start')).ok, true);
    const summary = await ended;

    assert.strictEqual(questions, 15);
    assert.strictEqual(summary.winner, 'A');
    const [a, b] = summary.teams;
    assert.strictEqual(b.score, 0);
    assert.ok(a.score >= 15 * 100 && a.score <= 15 * 150);
    assert.ok(a.members.every((m) => m.correct === 15));

    const board = await (await fetch(srv.url + '/api/leaderboard')).json();
    assert.strictEqual(board.length, 4);
    assert.ok(['ali', 'veli'].includes(board[0].username));
    assert.strictEqual(board[0].wins, 1);
    assert.strictEqual(board[0].accuracy, 100);
    // ELO: eşit dereceli iki takımda kazananlar +16, kaybedenler -16.
    assert.ok(a.members.every((m) => m.elo.before === 1000 && m.elo.after === 1016));
    assert.ok(b.members.every((m) => m.elo.after === 984));
    const elo = await (await fetch(srv.url + '/api/leaderboard?period=elo')).json();
    assert.deepStrictEqual([elo[0].elo, elo[3].elo], [1016, 984]);
    assert.strictEqual(elo[0].league, 'Bronz');
    const weekly = await (await fetch(srv.url + '/api/leaderboard?period=weekly')).json();
    assert.strictEqual(weekly.length, 2); // yalnızca puan alanlar
    assert.ok(weekly[0].weeklyPoints >= 1500);
    assert.strictEqual(srv.rooms.size, 0);
  } finally {
    sockets.forEach((s) => s.close());
    srv.io.close();
  }
});

test('tek başına mod hemen başlar, cevap verilmezse süre dolunca ilerler', async () => {
  const srv = await startServer();
  const s = await client(srv.url, await register(srv.url, 'zeynep'));
  try {
    let n = 0;
    s.on('game:question', () => {
      n++;
      if (n === 1) s.emit('game:answer', { choice: 0 }); // tek cevap, gerisi süre dolsun
    });
    const ended = new Promise((r) => s.once('game:end', r));
    await s.call('room:create', { mode: 'solo' });
    const summary = await ended;
    assert.strictEqual(n, 15);
    assert.strictEqual(summary.winner, null);
    assert.strictEqual(summary.teams.length, 1);
  } finally {
    s.close();
    srv.io.close();
  }
});

test('hızlı eşleşme: 2vs2 oyuncuları aynı odaya, dengeli takımlara yerleştirir ve dolunca başlatır', async () => {
  const srv = await startServer();
  const sockets = [];
  try {
    for (const n of ['oyuncu1', 'oyuncu2', 'oyuncu3', 'oyuncu4', 'oyuncu5']) sockets.push(await client(srv.url, await register(srv.url, n)));
    const [a1, a2, a3, a4, b1] = sockets;

    // Farklı modlar karışmaz.
    const r1 = await a1.call('room:quick', { mode: 2 });
    const rOther = await b1.call('room:quick', { mode: 1 });
    assert.ok(r1.ok && rOther.ok);
    assert.notStrictEqual(r1.code, rOther.code);
    assert.strictEqual(r1.created, true);

    const started = new Promise((r) => a1.once('game:start', r));
    const r2 = await a2.call('room:quick', { mode: 2 });
    const r3 = await a3.call('room:quick', { mode: 2 });
    assert.strictEqual(r2.code, r1.code);
    assert.strictEqual(r3.code, r1.code);
    assert.strictEqual(r2.created, false);

    const room = srv.rooms.get(r1.code);
    assert.strictEqual(room.status, 'lobby'); // henüz dolmadı
    await a4.call('room:quick', { mode: 2 });
    assert.deepStrictEqual([room.membersOf('A').length, room.membersOf('B').length], [2, 2]);
    await started; // dolunca kendiliğinden başlar
    assert.strictEqual(room.status, 'playing');

    // Oda doluyken yeni arayan yeni oda açar; solo için hızlı eşleşme yok.
    const late = await b1.call('room:quick', { mode: 2 });
    assert.strictEqual(late.created, true);
    assert.notStrictEqual(late.code, r1.code);
    assert.strictEqual((await a1.call('room:quick', { mode: 'solo' })).ok, false);
    assert.strictEqual((await a1.call('room:quick', { mode: 9 })).ok, false);
  } finally {
    sockets.forEach((s) => s.close());
    srv.rooms.forEach((r) => r.stop());
    srv.io.close();
  }
});

test('sohbet ve emoji: yalnızca aynı odadakilere gider, temizlenir, hız sınırı ve geçmiş çalışır', async () => {
  const srv = await startServer();
  const sockets = [];
  try {
    for (const n of ['sohbet1', 'sohbet2', 'disarda']) sockets.push(await client(srv.url, await register(srv.url, n)));
    const [a, b, outsider] = sockets;
    const { code } = await a.call('room:create', { mode: 2 });
    await b.call('room:join', { code });
    await outsider.call('room:create', { mode: 1 });

    const got = new Promise((r) => b.once('chat:message', r));
    const leaked = [];
    outsider.on('chat:message', (m) => leaked.push(m));
    outsider.on('emoji:reaction', (m) => leaked.push(m));
    assert.strictEqual((await a.call('chat:send', { text: '  merhaba\u0000 takım  ' })).ok, true);
    const msg = await got;
    assert.strictEqual(msg.username, 'sohbet1');
    assert.strictEqual(msg.text, 'merhaba  takım');

    assert.strictEqual((await a.call('chat:send', { text: 'çok hızlı' })).ok, false); // hız sınırı
    assert.strictEqual((await b.call('chat:send', { text: '   ' })).ok, false);
    assert.strictEqual((await outsider.call('chat:send', { text: 'x'.repeat(500) })).ok, true);
    assert.strictEqual(srv.rooms.get(code).chat.length, 1);

    const react = new Promise((r) => a.once('emoji:reaction', r));
    assert.strictEqual((await b.call('emoji:send', { emoji: '🔥' })).ok, true);
    assert.deepStrictEqual(await react, { username: 'sohbet2', emoji: '🔥' });
    assert.strictEqual((await a.call('emoji:send', { emoji: '💣' })).ok, false); // listede yok
    // Dışarıdaki oyuncu yalnızca kendi odasındaki (kendi) mesajını görür, öbür odanınkini değil.
    assert.deepStrictEqual(leaked.map((m) => m.username), ['disarda']);
    assert.strictEqual(leaked[0].text.length, 200);

    // Sonradan odaya giren geçmişi görür.
    const late = await client(srv.url, await register(srv.url, 'gec_gelen'));
    sockets.push(late);
    const hist = new Promise((r) => late.once('chat:history', r));
    await late.call('room:join', { code });
    assert.deepStrictEqual((await hist).map((m) => m.text), ['merhaba  takım']);
  } finally {
    sockets.forEach((s) => s.close());
    srv.rooms.forEach((r) => r.stop());
    srv.io.close();
  }
});
