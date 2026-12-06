'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const pack = require('../src/questions-gameplay');
const { BANK, makeQuestion } = require('../src/questions');
test('gameplay pack has 215 distinct authored questions across seven categories', () => {
  assert.equal(Object.keys(pack).length, 7);
  assert.equal(Object.values(pack).flat().length, 215);
  const seen = new Set();
  for (const [category, rows] of Object.entries(pack)) {
    for (const row of rows) {
      assert.equal(row.length, 5);
      assert.equal(new Set(row.slice(1)).size, 4);
      assert.ok(!seen.has(row[0]), row[0]);
      seen.add(row[0]);
      assert.ok(BANK[category].some(r => r[0] === row[0]));
      const question = makeQuestion(category, row, () => 0.5);
      assert.equal(question.options[question.answer], row[1]);
    }
  }
  assert.ok(Object.values(BANK).flat().length >= 1088);
});
