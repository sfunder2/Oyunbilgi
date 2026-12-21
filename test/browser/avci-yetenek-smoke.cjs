'use strict';
// Yetenek ağacı tarayıcı duman testi: node test/browser/avci-yetenek-smoke.cjs [ekran-klasörü]
// Kayıt olunur, seviye verilir, masaüstünde düğüm açılır, uzmanlık seçilir; telefonda dokunarak
// düğüm açılır ve dal düğmeleriyle kaydırılır. Konsolda hata olmamalı.
const assert = require('node:assert/strict');
const path = require('node:path');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const { createApp } = require('../../src/app');
const hero = require('../../src/hero');

const shots = process.argv[2] || null;
const shot = (page, name) => shots && page.screenshot({ path: path.join(shots, name) });

(async () => {
  const srv = createApp({});
  await new Promise((r) => srv.server.listen(0, r));
  const base = `http://localhost:${srv.server.address().port}`;
  const browser = await chromium.launch({ executablePath: process.env.ARENA_CHROMIUM });
  const errors = [];
  try {
    const reg = await (await fetch(base + '/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'agacci', password: 'gizli123' }) })).json();
    const user = srv.auth.getUser('agacci');
    user.platform = { ...(user.platform || {}), xp: hero.xpForLevel(14) };

    // Misafir: salt okunur
    const guest = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    guest.on('pageerror', (e) => errors.push(e.message));
    await guest.goto(base + '/avci-yetenek.html');
    await guest.waitForSelector('.node');
    assert.ok(await guest.isVisible('#guest'), 'misafir uyarısı görünmeli');

    // Masaüstü
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    await ctx.addInitScript((t) => localStorage.setItem('oyunbilgi.token', t), reg.token);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(base + '/avci-yetenek.html?sinif=savasci');
    await page.waitForSelector('.node.ready');
    assert.equal(await page.textContent('#ptAvail'), '13');
    const learnNode = async (p, key) => {
      await p.click(`.node[data-key="${key}"]`);
      await p.waitForSelector('#detail:not([hidden])');
      const before = await p.evaluate(() => window.__yetenek.view.spent);
      if (await p.isDisabled('#dLearn')) throw Error(key + ': ' + await p.textContent('#dReason') + ' / ' + await p.textContent('#dName'));
      await p.click('#dLearn');
      await p.waitForFunction((b) => window.__yetenek.view.spent > b, before);
    };
    for (const key of ['savasci.demir-deri', 'savasci.demir-deri', 'savasci.kalkan-ustasi', 'savasci.dayaniklilik', 'savasci.kalkan-ustasi', 'savasci.kalkan-darbesi', 'savasci.keskin-kilic', 'savasci.hizli-el']) await learnNode(page, key);
    // Uzmanlık
    await page.click('[data-spec=kale]');
    await page.click('#cfYes');
    await page.waitForSelector('.spec-on');
    await learnNode(page, 'savasci.dayaniklilik');
    await learnNode(page, 'savasci.demir-deri');
    await learnNode(page, 'savasci.son-siper');
    assert.equal(user.avci.talents.spec.savasci, 'kale', 'uzmanlık sunucuda kaydedilmeli');
    assert.equal(user.avci.talents.ranks['savasci.son-siper'], 1);
    // Kilitli düğüm: düğme pasif, sebep yazılı
    await page.click('.node[data-key="savasci.ofke-patlamasi"]');
    assert.ok(await page.isDisabled('#dLearn'));
    assert.match(await page.textContent('#dReason'), /uzmanlığında|puan/);
    await shot(page, 'masaustu-agac.png');
    // Yakınlaştırma ve sürükleme
    const s0 = await page.evaluate(() => window.__yetenek.cam.s);
    await page.mouse.move(640, 450);
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(100);
    assert.ok(await page.evaluate(() => window.__yetenek.cam.s) > s0, 'tekerlek yakınlaştırmalı');
    const x0 = await page.evaluate(() => window.__yetenek.cam.x);
    await page.mouse.move(60, 300); await page.mouse.down(); await page.mouse.move(300, 360, { steps: 6 }); await page.mouse.up();
    assert.notEqual(await page.evaluate(() => window.__yetenek.cam.x), x0, 'sürükleme kaydırmalı');
    // Sınıf değiştirme
    await page.click('[data-class=buyucu]');
    await page.waitForFunction(() => window.__yetenek.view.class === 'buyucu');
    assert.equal(await page.textContent('#ptAvail'), '13', 'diğer sınıfın puanı ayrı');

    // Telefon dikey
    const phone = await browser.newContext({ ...require('playwright').devices['iPhone 13'] });
    await phone.addInitScript((t) => localStorage.setItem('oyunbilgi.token', t), reg.token);
    const m = await phone.newPage();
    m.on('pageerror', (e) => errors.push(e.message));
    await m.goto(base + '/avci-yetenek.html?sinif=suikastci');
    await m.waitForSelector('.node.ready');
    assert.ok(await m.isVisible('#branchChips'), 'telefonda dal düğmeleri görünmeli');
    await m.tap('.node[data-key="suikastci.sessiz-adim"]');
    await m.waitForSelector('#detail:not([hidden])');
    await m.tap('#dLearn');
    await m.waitForFunction(() => window.__yetenek.view.spent === 1);
    await shot(m, 'telefon-dikey.png');
    await m.tap('#branchChips [data-branch="2"]');
    await m.waitForTimeout(500);
    await m.tap('#detailClose');
    await shot(m, 'telefon-dal-3.png');
    // Telefon yatay
    const land = await browser.newContext({ ...require('playwright').devices['iPhone 13 landscape'] });
    await land.addInitScript((t) => localStorage.setItem('oyunbilgi.token', t), reg.token);
    const l = await land.newPage();
    l.on('pageerror', (e) => errors.push(e.message));
    await l.goto(base + '/avci-yetenek.html?sinif=suikastci');
    await l.waitForSelector('.node.learned');
    await shot(l, 'telefon-yatay.png');
    assert.deepEqual(errors, []);
    console.log('yetenek ağacı duman testi geçti');
  } finally {
    await browser.close();
    srv.server.closeAllConnections?.();
    srv.server.close();
    srv.io?.close?.();
  }
})().catch((e) => { console.error(e); process.exit(1); });
