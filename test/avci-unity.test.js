'use strict';
// Gölge Avcısı Unity denemesi: sayfa, köprü, modeller ve sıkıştırılmış Unity dosyalarının doğru başlıklarla sunulması.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { createApp } = require('../src/app');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('sayfa köprüyü kurar, soruları sunucudan alır ve doğru cevabı göndermez', () => {
  const html = read('public/avci-unity.html');
  assert.match(html, /avci-unity\/avci-unity\.js/);
  assert.match(html, /href="\/avci\.html"/, 'Unity yoksa klasik sürüme yol var');
  const js = read('public/avci-unity/avci-unity.js');
  for (const fn of ['ready(', 'hud(', 'ask(', 'event(']) assert.ok(js.includes(fn), fn);
  assert.match(js, /\/api\/avci\/soru/); assert.match(js, /\/api\/avci\/cevap/);
  assert.match(js, /SendMessage\('OyunBridge'/);
  const jslib = read('unity/com.oyunbilgi.avci/Runtime/Plugins/WebGL/OyunbilgiBridge.jslib');
  for (const fn of ['OyunReady', 'OyunHud', 'OyunAsk', 'OyunEvent']) {
    assert.ok(jslib.includes(fn + ':'), fn);
    assert.ok(read('unity/com.oyunbilgi.avci/Runtime/Bridge.cs').includes(`static extern void ${fn}(`), fn);
  }
  // Unity'den sayfaya gelen olay ve aksiyon adları iki tarafta aynı.
  const game = read('unity/com.oyunbilgi.avci/Runtime/AvciGame.cs');
  for (const a of ['bilgi', 'durdur', 'devam', 'yeniden']) assert.ok(game.includes(`"${a}"`), a);
  for (const e of ['dalga', 'elit', 'bitti', 'odak-az', 'ses']) { assert.ok(game.includes(`"${e}"`), e); assert.ok(js.includes(`'${e}'`), e); }
});

test('modeller CC0 lisanslı ve beklenen animasyonları içerir', () => {
  const dir = path.join(root, 'public/avci/models');
  for (const f of ['KAYKIT-ADVENTURERS-LICENSE.txt', 'KAYKIT-SKELETONS-LICENSE.txt']) assert.match(fs.readFileSync(path.join(dir, f), 'utf8'), /CC0/);
  const anims = (f) => {
    const b = fs.readFileSync(path.join(dir, f)); const len = b.readUInt32LE(12);
    return JSON.parse(b.subarray(20, 20 + len).toString('utf8')).animations.map((a) => a.name);
  };
  const hunter = read('unity/com.oyunbilgi.avci/Runtime/Hunter.cs') + read('unity/com.oyunbilgi.avci/Runtime/AvciGame.cs');
  const skel = read('unity/com.oyunbilgi.avci/Runtime/Skeleton.cs');
  const used = (src) => [...src.matchAll(/(?:Loop|Once|Length)\("([A-Za-z0-9_]+)"/g)].map((m) => m[1]).concat([...src.matchAll(/"(Dualwield_[A-Za-z_]+)"/g)].map((m) => m[1]));
  const a = anims('avci.glb'); for (const n of used(hunter)) assert.ok(a.includes(n), 'avcı: ' + n);
  for (const f of ['iskelet.glb', 'iskelet-savasci.glb']) { const s = anims(f); for (const n of used(skel)) assert.ok(s.includes(n), f + ': ' + n); }
});

test('HTTP: Unity .br/.gz dosyaları Content-Encoding ile, sayfa ve modeller yayında', async () => {
  const dir = path.join(root, 'public/unity/test-' + process.pid);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'x.wasm.br'), zlib.brotliCompressSync(Buffer.from('wasm')));
  fs.writeFileSync(path.join(dir, 'x.framework.js.gz'), zlib.gzipSync(Buffer.from('js')));
  const srv = createApp({ dataFile: path.join(os.tmpdir(), `avci-unity-${process.pid}.json`) });
  await new Promise((r) => srv.server.listen(0, r));
  const url = `http://localhost:${srv.server.address().port}`;
  try {
    const base = `/unity/test-${process.pid}/`;
    const br = await fetch(url + base + 'x.wasm.br');
    assert.strictEqual(br.status, 200);
    assert.strictEqual(br.headers.get('content-type'), 'application/wasm');
    assert.strictEqual(await br.text(), 'wasm', 'fetch Content-Encoding ile açar');
    const gz = await fetch(url + base + 'x.framework.js.gz');
    assert.match(gz.headers.get('content-type'), /javascript/);
    assert.strictEqual(await gz.text(), 'js');
    for (const f of ['/avci-unity.html', '/avci-unity/avci-unity.js', '/avci-unity/avci-unity.css', '/avci/models/avci.glb']) {
      const r = await fetch(url + f); assert.strictEqual(r.status, 200, f); await r.arrayBuffer();
    }
  } finally {
    srv.server.closeAllConnections?.();
    await new Promise((r) => srv.server.close(r));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
