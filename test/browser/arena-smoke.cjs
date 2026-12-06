'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { createApp } = require('../../src/app');

const screenshots = process.env.ARENA_SCREENSHOT_DIR;
const errors = [];

function watch(page) {
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.url().includes('/arena-6/') && response.status() >= 400) {
      errors.push(response.status() + ' ' + response.url());
    }
  });
}

async function capture(page, name, selector) {
  if (!screenshots) return;
  if (!selector) await page.evaluate(() => window.scrollTo(0, 0));
  const target = selector ? page.locator(selector) : page;
  await target.screenshot({ path: path.join(screenshots, name + '.png'), animations: 'disabled' });
}

async function register(page, name) {
  await page.locator('[data-tab=register]').click();
  await page.locator('#authForm [name=username]').fill(name);
  await page.locator('#authForm [name=password]').fill('test-arena-6-local');
  await page.locator('#authSubmit').click();
  await page.locator('.cinematic-hero').waitFor();
}

async function assertFits(page) {
  const widths = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    viewport: window.innerWidth,
  }));
  assert.ok(widths.content <= widths.viewport, JSON.stringify(widths));
}

async function measureLobby(page, label) {
  const sample = await page.evaluate(async () => {
    const frames = [];
    await new Promise(resolve => {
      function next(time) {
        frames.push(time);
        if (frames.length < 61) requestAnimationFrame(next);
        else resolve();
      }
      requestAnimationFrame(next);
    });
    const assets = performance.getEntriesByType('resource').filter(entry => entry.name.includes('/arena-6/'));
    return {
      renderedFps: Math.round(60000 / (frames.at(-1) - frames[0])),
      artTransferBytes: assets.reduce((total, entry) => total + entry.transferSize, 0),
      artRequests: assets.length,
    };
  });
  const session = await page.context().newCDPSession(page);
  try {
    const heap = await session.send('Runtime.getHeapUsage');
    sample.jsHeapBytes = heap.usedSize;
  } finally {
    await session.detach();
  }
  console.log(label + ' ' + JSON.stringify(sample));
}

async function showModes(page) {
  await page.locator('.ux-hero-secondary').click();
  assert.equal(await page.locator('#modeCards .mode-card').count(), 7);
  for (const image of await page.locator('#modeCards img').all()) {
    await image.scrollIntoViewIfNeeded();
    await image.evaluate(element => element.decode());
  }
}

async function playMode(page, variant, touch = false) {
  await page.locator('[data-feature-mode=' + variant + ']')[touch ? 'tap' : 'click']();
  assert.equal(await page.locator('[data-variant=' + variant + ']').getAttribute('aria-pressed'), 'true');
  await page.locator('.mode.solo')[touch ? 'tap' : 'click']();
}

async function openProfile(page) {
  await page.locator('#sideNav [data-goto=personalHub]').click();
  await page.locator('.avatar-collection-panel summary').click();
  await page.locator('.portrait-choice').last().waitFor();
}

async function run() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'oyunbilgi-browser-'));
  const { server, io, rooms } = createApp({
    dataFile: path.join(dir, 'test.json'),
    gameConfig: { introMs: 0, questionMs: 45000 },
  });
  let browser;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    if (screenshots) await fs.mkdir(screenshots, { recursive: true });
    browser = await chromium.launch({ executablePath: process.env.ARENA_CHROMIUM });
    const release = await fetch(origin + '/api/version').then(response => response.json());
    assert.equal(release.release, 'arena-6.0');
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 960 }, colorScheme: 'dark' });
    const mobile = await browser.newPage({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      reducedMotion: 'reduce', colorScheme: 'dark',
    });

    for (const [page, label, image] of [
      [desktop, 'desktop', 'hero.webp'],
      [mobile, 'mobile', 'hero-small.webp'],
    ]) {
      watch(page);
      await page.goto(origin);
      await capture(page, 'giris-' + label);
      await register(page, label);
      const background = await page.locator('.cinematic-art').evaluate(element => getComputedStyle(element).backgroundImage);
      assert.ok(background.includes('/arena-6/' + image));
      await assertFits(page);
      await capture(page, 'lobi-' + label);
      await measureLobby(page, label);
    }

    await mobile.setViewportSize({ width: 320, height: 720 });
    await assertFits(mobile);
    await mobile.setViewportSize({ width: 844, height: 390 });
    await assertFits(mobile);
    await mobile.setViewportSize({ width: 390, height: 844 });
    assert.equal(await mobile.locator('html').getAttribute('data-graphics'), 'low');
    await mobile.locator('.arena-settings summary').tap();
    await mobile.locator('#graphicsQuality').selectOption('ultra');
    assert.equal(await mobile.locator('.cinematic-mist').evaluate(element => getComputedStyle(element).display), 'none');
    await mobile.locator('.arena-settings summary').tap();

    await showModes(desktop);
    await capture(desktop, 'oyun-modlari', '#modeCards');
    await openProfile(desktop);
    const tree = desktop.locator('#skillTree');
    assert.equal(await tree.locator('.mastery-node').count(), 50);
    await tree.getByLabel('Ustalık dalı').selectOption('Yarış');
    await tree.getByLabel('Ustalık seviyesi').selectOption('5');
    const tier = tree.getByRole('button', { name: 'Araç uzmanı kilitli' });
    assert.equal(await tier.getAttribute('aria-pressed'), 'true');
    await tree.getByRole('button', { name: '+', exact: true }).click();
    const lastPortrait = desktop.locator('[data-avatar-choice="29"]');
    await lastPortrait.focus();
    await desktop.keyboard.press('Enter');
    await desktop.locator('[data-avatar-choice="29"][aria-pressed=true]').waitFor();
    assert.equal(await desktop.evaluate(() => document.activeElement.dataset.avatarChoice), '29');
    assert.equal(await tier.getAttribute('aria-pressed'), 'true');
    assert.equal(await tree.locator('.mastery-svg').evaluate(element => element.style.width), '125%');
    await tree.getByRole('button', { name: 'Sığdır', exact: true }).click();
    await capture(desktop, 'ustalik', '#skillTree');
    for (const image of await desktop.locator('.portrait-choice img').all()) {
      await image.scrollIntoViewIfNeeded();
      await image.evaluate(element => element.decode());
    }
    assert.equal(await desktop.locator('.portrait-choice img').count(), 30);
    await capture(desktop, 'karakterler', '.avatar-collection-panel');
    await desktop.reload();
    await desktop.locator('.cinematic-hero').waitFor();
    await openProfile(desktop);
    await desktop.locator('[data-avatar-choice="29"][aria-pressed=true]').waitFor();

    await mobile.locator('#bottomNav [data-goto=personalHub]').tap();
    const mobileTree = mobile.locator('#skillTree');
    const mobileGraph = mobileTree.locator('.mastery-svg');
    const beforeZoom = await mobileGraph.evaluate(element => element.clientWidth);
    await mobileTree.getByRole('button', { name: '+', exact: true }).tap();
    assert.ok(await mobileGraph.evaluate(element => element.clientWidth) > beforeZoom);
    await mobileTree.getByRole('button', { name: 'Sığdır', exact: true }).tap();
    assert.equal(await mobileGraph.evaluate(element => element.clientWidth <= element.parentElement.clientWidth), true);
    await mobile.locator('#bottomNav [data-goto=lobbyTop]').tap();
    await playMode(mobile, 'boss', true);
    const boss = mobile.locator('#bossWorld img');
    await boss.waitFor();
    await boss.evaluate(element => element.decode());
    assert.match(await boss.evaluate(element => element.currentSrc), /boss-small/);
    assert.match(await mobile.locator('.boss-hp').textContent(), /900/);
    assert.match(await mobile.locator('.boss-stage').evaluate(element => getComputedStyle(element, '::before').backgroundImage), /boss-cavern-small/);
    assert.equal(await mobile.locator('.boss-stage').evaluate(element => getComputedStyle(element, '::before').animationName), 'none');
    await capture(mobile, 'boss-mobil', '#bossWorld');
    await mobile.locator('#options button').first().tap();
    await mobile.waitForFunction(() => document.querySelector('.boss-damage').textContent.length > 0);

    await desktop.locator('#sideNav [data-goto=lobbyTop]').click();
    await playMode(desktop, 'conquest');
    const map = desktop.locator('#empireMap');
    await map.locator('.empire-tile').first().waitFor();
    assert.equal(await map.locator('.empire-tile').count(), 30);
    await map.locator('.empire-tile').nth(1).focus();
    await desktop.keyboard.press('Enter');
    await map.locator('.empire-tile.inspected[data-tile="1"]').waitFor();
    await map.getByRole('button', { name: '+', exact: true }).click();
    assert.equal(await map.locator('.empire-svg').evaluate(element => element.style.width), '125%');
    const viewport = map.locator('.empire-viewport');
    await viewport.scrollIntoViewIfNeeded();
    const bounds = await viewport.boundingBox();
    const scrollBefore = await viewport.evaluate(element => element.scrollLeft);
    await desktop.mouse.move(bounds.x + bounds.width / 2, bounds.y + 100);
    await desktop.mouse.down();
    await desktop.mouse.move(bounds.x + bounds.width / 2 - 100, bounds.y + 100, { steps: 8 });
    await desktop.mouse.up();
    assert.ok(await viewport.evaluate(element => element.scrollLeft) > scrollBefore);
    assert.equal(await map.locator('.empire-tile.inspected').getAttribute('data-tile'), '1');
    await map.getByRole('button', { name: 'Sığdır', exact: true }).click();
    await desktop.locator('#chatToggle').click();
    await capture(desktop, 'fetih-haritasi', '#empireMap');

    for (const [variant, name] of [['classic', 'klasik'], ['sprint', 'sprint'], ['marathon', 'maraton'], ['media', 'multimedya']]) {
      await desktop.reload();
      await desktop.locator('.ux-hero-secondary').click();
      await desktop.locator('#modeCards [data-variant=' + variant + ']').click();
      await desktop.locator('.mode.solo').click();
      await desktop.locator('#view-game[data-variant=' + variant + '] #options button').first().waitFor();
      assert.match(await desktop.locator('#view-game .question-card').evaluate(element => getComputedStyle(element).backgroundImage),
        new RegExp('mode-' + variant + '\\.webp'));
      if (variant === 'classic') await capture(desktop, name, '#view-game .question-card');
    }

    await desktop.reload();
    await playMode(desktop, 'royale');
    await desktop.locator('#roomCode').waitFor();
    const code = await desktop.locator('#roomCode').textContent();
    await mobile.goto(origin + '/?oda=' + code);
    await mobile.locator('#roomCode').waitFor();
    assert.equal(await mobile.locator('#roomCode').textContent(), code);
    await desktop.locator('#startBtn').click();
    await desktop.locator('#royaleWorld').waitFor();
    await mobile.locator('#royaleWorld').waitFor();
    await capture(desktop, 'battle-royale', '#royaleWorld');
    await desktop.reload();
    await desktop.locator('#royaleWorld').waitFor();
    assert.match(await desktop.locator('#royaleWorld .royale-count').textContent(), /2 \/ 2/);
    assert.equal(await desktop.locator('#royaleWorld .royale-player').count(), 2);
    assert.deepEqual(errors, []);
    console.log('Chromium: seven game modes, avatar persistence, touch, keyboard, map panning, mastery state, reduced motion and Battle Royale reconnect passed.');
  } finally {
    if (browser) await browser.close();
    for (const room of rooms.values()) room.stop();
    await new Promise(resolve => io.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
}

run().catch(error => {
  console.error(error);
  if (errors.length) console.error(errors);
  process.exitCode = 1;
});
