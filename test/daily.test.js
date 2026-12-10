'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../src/app');

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

async function setup(startIso = '2026-12-07T09:00:00Z') {
  const clock = { t: Date.parse(startIso) };
  const srv = createApp({ now: () => clock.t });
  await new Promise((r) => srv.server.listen(0, r));
  const url = `http://localhost:${srv.server.address().port}`;
  const call = async (token, method, path, body) => {
    const res = await fetch(url + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };
  const user = async (name) => {
    const res = await call(null, 'POST', '/api/register', { username: name, password: 'gizli123' });
    return res.body.token;
  };
  const today = () => srv.daily.istanbulDay();
  /** Bugünün 3 sorusunu verilen sıralı doğru/yanlış desenine göre cevaplar. */
  const play = async (token, pattern = Array(10).fill(true), gapMs = 1000) => {
    let res = await call(token, 'POST', '/api/daily/start');
    assert.strictEqual(res.status, 200, JSON.stringify(res.body));
    const qs = srv.daily.questionsFor(today());
    let last;
    for (let i = 0; i < 10; i++) {
      clock.t += gapMs;
      const q = qs[i];
      last = await call(token, 'POST', '/api/daily/answer', { choice: pattern[i] ?? pattern[pattern.length - 1] ? q.answer : (q.answer + 1) % 4 });
      assert.strictEqual(last.status, 200, JSON.stringify(last.body));
    }
    return last.body;
  };
  return { srv, clock, call, user, play, today, close: () => srv.io.close() };
}

test('herkese aynı 3 soru gelir, doğru cevap sızmaz, ertesi gün sorular değişir', async () => {
  const s = await setup();
  try {
    const [a, b] = [await s.user('ayse'), await s.user('burak')];
    const qa = (await s.call(a, 'POST', '/api/daily/start')).body.question;
    const qb = (await s.call(b, 'POST', '/api/daily/start')).body.question;
    assert.deepStrictEqual(qa, { ...qb, remainingMs: qa.remainingMs, durationMs: qa.durationMs });
    assert.ok(!('answer' in qa) && qa.options.length === 4 && qa.total === 10 && qa.number === 1);
    const day1 = s.srv.daily.questionsFor(s.today()).map((q) => q.text);
    s.clock.t += DAY;
    const day2 = s.srv.daily.questionsFor(s.today()).map((q) => q.text);
    assert.notDeepStrictEqual(day1, day2);
    assert.strictEqual(new Set(s.srv.daily.questionsFor(s.today()).map((q) => q.category)).size, 10);
  } finally { s.close(); }
});

test('günde bir hak: 3 soru bitince tekrar başlatılamaz, puan ve seri işlenir', async () => {
  const s = await setup();
  try {
    const a = await s.user('ayse');
    const done = await s.play(a, [true, true, false, true, true, true, true, true, true, true], 1000);
    assert.strictEqual(done.done, true);
    assert.strictEqual(done.result.correct, 9);
    assert.ok(done.result.points >= 900 && done.result.points <= 1500);
    assert.strictEqual((await s.call(a, 'POST', '/api/daily/start')).status, 400);
    assert.strictEqual((await s.call(a, 'POST', '/api/daily/answer', { choice: 0 })).status, 400);
    const st = (await s.call(a, 'GET', '/api/daily')).body;
    assert.strictEqual(st.state, 'done');
    assert.strictEqual(st.streak, 1);
    assert.ok(st.resetsInMs > 0 && st.resetsInMs <= DAY);
    const me = (await s.call(a, 'GET', '/api/me')).body;
    assert.strictEqual(me.stats.points, done.result.points);
    assert.strictEqual(me.stats.weeklyPoints, done.result.points);
    // oturumsuz erişim
    assert.strictEqual((await s.call(null, 'POST', '/api/daily/start')).status, 401);
  } finally { s.close(); }
});

test('süre dolan soru 0 puan sayılır, yarım kalan oturum sürer, seri bir gün atlayınca sıfırlanır', async () => {
  const s = await setup();
  try {
    const a = await s.user('ayse');
    await s.call(a, 'POST', '/api/daily/start');
    s.clock.t += 20000; // 1. soruda süre doldu
    const st = (await s.call(a, 'GET', '/api/daily')).body;
    assert.strictEqual(st.state, 'inProgress');
    assert.strictEqual(st.question.number, 2);
    const q2 = s.srv.daily.questionsFor(s.today())[1];
    const r = (await s.call(a, 'POST', '/api/daily/answer', { choice: q2.answer })).body;
    assert.strictEqual(r.correct, true);
    // geç gelen cevap (süre + tolerans aşıldı) cevapsız sayılır
    s.clock.t += 18000;
    const late = (await s.call(a, 'POST', '/api/daily/answer', { choice: 0 })).body;
    assert.strictEqual(late.correct, false);
    assert.strictEqual(late.points, 0);
    assert.strictEqual(late.done, false);
    let fin = late;
    for (let i = 3; i < 10; i++) {
      s.clock.t += 1000;
      fin = (await s.call(a, 'POST', '/api/daily/answer', { choice: s.srv.daily.questionsFor(s.today())[i].answer })).body;
    }
    assert.strictEqual(fin.done, true);
    assert.strictEqual(fin.result.answers.filter((x) => x.points === 0).length, 2);

    // Ertesi gün oyna: seri 2. Bir gün atla: seri görünürde 0.
    s.clock.t += DAY;
    await s.play(a);
    assert.strictEqual((await s.call(a, 'GET', '/api/daily')).body.streak, 2);
    s.clock.t += 2 * DAY;
    const gap = (await s.call(a, 'GET', '/api/daily')).body;
    assert.strictEqual(gap.streak, 0);
    assert.strictEqual(gap.bestStreak, 2);
    await s.play(a);
    assert.strictEqual((await s.call(a, 'GET', '/api/daily')).body.streak, 1);
  } finally { s.close(); }
});

test('günlük ve haftalık tablolar; gün sonunda yarım kalanlar kapatılır', async () => {
  const s = await setup();
  try {
    const [a, b, c] = [await s.user('ayse'), await s.user('burak'), await s.user('cem')];
    await s.play(a, [true, true, true]);
    await s.play(b, [true, false, false]);
    await s.call(c, 'POST', '/api/daily/start'); // başladı ama bitirmedi
    let board = (await s.call(null, 'GET', '/api/daily/leaderboard')).body;
    assert.deepStrictEqual(board.map((r) => r.username), ['ayse', 'burak']);
    s.clock.t += DAY; // gün bitti
    s.srv.teams.finalize();
    s.clock.t -= DAY; // geçmiş günün tablosuna bakmak için geri sarma yok: bugünün tablosu şimdi boş olmalı
    s.clock.t += DAY;
    board = (await s.call(null, 'GET', '/api/daily/leaderboard')).body;
    assert.deepStrictEqual(board, []);
    await s.play(b, [true, true, true]);
    const week = (await s.call(null, 'GET', '/api/daily/leaderboard?period=week')).body;
    assert.strictEqual(week[0].username, 'burak'); // iki gün toplamı
    assert.strictEqual(week[0].days, 2);
    // Genel tabloya günlük puanlar da yansır (maç oynamasalar bile)
    const all = (await s.call(null, 'GET', '/api/leaderboard')).body;
    assert.ok(all.some((r) => r.username === 'ayse'));
  } finally { s.close(); }
});

test('takım kuralları: tek takım, dolu takım, kaptan devri, boş takım silinir', async () => {
  const s = await setup();
  try {
    const names = ['k1', 'k2', 'k3', 'k4', 'k5', 'k6'].map((n) => 'oyuncu_' + n);
    const t = [];
    for (const n of names) t.push(await s.user(n));
    assert.strictEqual((await s.call(t[0], 'POST', '/api/teams', { name: 'x' })).status, 400); // çok kısa
    const created = (await s.call(t[0], 'POST', '/api/teams', { name: 'Gece Kuşları' })).body;
    assert.strictEqual(created.team.isOwner, true);
    const code = created.team.id;
    assert.strictEqual((await s.call(t[1], 'POST', '/api/teams', { name: 'gece kuşları' })).status, 400); // aynı ad
    assert.strictEqual((await s.call(t[0], 'POST', '/api/teams/join', { code })).status, 400); // zaten takımda
    for (const i of [1, 2, 3, 4]) assert.strictEqual((await s.call(t[i], 'POST', '/api/teams/join', { code })).status, 200);
    const full = await s.call(t[5], 'POST', '/api/teams/join', { code });
    assert.strictEqual(full.status, 400);
    assert.match(full.body.error, /dolu/);
    assert.strictEqual((await s.call(t[0], 'POST', '/api/teams/leave')).status, 200); // kaptan ayrılır
    const view = (await s.call(t[1], 'GET', '/api/teams/mine')).body;
    assert.strictEqual(view.team.owner, names[1]);
    assert.strictEqual(view.team.size, 4);
    for (const i of [1, 2, 3, 4]) await s.call(t[i], 'POST', '/api/teams/leave');
    assert.strictEqual(Object.keys(s.srv.store.data.teams).length, 0);
  } finally { s.close(); }
});

async function twoTeams(s, size) {
  const mk = async (prefix, teamName) => {
    const tokens = [];
    for (let i = 0; i < size; i++) tokens.push(await s.user(`${prefix}${i}`));
    const code = (await s.call(tokens[0], 'POST', '/api/teams', { name: teamName })).body.team.id;
    for (let i = 1; i < size; i++) await s.call(tokens[i], 'POST', '/api/teams/join', { code });
    return { tokens, code };
  };
  return { red: await mk('kirmizi', 'Kırmızılar'), blue: await mk('mavi', 'Maviler') };
}

test('2vs2 takım düellosu: kabul, aynı gün oynama, ortalama puan, ELO, erken bitiş', async () => {
  const s = await setup();
  try {
    const { red, blue } = await twoTeams(s, 2);
    const ch = await s.call(red.tokens[0], 'POST', '/api/duels', { opponentCode: blue.code });
    assert.strictEqual(ch.status, 200);
    const duelId = ch.body.duels[0].id;
    assert.strictEqual(ch.body.duels[0].status, 'pending');
    // Yalnızca rakip kaptan kabul edebilir
    assert.strictEqual((await s.call(red.tokens[0], 'POST', `/api/duels/${duelId}/accept`)).status, 400);
    assert.strictEqual((await s.call(blue.tokens[1], 'POST', `/api/duels/${duelId}/accept`)).status, 400);
    const acc = await s.call(blue.tokens[0], 'POST', `/api/duels/${duelId}/accept`);
    assert.strictEqual(acc.status, 200);
    assert.strictEqual(acc.body.duels[0].status, 'scheduled');
    assert.strictEqual(acc.body.duels[0].day, s.today()); // kimse oynamadı: bugün
    // Takımdan ayrılma kilitli
    assert.strictEqual((await s.call(red.tokens[1], 'POST', '/api/teams/leave')).status, 400);

    // Kırmızı: hepsi doğru, mavi: biri doğru biri yanlış → kırmızı kazanır.
    await s.play(red.tokens[0], [true, true, true]);
    await s.play(red.tokens[1], [true, true, true]);
    await s.play(blue.tokens[0], [true, true, true]);
    let d = (await s.call(blue.tokens[0], 'GET', '/api/teams/mine')).body.duels[0];
    assert.strictEqual(d.status, 'scheduled'); // mavi-1 henüz oynamadı
    assert.strictEqual(d.b.members.find((m) => m.username === 'mavi1').played, false);
    await s.play(blue.tokens[1], [false, false, false]);
    d = (await s.call(blue.tokens[0], 'GET', '/api/teams/mine')).body.duels[0];
    assert.strictEqual(d.status, 'finished'); // herkes oynadı: erken bitti
    assert.strictEqual(d.result.winner, red.code);
    assert.ok(d.a.score > d.b.score && d.b.score > 0);
    assert.strictEqual(d.b.score, Math.round(((d.b.members[0].points + 0) / 2) * 10) / 10);
    assert.strictEqual(d.result.eloDelta, 16);
    const board = (await s.call(null, 'GET', '/api/teams/leaderboard')).body;
    assert.deepStrictEqual(board.map((t) => [t.name, t.elo, t.wins, t.losses]), [['Kırmızılar', 1016, 1, 0], ['Maviler', 984, 0, 1]]);
    // Düello bitti: ayrılabilir, yeni düello açılabilir
    assert.strictEqual((await s.call(red.tokens[1], 'POST', '/api/teams/leave')).status, 200);
  } finally { s.close(); }
});

test('düello: eşit olmayan kişi sayısı reddedilir, oynayan varsa yarına ertelenir, gün sonunda oynamayan 0 sayılır', async () => {
  const s = await setup();
  try {
    const { red, blue } = await twoTeams(s, 2);
    const solo = await s.user('yalniz');
    const soloCode = (await s.call(solo, 'POST', '/api/teams', { name: 'Tek Kişi' })).body.team.id;
    const bad = await s.call(red.tokens[0], 'POST', '/api/duels', { opponentCode: soloCode });
    assert.strictEqual(bad.status, 400);
    assert.match(bad.body.error, /eşit/);
    assert.strictEqual((await s.call(red.tokens[1], 'POST', '/api/duels', { opponentCode: blue.code })).status, 400); // kaptan değil
    assert.strictEqual((await s.call(red.tokens[0], 'POST', '/api/duels', { opponentCode: red.code })).status, 400); // kendi takımı

    // Düello açılmadan önce kırmızı-1 bugünkü soruları oynadı → düello yarına ertelenir.
    await s.play(red.tokens[1], [true, true, true]);
    const duelId = (await s.call(red.tokens[0], 'POST', '/api/duels', { opponentCode: blue.code })).body.duels[0].id;
    assert.strictEqual((await s.call(red.tokens[0], 'POST', '/api/duels', { opponentCode: blue.code })).status, 400); // zaten açık düello
    const acc = (await s.call(blue.tokens[0], 'POST', `/api/duels/${duelId}/accept`)).body.duels[0];
    const tomorrow = new Date(Date.parse(`${s.today()}T12:00:00Z`) + DAY).toISOString().slice(0, 10);
    assert.strictEqual(acc.day, tomorrow);

    // Ertesi gün yalnızca kırmızı-0 oynar, diğer üç kişi oynamaz; gün sonunda kırmızı: (x+0)/2, mavi: 0 → kırmızı kazanır.
    s.clock.t += DAY;
    await s.play(red.tokens[0], [true, true, true]);
    let d = (await s.call(red.tokens[0], 'GET', '/api/teams/mine')).body.duels[0];
    assert.strictEqual(d.status, 'scheduled');
    s.clock.t += DAY;
    d = (await s.call(red.tokens[0], 'GET', '/api/teams/mine')).body.duels[0];
    assert.strictEqual(d.status, 'finished');
    assert.strictEqual(d.result.winner, red.code);
    assert.strictEqual(d.b.score, 0);
    assert.ok(d.a.score > 0);

    // Beraberlik ve reddetme yolları
    const next = (await s.call(blue.tokens[0], 'POST', '/api/duels', { opponentCode: red.code })).body.duels[0];
    assert.strictEqual((await s.call(blue.tokens[0], 'POST', `/api/duels/${next.id}/cancel`)).status, 200);
    const again = (await s.call(blue.tokens[0], 'POST', '/api/duels', { opponentCode: red.code })).body.duels[0];
    assert.strictEqual((await s.call(red.tokens[0], 'POST', `/api/duels/${again.id}/decline`)).status, 200);
    assert.strictEqual((await s.call(red.tokens[0], 'GET', '/api/teams/mine')).body.duels[0].status, 'declined');
  } finally { s.close(); }
});

test('10. soru: numarayla gönderilen cevap doğru işlenir ve oturum biter', async () => {
  const s = await setup();
  try {
    const t = await s.user('onuncu');
    await s.call(t, 'POST', '/api/daily/start');
    const qs = s.srv.daily.questionsFor(s.today());
    let res;
    for (let i = 0; i < 10; i++) {
      s.clock.t += 1000;
      res = await s.call(t, 'POST', '/api/daily/answer', { choice: qs[i].answer, number: i + 1 });
      assert.strictEqual(res.status, 200, JSON.stringify(res.body));
      assert.strictEqual(res.body.correct, true, `soru ${i + 1}`);
      assert.ok(!res.body.timedOut);
    }
    assert.strictEqual(res.body.done, true);
    assert.strictEqual(res.body.result.correct, 10);
  } finally { s.close(); }
});

test('henüz sorulmamış ya da geçersiz soru numarası reddedilir, oturum bozulmaz', async () => {
  const s = await setup();
  try {
    const t = await s.user('numara');
    await s.call(t, 'POST', '/api/daily/start');
    const bad = await s.call(t, 'POST', '/api/daily/answer', { choice: 0, number: 0 });
    assert.strictEqual(bad.status, 400);
    const st = await s.call(t, 'GET', '/api/daily');
    assert.strictEqual(st.body.question.number, 1);
    assert.strictEqual(st.body.state, 'inProgress');
  } finally { s.close(); }
});
