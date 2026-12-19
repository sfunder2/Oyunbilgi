'use strict';
// Gölge Avcısı tarayıcı duman testi: node test/browser/avci-smoke.cjs
// Sayfa açılır, menüden oyuna girilir, kılıç vuruşu düşmanı yaralar, Bilgi Vuruşu soruyu açar,
// cevap sunucuda kontrol edilir; telefonda dokunmatik düğmeler görünür. Konsolda hata olmamalı.
const assert = require('node:assert/strict');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const { createApp } = require('../../src/app');

(async () => {
  const srv = createApp({});
  await new Promise((r) => srv.server.listen(0, r));
  const url = `http://localhost:${srv.server.address().port}/avci.html`;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('oyunbilgi.avci.kalite', 'dusuk'));
    await page.goto(url);
    await page.waitForSelector('#menu:not([hidden])', { timeout: 60000 });
    await page.click('#mnContinue');
    for (let i = 0; i < 12 && await page.evaluate(() => window.__avci.game.overlay); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(200); }
    assert.equal(await page.evaluate(() => window.__avci.game.overlay), null, 'giriş konuşması kapanmalı');
    // ormandaki kurdun yanına git ve vur
    await page.evaluate(() => { const a = window.__avci; const e = a.enemies.find((x) => x.type === 'kurt'); a.P.pos.set(e.pos.x + 1.5, 0, e.pos.z); a.P.yaw = -Math.PI / 2; });
    await page.waitForTimeout(800);
    for (let i = 0; i < 6; i++) { await page.keyboard.press('KeyK'); await page.waitForTimeout(300); }
    const hurt = await page.evaluate(() => window.__avci.enemies.some((e) => e.type === 'kurt' && e.hp < e.max));
    assert.ok(hurt, 'kılıç kurdu yaralamalı');
    await page.evaluate(() => { window.__avci.P.focus = 100; });
    await page.keyboard.press('KeyF');
    await page.waitForFunction(() => document.querySelectorAll('#qzOpts button').length >= 2, null, { timeout: 15000 });
    await page.keyboard.press('1');
    await page.waitForFunction(() => document.querySelector('.qz-verdict'), null, { timeout: 15000 });
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    mobile.on('pageerror', (e) => errors.push(e.message));
    await mobile.goto(url);
    await mobile.waitForSelector('#menu:not([hidden])', { timeout: 60000 });
    assert.ok(await mobile.isVisible('[data-act=attack]'), 'telefonda kılıç düğmesi görünmeli');
    assert.deepEqual(errors, []);
    console.log('avci-smoke: tamam');
  } finally {
    await browser.close();
    srv.server.closeAllConnections?.(); srv.server.close(); srv.io?.close?.();
  }
})().catch((e) => { console.error(e); process.exit(1); });
