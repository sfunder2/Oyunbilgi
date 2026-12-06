'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { BANK, CATEGORIES, buildRounds, makeQuestion } = require('../src/questions');

test('soru bankası: her satır tutarlı (şık sayısı, tekrar yok, doğru cevap listede)', () => {
  const problems = [];
  const seen = new Map();
  for (const cat of CATEGORIES) {
    assert.ok(BANK[cat].length >= 8, `${cat} en az 8 soru içermeli`);
    for (const row of BANK[cat]) {
      const [text, correct, ...wrong] = row;
      const options = [correct, ...wrong];
      const tf = wrong.length === 1;
      if (typeof text !== 'string' || text.length < 8 || text.length > 190) problems.push(`${cat}: soru uzunluğu: ${text}`);
      if (!(tf || wrong.length === 3)) problems.push(`${cat}: şık sayısı: ${text}`);
      if (new Set(options.map((o) => String(o).trim().toLocaleLowerCase('tr'))).size !== options.length) problems.push(`${cat}: tekrar eden şık: ${text}`);
      if (options.some((o) => typeof o !== 'string' || !o.trim() || o.length > 160)) problems.push(`${cat}: şık biçimi: ${text}`);
      if (tf && !(options.includes('Doğru') && options.includes('Yanlış'))) problems.push(`${cat}: D/Y şıkları: ${text}`);
      const key = text.trim().toLocaleLowerCase('tr');
      if (seen.has(key)) problems.push(`${cat}: aynı soru ${seen.get(key)} kategorisinde de var: ${text}`);
      seen.set(key, cat);
    }
  }
  assert.deepStrictEqual(problems, []);
});

test('makeQuestion: çoktan seçmeli şıklar karışır, Doğru/Yanlış sırası sabit kalır', () => {
  const q = makeQuestion('K', ['Soru metni burada', 'A', 'B', 'C', 'D']);
  assert.strictEqual(q.options.length, 4);
  assert.strictEqual(q.options[q.answer], 'A');
  const tf = makeQuestion('K', ['Bir ifade burada', 'Yanlış', 'Doğru']);
  assert.deepStrictEqual(tf.options, ['Doğru', 'Yanlış']);
  assert.strictEqual(tf.options[tf.answer], 'Yanlış');
});

test('turlar: her tur tek kategoriden, istenen sayıda soru içerir', () => {
  const rounds = buildRounds(5, 3);
  assert.strictEqual(rounds.length, 5);
  for (const r of rounds) {
    assert.strictEqual(r.questions.length, 3);
    assert.ok(r.questions.every((q) => q.category === r.category && q.options[q.answer] !== undefined));
  }
});
