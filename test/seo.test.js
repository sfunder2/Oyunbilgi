'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../src/app');

async function withServer(env, fn) {
  const saved = {};
  for (const [k, v] of Object.entries(env)) { saved[k] = process.env[k]; process.env[k] = v; }
  const srv = createApp({});
  await new Promise((r) => srv.server.listen(0, r));
  try { await fn(`http://localhost:${srv.server.address().port}`); }
  finally {
    srv.io.close();
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
}

test('ana sayfa: başlık, açıklama, canonical, Open Graph, JSON-LD ve görünür metin', async () => {
  await withServer({}, async (url) => {
    const html = await (await fetch(`${url}/`)).text();
    assert.match(html, /<title>[^<]*Oyunbilgi Arena[^<]*<\/title>/);
    assert.match(html, /<meta name="description" content="[^"]{60,}/);
    assert.match(html, /<link rel="canonical" href="https:\/\/oyun\.oyunradari\.com\/">/);
    assert.match(html, /property="og:image" content="https:\/\/oyun\.oyunradari\.com\/og\.jpg"/);
    assert.match(html, /application\/ld\+json/);
    assert.match(html, /Oyunbilgi Arena nedir\?/);
    assert.ok(!html.includes('<!--GSC-->'));
    assert.ok(!html.includes('google-site-verification'));
  });
});

test('Search Console doğrulama etiketi ve dosyası ortam değişkeninden gelir', async () => {
  await withServer({ GOOGLE_SITE_VERIFICATION: 'abc_123-XYZ"><script>', GOOGLE_SITE_VERIFICATION_FILE: 'google1a2b3c.html' }, async (url) => {
    const html = await (await fetch(`${url}/`)).text();
    assert.match(html, /<meta name="google-site-verification" content="abc_123-XYZscript">/); // zararlı karakterler temizlenir
    assert.ok(!html.includes('"><script>'));
    const file = await fetch(`${url}/google1a2b3c.html`);
    assert.strictEqual(file.status, 200);
    assert.strictEqual(await file.text(), 'google-site-verification: google1a2b3c.html');
  });
});

test('robots.txt, sitemap.xml ve paylaşım görseli yayınlanır', async () => {
  await withServer({}, async (url) => {
    const robots = await (await fetch(`${url}/robots.txt`)).text();
    assert.match(robots, /Disallow: \/api\//);
    assert.match(robots, /Sitemap: https:\/\/oyun\.oyunradari\.com\/sitemap\.xml/);
    const sm = await fetch(`${url}/sitemap.xml`);
    assert.match(sm.headers.get('content-type'), /xml/);
    assert.match(await sm.text(), /<loc>https:\/\/oyun\.oyunradari\.com\/<\/loc>/);
    const og = await fetch(`${url}/og.jpg`);
    assert.strictEqual(og.status, 200);
    assert.match(og.headers.get('content-type'), /jpeg/);
  });
});
