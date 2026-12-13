'use strict';
// 2D savaş sahnesi prototipi: sayfa, PixiJS modülü ve çizimler sunucudan doğru türde gelir.
const test = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../src/app');

test('2D sahne prototipi ve PixiJS modülü yayınlanır', async () => {
  const ctx = createApp({});
  await new Promise((r) => ctx.server.listen(0, r));
  const url = 'http://localhost:' + ctx.server.address().port;
  try {
    const page = await fetch(url + '/sahne-2d.html');
    assert.strictEqual(page.status, 200);
    const html = await page.text();
    assert.match(html, /noindex/);
    assert.match(html, /type="module" src="sahne-2d\/sahne-2d\.js/);
    const js = await (await fetch(url + '/sahne-2d/sahne-2d.js')).text();
    const vendor = js.match(/from '\.\.\/(vendor\/pixi-[\d.]+\.min\.mjs)'/);
    assert.ok(vendor, 'PixiJS yerel kopyadan yüklenir');
    const lib = await fetch(url + '/' + vendor[1]);
    assert.strictEqual(lib.status, 200);
    assert.match(lib.headers.get('content-type'), /javascript/);
    for (const asset of ['/arena-7/hero-avci.svg', '/arena-7/enemy-buz.svg', '/arena-6/arena-frost.webp', '/arena-6/arena-frost-small.webp']) {
      assert.strictEqual((await fetch(url + asset)).status, 200, asset);
    }
  } finally {
    await new Promise((r) => ctx.server.close(r));
    ctx.io?.close?.();
  }
});
