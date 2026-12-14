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
    for (const f of ['/rpg/rpg.js', '/rpg/rpg-data.js', '/rpg/rpg-art.js', '/rpg/rpg.css']) {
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

const loadData = () => import(pathToFileURL(path.join(__dirname, '..', 'public', 'rpg', 'rpg-data.js')).href);

test('RPG haritaları dikdörtgen; kişiler, kapılar ve varış noktaları yürünebilir yerde', async () => {
  const d = await loadData();
  assert.ok(Object.keys(d.MAPS).length >= 4, 'en az dört bölge');
  for (const [id, m] of Object.entries(d.MAPS)) {
    const w = m.rows[0].length;
    m.rows.forEach((row, y) => assert.strictEqual(row.length, w, `${id} satır ${y}`));
    for (const e of m.entities) {
      assert.ok(!d.SOLID.has(m.rows[e.y][e.x]), `${id}/${e.id} duvarın içinde`);
      assert.ok(d.DIALOG[e.talk], `${id}/${e.id} için konuşma yok`);
      if (e.battle) assert.ok(d.BATTLES[e.battle], `${id}/${e.id} savaşı yok`);
    }
    for (const door of m.doors) {
      const to = d.MAPS[door.to];
      assert.ok(to, `${id} kapısı olmayan haritaya gidiyor: ${door.to}`);
      assert.ok(!d.SOLID.has(to.rows[door.ty][door.tx]), `${id} → ${door.to} varış noktası duvarda`);
      for (let i = 0; i < (door.w || 1); i++) for (let j = 0; j < (door.h || 1); j++) assert.ok(!d.SOLID.has(m.rows[door.y + j][door.x + i]), `${id} kapısı duvarda`);
      if (door.need) assert.ok(door.msg, `${id} kilitli kapının mesajı yok`);
    }
  }
  assert.ok(d.MAPS[d.START.map] && !d.SOLID.has(d.MAPS[d.START.map].rows[d.START.y][d.START.x]), 'başlangıç duvarda olmamalı');
});

test('RPG hikâyesi baştan sona ulaşılabilir: her kilitli kapının anahtarı bir önceki bölgede', async () => {
  const d = await loadData();
  // Bayrak toplayarak haritaları gez: kapının ihtiyacı olan bayrak, ulaşılan haritalardaki bir savaştan gelmeli.
  const reached = new Set([d.START.map]), flags = new Set();
  for (let step = 0; step < 10; step++) {
    for (const id of reached) for (const e of d.MAPS[id].entities) if (e.battle) flags.add(d.BATTLES[e.battle].flag);
    for (const id of [...reached]) for (const door of d.MAPS[id].doors) if (!door.need || flags.has(door.need)) reached.add(door.to);
  }
  assert.deepStrictEqual([...reached].sort(), Object.keys(d.MAPS).sort());
  assert.ok(flags.has('golge'), 'boss savaşına ulaşılmalı');
  for (const ending of [{ kurbaga: 'affedildi', bocek: 'affedildi', yarasa: 'affedildi', golge: 'affedildi' }, { kurbaga: 'yenildi', golge: 'affedildi' }, { golge: 'yenildi' }]) {
    const P = { flags: { ...ending } };
    const pages = d.ENDING(P);
    assert.ok(pages.length >= 2 && ['baris', 'denge', 'sessiz'].includes(P.flags.son));
  }
});

test('RPG savaş soruları dört farklı şıklı, tekrarsız; her savaşta barış yolu var', async () => {
  const d = await loadData();
  const all = new Set();
  for (const [id, b] of Object.entries(d.BATTLES)) {
    assert.ok(b.questions.length >= 8, id);
    for (const q of b.questions) {
      assert.strictEqual(q.length, 5, q[0]);
      assert.strictEqual(new Set(q.slice(1)).size, 4, 'tekrarlanan şık: ' + q[0]);
      assert.ok(!all.has(q[0]), 'aynı soru iki kez: ' + q[0]); all.add(q[0]);
    }
    assert.ok(b.acts.some((a) => a.question), id + ': barış yolunda da soru olmalı');
    assert.ok(b.patterns.length >= 2, id + ': en az iki saldırı deseni');
  }
});

test('Dükkân altın yetmezse satmaz, yeterse altını düşüp eşyayı verir', async () => {
  const d = await loadData();
  const poor = d.DIALOG.alisveris({ gold: 2, flags: {} }, 0);
  assert.ok(!poor[0].give);
  const rich = d.DIALOG.alisveris({ gold: 10, flags: {} }, 0);
  assert.deepStrictEqual(rich[0].give, { gold: -6, item: 'cay' });
});
