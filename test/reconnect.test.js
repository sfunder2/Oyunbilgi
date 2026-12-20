'use strict';
// "Bir odada değilsin." hatası: tek oyunculu (Boss Rush, klasik, macera...) maçta
// bağlantı bir anlığına kopunca oda kapanıyor, geri dönen oyuncu cevap veremiyordu.
const test = require('node:test');
const assert = require('node:assert');
const { io: ioc } = require('socket.io-client');
const { createApp } = require('../src/app');

const CONFIG = { questionMs: 3000, revealMs: 30, roundBreakMs: 30, introMs: 0, reconnectGraceMs: 5000 };

async function register(url, username) {
  const res = await fetch(`${url}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password: 'gizli123' }) });
  return (await res.json()).token;
}
function client(url, token) {
  const s = ioc(url, { auth: { token }, transports: ['websocket'], forceNew: true });
  s.call = (event, payload) => new Promise((r) => s.emit(event, payload, r));
  // Sunucu yeniden bağlanan oyuncuya soruyu bağlantı anında yollar; kaçırmamak için kuyrukta tut.
  s.questions = [];
  s.waiting = [];
  s.on('game:question', (q) => (s.waiting.length ? s.waiting.shift()(q) : s.questions.push(q)));
  return new Promise((resolve, reject) => { s.once('connect', () => resolve(s)); s.once('connect_error', reject); });
}
const nextQuestion = (s) => new Promise((resolve, reject) => {
  if (s.questions.length) return resolve(s.questions.shift());
  const t = setTimeout(() => reject(new Error('Soru gelmedi: oyuncu odasına geri alınmadı.')), 2000);
  s.waiting.push((q) => { clearTimeout(t); resolve(q); });
});

for (const [name, create] of [
  ['Boss Rush', { mode: 'solo', variant: 'boss', bossId: 'flame' }],
  ['tek başına klasik', { mode: 'solo' }],
]) {
  test(`${name}: bağlantı kopup geri gelince oyun sürer ve cevap verilebilir`, async () => {
    const srv = createApp({ gameConfig: CONFIG });
    await new Promise((r) => srv.server.listen(0, r));
    const url = `http://localhost:${srv.server.address().port}`;
    const token = await register(url, 'kopan');
    let s = await client(url, token), s2;
    try {
      assert.strictEqual((await s.call('room:create', create)).ok, true);
      await nextQuestion(s);
      s.close(); // telefon arka plana alındı / ağ değişti
      await new Promise((r) => setTimeout(r, 100));
      s2 = await client(url, token);
      const q = await nextQuestion(s2); // sunucu oyuncuyu odasına geri almalı
      const res = await s2.call('game:answer', { choice: 0, questionId: q.questionId });
      assert.strictEqual(res.error, undefined);
      assert.strictEqual(res.ok, true);
    } finally {
      s.close(); s2?.close(); srv.io.close();
    }
  });
}

test('eski soketin geç gelen kopması yeni bağlantıdaki oyunu kapatmaz', async () => {
  const srv = createApp({ gameConfig: CONFIG });
  await new Promise((r) => srv.server.listen(0, r));
  const url = `http://localhost:${srv.server.address().port}`;
  const token = await register(url, 'yenileyen');
  const s = await client(url, token);
  let s2;
  try {
    await s.call('room:create', { mode: 'solo', variant: 'boss', bossId: 'flame' });
    await nextQuestion(s);
    s2 = await client(url, token); // sayfa yenilendi, yeni soket önce bağlandı
    const q = await nextQuestion(s2);
    s.close(); // eski soketin kopması sonradan geldi
    await new Promise((r) => setTimeout(r, 100));
    const res = await s2.call('game:answer', { choice: 0, questionId: q.questionId });
    assert.strictEqual(res.error, undefined);
  } finally {
    s.close(); s2?.close(); srv.io.close();
  }
});
