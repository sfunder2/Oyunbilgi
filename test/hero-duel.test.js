'use strict';
const test = require('node:test');
const assert = require('node:assert');
const hero = require('../src/hero');
const duel = require('../src/duel');
const { Room } = require('../src/game');
const { profile, rank } = require('../src/platform');

test('kahraman seviyesi tek eğriden gelir', () => {
  assert.strictEqual(hero.xpForLevel(1), 0);
  assert.strictEqual(hero.xpForLevel(2), 200);
  assert.strictEqual(hero.xpForLevel(3), 500);
  assert.strictEqual(hero.levelOf(199), 1);
  assert.strictEqual(hero.levelOf(200), 2);
  const h = hero.hero(350);
  assert.deepStrictEqual([h.level, h.current, h.needed, h.title], [2, 150, 300, 'Çırak']);
  assert.strictEqual(hero.hero(hero.xpForLevel(10)).title, 'Savaşçı');
  const top = hero.hero(10 ** 9);
  assert.strictEqual(top.level, hero.MAX_LEVEL);
  assert.strictEqual(top.max, true);
  assert.strictEqual(hero.hero(-5).level, 1);
});

test('Arena profili kahraman seviyesini ve tek lig eşiğini kullanır', () => {
  const p = profile({ username: 'aaa', stats: { elo: 1200 }, platform: { xp: 520 } });
  assert.strictEqual(p.level, 3);
  assert.strictEqual(p.hero.level, 3);
  assert.strictEqual(p.rank, 'Gümüş');
  assert.strictEqual(rank(1250), 'Altın');
});

test('düello: can = maks. can − rakip puanı, hasar ve nakavt', () => {
  const team = (id, score, avatar = null) => ({ id, name: id, score, members: [{ avatar }] });
  const s = duel.state([team('A', 250, 4), team('B', 100)], 300, { A: 100, B: 100 });
  assert.deepStrictEqual(s.teams.map((t) => [t.id, t.hp, t.taken, t.avatar]), [['A', 200, 0, 4], ['B', 50, 150, null]]);
  assert.strictEqual(s.ko, null);
  assert.strictEqual(duel.state([team('A', 450), team('B', 0)], 300).ko, 'B');
  assert.strictEqual(duel.applies({ solo: false, royale: false, variant: 'classic', teams: 2 }), true);
  for (const variant of ['boss', 'conquest', 'royale']) assert.strictEqual(duel.applies({ solo: false, royale: false, variant, teams: 2 }), false);
  assert.strictEqual(duel.applies({ solo: true, royale: false, variant: 'classic', teams: 1 }), false);
});

test('1v1 maçında soru, açıklama ve sonuç düello durumunu taşır', () => {
  const events = [];
  let summary = null;
  const room = new Room({ code: 'DUEL', mode: 1, host: 'aaa', config: { introMs: 0, questionMs: 100000, revealMs: 100000, rounds: 1, questionsPerRound: 1 },
    emit: (e, d) => events.push([e, d]), onFinish: (s) => (summary = s) });
  try {
    room.join('aaa', 'A');
    room.join('bbb', 'B');
    room.start('aaa');
    const q = room.questionPayload();
    assert.strictEqual(q.duel.maxHP, 100);
    assert.deepStrictEqual(q.duel.teams.map((t) => t.hp), [100, 100]);
    assert.strictEqual(Object.hasOwn(q, 'answer'), false);
    const right = room.current.q.answer;
    room.answer('aaa', right);
    room.answer('bbb', (right + 1) % room.current.q.options.length);
    const reveal = events.find(([e]) => e === 'game:reveal')[1];
    const [a, b] = reveal.duel.teams;
    assert.deepStrictEqual([a.hp, a.taken], [100, 0]);
    assert.ok(b.taken >= 100);
    assert.strictEqual(b.hp, 0);
    assert.strictEqual(reveal.duel.ko, 'B');
    room.finish();
    assert.strictEqual(summary.winner, 'A');
    assert.strictEqual(summary.duel.ko, 'B');
  } finally {
    room.stop();
  }
});

test('tek başına, boss ve fetihte düello yok', () => {
  for (const [mode, variant] of [['solo', 'classic'], [1, 'boss'], [1, 'conquest']]) {
    const room = new Room({ code: 'X', mode, host: 'aaa', config: { variant, introMs: 0, questionMs: 100000, revealMs: 100000 }, emit() {} });
    try {
      room.join('aaa', 'A');
      if (mode !== 'solo') room.join('bbb', 'B');
      room.start('aaa');
      assert.strictEqual(Object.hasOwn(room.questionPayload(), 'duel'), false, variant);
    } finally {
      room.stop();
    }
  }
});
