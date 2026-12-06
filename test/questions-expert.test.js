'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const pack = require('../src/questions-expert');
const { BANK, makeQuestion } = require('../src/questions');
test('expert question pack is integrated and structurally valid', () => {
  assert.equal(Object.keys(pack).length, 5);
  assert.equal(Object.values(pack).flat().length, 380);
  const seen = new Set();
  for (const [category, rows] of Object.entries(pack)) {
    for (const row of rows) {
      const key = row[0].normalize('NFKC').trim().toLocaleLowerCase('tr');
      assert.ok(!seen.has(key), row[0]);
      seen.add(key);
      assert.equal(row.length, 5);
      assert.equal(new Set(row.slice(1)).size, 4);
      assert.ok(BANK[category].some(r => r[0] === row[0]));
      const q = makeQuestion(category, row, () => 0.5);
      assert.equal(q.options[q.answer], row[1]);
    }
  }
  assert.ok(Object.values(BANK).flat().length >= 1468);
});
