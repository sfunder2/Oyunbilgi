'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Room, SKIP_POINTS, EXTRA_TIME_MS } = require('../src/game');

function soloRoom(config = {}) {
  const events = [];
  const room = new Room({
    code: 'TEST', mode: 'solo', host: 'ali',
    emit: (event, data) => events.push([event, data]),
    config: { questionMs: 5000, revealMs: 20, roundBreakMs: 20, ...config },
  });
  room.join('ali');
  room.start('ali');
  return { room, events };
}

test('50:50 iki yanlış şıkkı gizler, doğruyu asla gizlemez ve bir kez kullanılır', () => {
  const { room } = soloRoom();
  try {
    for (let i = 0; i < 20; i++) {
      room.players.get('ali').jokers.fifty = true;
      const { hidden } = room.useJoker('ali', 'fifty');
      assert.strictEqual(hidden.length, 2);
      assert.ok(!hidden.includes(room.current.q.answer));
      assert.strictEqual(new Set(hidden).size, 2);
    }
    assert.throws(() => room.useJoker('ali', 'fifty'), /zaten kullandın/);
  } finally { room.stop(); }
});

test('süre jokeri soruya 5 saniye ekler', () => {
  const { room, events } = soloRoom();
  try {
    const before = room.current.endsAt;
    room.useJoker('ali', 'time');
    assert.strictEqual(room.current.endsAt, before + EXTRA_TIME_MS);
    const ext = events.find(([e]) => e === 'game:extended')[1];
    assert.ok(ext.remainingMs > 5000 && ext.durationMs === 5000 + EXTRA_TIME_MS);
    assert.throws(() => room.useJoker('ali', 'time'), /zaten kullandın/);
  } finally { room.stop(); }
});

test('pas jokeri cevapsız garanti puan verir ve herkes cevapladıysa soruyu bitirir', () => {
  const { room, events } = soloRoom();
  try {
    room.useJoker('ali', 'skip');
    assert.strictEqual(room.players.get('ali').points, SKIP_POINTS);
    const reveal = events.find(([e]) => e === 'game:reveal')[1];
    assert.strictEqual(reveal.results[0].skipped, true);
    assert.strictEqual(room.players.get('ali').correct, 0);
  } finally { room.stop(); }
});

test('cevap verdikten sonra ve geçersiz tipte joker kullanılamaz', () => {
  const { room } = soloRoom();
  try {
    assert.throws(() => room.useJoker('ali', 'hile'), /Geçersiz/);
    room.answer('ali', 0);
    assert.throws(() => room.useJoker('ali', 'fifty'), /kullanamazsın/);
  } finally { room.stop(); }
});

test('yeni maçta jokerler yenilenir', () => {
  const { room } = soloRoom();
  try {
    room.useJoker('ali', 'fifty');
    room.stop();
    room.status = 'lobby';
    room.start('ali');
    assert.deepStrictEqual(room.players.get('ali').jokers, { fifty: true, time: true, skip: true });
  } finally { room.stop(); }
});
