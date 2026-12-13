'use strict';
// Gezilebilir 2D RPG prototipi: sayfa ve modüller yayınlanır, harita ve savaş verisi tutarlıdır.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createApp } = require('../src/app');

test('RPG prototipi sayfası ve modülleri yayınlanır', async () => {
  const ctx = createApp({});
  await new Promise((r) => ctx.server.listen(0, r));
  const url = 'http://localhost:' + ctx.server.address().port;
  try {
    const page = await fetch(url + '/rpg.html');
    assert.strictEqual(page.status, 200);
    const html = await page.text();
    assert.match(html, /noindex/);
    assert.match(html, /type="module" src="rpg\/rpg\.js/);
    // Ana menüde Hikâye modu girişi RPG sayfasına götürür
    const index = await (await fetch(url + '/')).text();
    assert.match(index, /data-story-mode[^>]*>.*Hikâye/);
    // Düğme JavaScript yüklenmeden de çalışsın: tıklama doğrudan HTML'de
    assert.strictEqual((index.match(/data-story-mode onclick="location\.href='\/rpg\.html'"/g) || []).length, 2);
    for (const f of ['/rpg/rpg.js', '/rpg/rpg-data.js', '/rpg/rpg.css']) {
      const r = await fetch(url + f);
      assert.strictEqual(r.status, 200, f);
      await r.text();
    }
  } finally {
    ctx.server.closeAllConnections?.();
    await new Promise((r) => ctx.server.close(r));
    ctx.io?.close?.();
  }
});

test('RPG haritası dikdörtgen, kişiler ve başlangıç yürünebilir yerde', async () => {
  const d = await import(pathToFileURL(path.join(__dirname, '..', 'public', 'rpg', 'rpg-data.js')).href);
  const w = d.MAP[0].length;
  d.MAP.forEach((row, y) => assert.strictEqual(row.length, w, 'satır ' + y));
  assert.ok(!d.SOLID.has(d.MAP[d.START.y][d.START.x]), 'başlangıç duvarda olmamalı');
  for (const e of d.ENTITIES) {
    assert.ok(!d.SOLID.has(d.MAP[e.y][e.x]), e.id + ' duvarın içinde');
    assert.ok(d.DIALOG[e.talk], e.id + ' için konuşma yok');
    if (e.battle) assert.ok(d.BATTLES[e.battle], e.id + ' savaşı yok');
  }
  // Kütüphaneden bahçeye geçit açık olmalı
  assert.ok(d.MAP.some((row) => !d.SOLID.has(row[15])), 'kütüphane kapısı kapalı');
});

test('RPG savaş soruları dört farklı şıklı', async () => {
  const d = await import(pathToFileURL(path.join(__dirname, '..', 'public', 'rpg', 'rpg-data.js')).href);
  for (const b of Object.values(d.BATTLES)) {
    assert.ok(b.questions.length >= 6);
    for (const q of b.questions) {
      assert.strictEqual(q.length, 5, q[0]);
      assert.strictEqual(new Set(q.slice(1)).size, 4, 'tekrarlanan şık: ' + q[0]);
    }
    assert.ok(b.acts.some((a) => a.question), 'barış yolunda da soru olmalı');
  }
});
