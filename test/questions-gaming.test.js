'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { BANK, CATEGORIES, makeQuestion, buildRounds } = require('../src/questions');
const expansion = require('../src/questions-gaming');

test('gaming expansion adds at least 478 rows and keeps original categories', () => {
  assert.ok(Object.values(expansion).flat().length >= 478);
  assert.ok(Object.values(BANK).flat().length >= 873);
  assert.ok(CATEGORIES.includes('Retro ve Klasikler'));
  assert.ok(CATEGORIES.includes('Doğru mu Yanlış mı?'));
  assert.ok(CATEGORIES.includes('GTA Serisi'));
});
test('expansion has unique prompts and four distinct options', () => {
  const keys = new Set();
  for (const [category, rows] of Object.entries(expansion)) {
    for (const row of rows) {
      const key = row[0].trim().toLocaleLowerCase('tr');
      assert.ok(!keys.has(key), key);
      keys.add(key);
      assert.equal(row.length, 5);
      assert.equal(new Set(row.slice(1)).size, 4);
      const q = makeQuestion(category, row, () => 0.5);
      assert.equal(q.options[q.answer], row[1]);
    }
  }
});
test('classic rounds remain playable', () => {
  const rounds = buildRounds(5, 3, () => 0.5);
  assert.equal(rounds.length, 5);
  for (const round of rounds) assert.equal(round.questions.length, 3);
});
