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

test('soru bankası geçerli', () => {
  for (const [cat, qs] of Object.entries(BANK)) {
    for (const [text, options, answer] of qs) {
      assert.strictEqual(options.length, 4, `${cat}: ${text}`);
      assert.ok(answer >= 0 && answer < 4, `${cat}: ${text}`);
      assert.strictEqual(new Set(options).size, 4, `${cat}: ${text}`);
    }
  }
});
