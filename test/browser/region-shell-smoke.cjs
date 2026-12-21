'use strict';
// Bölge seçici ve boss arayüzü için tarayıcı sözleşme testi: node test/browser/region-shell-smoke.cjs [ekran-klasörü]
// Unity burada açıkça taklit edilir (mock): bu test oynanış ya da 3B sahne kanıtı değildir.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { once } = require('node:events');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const { createApp } = require('../../src/app');

const mock = (withRegion) => `
window.mockMessages=[];
window.createUnityInstance=async()=>{
  const id=new URLSearchParams(location.search).get('bolge')==='donmus-orman'?'donmus-orman':'mezarlik';
  const info=id==='donmus-orman'
    ?{id,title:'Donmuş Orman',subtitle:'Balbal taşlarının arasında Ayaz Bekçisi uyanıyor',boss:'Kırağan',bossEpithet:'Ayaz Bekçisi',scripted:true}
    :{id,title:'Lanetli Mezarlık',subtitle:"Albastı'nın mezar taşları arasında gece hücumu",boss:'Gece Muhafızı',bossEpithet:'Mezarlığın bekçisi',scripted:false};
  setTimeout(()=>{
    window.OyunUnity.event('surum','horde-forge-1');
    ${withRegion ? "window.OyunUnity.event('bolge',JSON.stringify(info));" : ''}
    window.OyunUnity.ready();
    window.OyunUnity.hud(JSON.stringify({hp:80,maxHp:100,focus:40,potions:2,wave:1,kills:4,left:14,level:1,essence:4,nextEssence:5,seconds:7,duration:180,bossHp:0,bossMax:0,dodge:0}));
  },50);
  return {SendMessage:(o,m,a)=>window.mockMessages.push([m,a])};
};`;

async function run() {
  const shots = process.argv[2];
  if (shots) await fs.mkdir(shots, { recursive: true });
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'region-shell-'));
  const { server } = createApp({ dataFile: path.join(dir, 'test.json') });
  let browser;
  try {
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch(process.env.ARENA_CHROMIUM ? { executablePath: process.env.ARENA_CHROMIUM } : {});
    for (const [name, viewport, mobile] of [['telefon-dikey', { width: 390, height: 844 }, true], ['telefon-yatay', { width: 844, height: 390 }, true], ['masaustu', { width: 1280, height: 720 }, false]]) {
      const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: shots ? 2 : 1 });
      const page = await context.newPage();
      const errors = []; page.on('pageerror', (e) => errors.push(e.message));
      await page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return type === 'webgl2' ? {} : original.call(this, type, ...rest); };
      });
      await page.route('**/unity/avci-forge/Build/avci-forge.loader.js', (route) =>
        route.request().method() === 'HEAD' ? route.fulfill({ status: 200, body: '' })
          : route.fulfill({ status: 200, contentType: 'application/javascript', body: mock(true) }));
      await page.goto(origin + '/avci-forge.html?x=1');
      await page.locator('#regionPick').waitFor({ state: 'visible' });
      assert.equal(await page.locator('.region-card').count(), 2);
      assert.equal(await page.locator('.region-card[aria-pressed=true]').getAttribute('data-region'), 'mezarlik');
      const box = await page.locator('#intro .panel').boundingBox();
      assert.ok(box.y >= -1 && box.x >= -1 && box.x + box.width <= viewport.width + 1, 'panel ekrana sığar ' + JSON.stringify(box));
      await Promise.all([page.waitForURL(/bolge=donmus-orman/), page.locator('.region-card[data-region=donmus-orman]').click()]);
      assert.match(page.url(), /\?x=1&bolge=donmus-orman$/);
      await page.locator('.region-card[data-region=donmus-orman][aria-pressed=true]').waitFor();
      assert.equal(await page.locator('#introEyebrow').textContent(), 'Donmuş Orman');
      assert.match(await page.locator('#introText').textContent(), /Kırağan ile yüzleş/);
      if (shots) await page.screenshot({ path: path.join(shots, 'bolge-secimi-' + name + '.png') });
      await page.locator('#begin').click();
      assert.ok((await page.evaluate(() => window.mockMessages.map((m) => m[1]))).includes('basla'));
      await page.evaluate(() => {
        window.OyunUnity.event('elit', '');
        window.OyunUnity.hud(JSON.stringify({ hp: 64, maxHp: 100, focus: 100, potions: 2, wave: 6, kills: 88, left: 9, level: 7, essence: 4, nextEssence: 23, seconds: 158, duration: 180, bossHp: 300, bossMax: 640, bossDefeated: false, dodge: 0 }));
      });
      await page.locator('#boss').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#bossName').textContent(), 'Kırağan');
      assert.equal(await page.locator('#objective').textContent(), 'Kırağan ortaya çıktı');
      assert.equal(await page.locator('#missionTitle').textContent(), 'Donmuş Orman');
      await page.evaluate(() => window.OyunUnity.event('boss-yetenek', 'Buz Dikenleri'));
      assert.equal(await page.locator('#toast').textContent(), 'Kırağan: Buz Dikenleri');
      await page.evaluate(() => window.OyunUnity.event('boss-yetenek', '<b>x</b>'));
      assert.equal(await page.locator('#toast').textContent(), 'Kırağan: Buz Dikenleri', 'geçersiz yetenek adı gösterilmez');
      await page.evaluate(() => window.OyunUnity.event('boss-faz', '2'));
      assert.match(await page.locator('#toast').textContent(), /^Kırağan öfkelendi/);
      if (shots) await page.screenshot({ path: path.join(shots, 'boss-arayuzu-' + name + '.png') });
      await page.evaluate(() => window.OyunUnity.event('bitti', JSON.stringify({ wave: 6, kills: 120, level: 9, seconds: 186, success: true })));
      assert.equal(await page.locator('#endTitle').textContent(), 'Kırağan yenildi');
      assert.deepEqual(errors, []);
      await context.close();
    }
    // A build without regions (the current published binary) keeps the original screen.
    const page = await browser.newPage();
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return type === 'webgl2' ? {} : original.call(this, type, ...rest); };
    });
    await page.route('**/unity/avci-forge/Build/avci-forge.loader.js', (route) =>
      route.request().method() === 'HEAD' ? route.fulfill({ status: 200, body: '' })
        : route.fulfill({ status: 200, contentType: 'application/javascript', body: mock(false) }));
    await page.goto(origin + '/avci-forge.html');
    await page.locator('#begin').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#regionPick').isVisible(), false);
    assert.equal(await page.locator('#bossName').textContent(), 'Gece Muhafızı');
    await page.evaluate(() => window.OyunUnity.event('elit', ''));
    assert.equal(await page.locator('#toast').textContent(), 'Gece Muhafızı ortaya çıktı!');
    console.log('region shell smoke: ok');
  } finally {
    await browser?.close(); server.close(); await fs.rm(dir, { recursive: true, force: true });
  }
}
run().catch((e) => { console.error(e); process.exit(1); });
