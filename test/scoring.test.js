'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { answerPoints, teamScore } = require('../src/scoring');
const { buildRounds, BANK } = require('../src/questions');

test('yanlış cevap puan getirmez', () => {
  assert.strictEqual(answerPoints(false, 100, 15000), 0);
});

test('anında doğru cevap tam bonus alır, süre sonunda bonus sıfırlanır', () => {
  assert.strictEqual(answerPoints(true, 0, 15000), 150);
  assert.strictEqual(answerPoints(true, 7500, 15000), 125);
  assert.strictEqual(answerPoints(true, 15000, 15000), 100);
  assert.strictEqual(answerPoints(true, 20000, 15000), 100);
});

test('takım puanı üyelerin ortalamasıdır', () => {
  assert.strictEqual(teamScore([300, 100]), 200);
  assert.strictEqual(teamScore([100, 100, 101]), 100.3);
  assert.strictEqual(teamScore([]), 0);
});

test('turlar 3 soruluk, kategoriler farklı ve soru tekrarı yok', () => {
  const rounds = buildRounds(5, 3);
  assert.strictEqual(rounds.length, 5);
  assert.strictEqual(new Set(rounds.map((r) => r.category)).size, 5);
  const texts = rounds.flatMap((r) => r.questions.map((q) => q.text));
  assert.strictEqual(texts.length, 15);
  assert.strictEqual(new Set(texts).size, 15);
});

test('şıklar karışır ama doğru cevap işaretli kalır', () => {
  const correctOf = new Map(Object.values(BANK).flat().map(([text, correct]) => [text, correct]));
  const positions = new Set();
  for (let i = 0; i < 40; i++) {
    for (const r of buildRounds(5, 3)) {
      for (const q of r.questions) {
        assert.strictEqual(q.options[q.answer], correctOf.get(q.text));
        positions.add(q.answer);
      }
    }
  }
  assert.strictEqual(positions.size, 4, 'doğru cevap her şık sırasında çıkabilmeli');
});

test('soru bankası geçerli: her kategoride en az 3 soru, farklı şıklar, tekrar yok', () => {
  const all = new Set();
  for (const [cat, qs] of Object.entries(BANK)) {
    assert.ok(qs.length >= 3, cat);
    for (const [text, ...options] of qs) {
      const n = options.length === 2 ? 2 : 4; // Doğru/Yanlış soruları iki şıklıdır
      assert.strictEqual(options.length, n, `${cat}: ${text}`);
      assert.strictEqual(new Set(options).size, n, `${cat}: ${text}`);
      assert.ok(!all.has(text), `tekrar eden soru: ${text}`);
      all.add(text);
    }
  }
  assert.ok(all.size >= 120);
});
