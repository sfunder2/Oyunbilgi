'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { eloDelta, leagueOf, weekKey, normalizeUser } = require('../src/ranking');

test('eşit dereceli takımlarda kazanan +16, kaybeden -16 alır', () => {
  assert.deepStrictEqual(eloDelta([1000], [1000], 1), { a: 16, b: -16 });
  assert.deepStrictEqual(eloDelta([1000], [1000], 0), { a: -16, b: 16 });
  assert.deepStrictEqual(eloDelta([1000], [1000], 0.5), { a: 0, b: 0 });
});

test('güçlü takımın favori galibiyeti az, sürprizi çok puan getirir', () => {
  const fav = eloDelta([1400], [1000], 1).a;
  const upset = eloDelta([1000], [1400], 1).a;
  assert.ok(fav < 8 && upset > 24, `${fav} ${upset}`);
});

test('takım derecesi üyelerin ortalamasıdır', () => {
  assert.deepStrictEqual(eloDelta([900, 1100], [1000], 1), eloDelta([1000], [1000], 1));
});

test('lig sınırları', () => {
  assert.strictEqual(leagueOf(0).name, 'Bronz');
  assert.strictEqual(leagueOf(1099).name, 'Bronz');
  assert.strictEqual(leagueOf(1100).name, 'Gümüş');
  assert.strictEqual(leagueOf(1250).name, 'Altın');
  assert.strictEqual(leagueOf(1400).name, 'Platin');
  assert.strictEqual(leagueOf(1550).name, 'Elmas');
});

test('hafta anahtarı Pazartesi başlar, hafta değişince haftalık puan sıfırlanır', () => {
  assert.strictEqual(weekKey(new Date('2026-12-06T12:00:00Z')), '2026-W49'); // Pazar
  assert.strictEqual(weekKey(new Date('2026-12-07T00:00:00Z')), '2026-W50'); // Pazartesi
  const u = { stats: { points: 500, weeklyPoints: 300, weekKey: '2026-W49' } };
  normalizeUser(u, new Date('2026-12-08T10:00:00Z'));
  assert.strictEqual(u.stats.weeklyPoints, 0);
  assert.strictEqual(u.stats.points, 500);
  assert.strictEqual(u.stats.elo, 1000); // eski kayıt tamamlanır
});
