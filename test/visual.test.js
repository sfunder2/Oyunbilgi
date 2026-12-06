'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const visual = require('../src/visual');
const { buildRounds, registerDynamic, activeCategories, CATEGORIES } = require('../src/questions');

const fakeGames = (n) => Array.from({ length: n }, (_, i) => ({
  id: i + 1, group: i % 2 ? 'rpg' : 'fps', name: `Oyun ${i + 1}`,
  header: `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${i + 1}/header.jpg`,
  shots: [`https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${i + 1}/s1.jpg`, `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${i + 1}/s2.jpg`],
}));

test('safeUrl: yalnızca Steam CDN adreslerine izin verir', () => {
  assert.ok(visual.safeUrl('https://shared.akamai.steamstatic.com/a.jpg'));
  assert.ok(visual.safeUrl('https://cdn.cloudflare.steamstatic.com/a.jpg'));
  assert.strictEqual(visual.safeUrl('http://shared.akamai.steamstatic.com/a.jpg'), null);
  assert.strictEqual(visual.safeUrl('https://evil.example.com/a.jpg'), null);
  assert.strictEqual(visual.safeUrl('https://steamstatic.com.evil.com/a.jpg'), null);
  assert.strictEqual(visual.safeUrl('javascript:alert(1)'), null);
});

test('parseApp: adı temizler, bozuk ya da oyun olmayan kayıtları atlar', () => {
  const ok = { 70: { success: true, data: { type: 'game', name: 'Half-Life®', header_image: 'https://shared.akamai.steamstatic.com/h.jpg', screenshots: [{ path_thumbnail: 'https://shared.akamai.steamstatic.com/s.jpg' }] } } };
  const g = visual.parseApp(70, 'fps', ok);
  assert.strictEqual(g.name, 'Half-Life');
  assert.strictEqual(g.shots.length, 1);
  assert.strictEqual(visual.parseApp(70, 'fps', { 70: { success: false } }), null);
  assert.strictEqual(visual.parseApp(70, 'fps', { 70: { success: true, data: { ...ok[70].data, type: 'dlc' } } }), null);
  assert.strictEqual(visual.parseApp(70, 'fps', { 70: { success: true, data: { ...ok[70].data, header_image: 'https://evil.example.com/h.jpg' } } }), null);
  assert.strictEqual(visual.parseApp(70, 'fps', { 70: { success: true, data: { ...ok[70].data, screenshots: [] } } }), null);
});

test('rows: yeterli oyun yoksa boş; varsa 3 farklı yanlış şık ve görsel içerir', () => {
  visual._setCache({ fetchedAt: Date.now(), games: fakeGames(5) });
  assert.deepStrictEqual(visual.rows('shot'), []);
  visual._setCache({ fetchedAt: Date.now(), games: fakeGames(14) });
  const r = visual.rows('shot');
  assert.strictEqual(r.length, 14);
  for (const row of r) {
    const [, correct, ...wrong] = row;
    assert.strictEqual(wrong.length, 3);
    assert.strictEqual(new Set([correct, ...wrong]).size, 4);
    assert.match(row.image, /^https:\/\//);
  }
  assert.ok(visual.rows('cover').every((row) => row.image.endsWith('header.jpg')));
});

test('görsel kategoriler yalnızca veri varken turlara girer ve soruya görsel taşır', () => {
  registerDynamic(visual.dynamic());
  visual._setCache({ fetchedAt: 0, games: [] });
  assert.deepStrictEqual(activeCategories(), CATEGORIES);
  visual._setCache({ fetchedAt: Date.now(), games: fakeGames(14) });
  const cats = activeCategories();
  assert.ok(cats.includes(visual.SHOT_CAT) && cats.includes(visual.COVER_CAT));
  let sawImage = false;
  for (let i = 0; i < 40 && !sawImage; i++) {
    for (const round of buildRounds(8, 3)) {
      if ([visual.SHOT_CAT, visual.COVER_CAT].includes(round.category)) {
        sawImage = true;
        assert.ok(round.questions.every((q) => /^https:\/\//.test(q.image) && q.options[q.answer]));
      }
    }
  }
  assert.ok(sawImage, 'görsel turu bir şekilde seçilmeli');
  visual._setCache({ fetchedAt: 0, games: [] });
});

test('start: Steam yanıtlarını alır, önbelleğe yazar; ağ hatasında oyun atlanır', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vis-'));
  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    const id = Number(new URL(url).searchParams.get('appids'));
    if (id % 7 === 0) throw new Error('ağ hatası');
    return { ok: true, json: async () => ({ [id]: { success: true, data: { type: 'game', name: `Test Oyunu ${id}`, header_image: `https://shared.akamai.steamstatic.com/${id}/h.jpg`, screenshots: [{ path_thumbnail: `https://shared.akamai.steamstatic.com/${id}/s.jpg` }] } } }) };
  };
  visual._setCache({ fetchedAt: 0, games: [] });
  const done = new Promise((resolve) => { visual.start({ dir, fetchImpl, delayMs: 0, log: resolve }); });
  await done;
  assert.ok(calls >= visual.GAMES.length);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'visual-cache.json'), 'utf8'));
  assert.ok(saved.games.length >= visual.MIN_GAMES && saved.games.length < visual.GAMES.length);
  visual._setCache({ fetchedAt: 0, games: [] });
});
