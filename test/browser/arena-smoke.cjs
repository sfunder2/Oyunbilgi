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
    if (/\/arena-[6789]\//.test(response.url()) && response.status() >= 400) {
      errors.push(response.status() + ' ' + response.url());
    }
  });
}

async function capture(page, name, selector, animations = 'disabled') {
  if (!screenshots) return;
  if (!selector) await page.evaluate(() => window.scrollTo(0, 0));
  const target = selector ? page.locator(selector) : page;
  await target.screenshot({ path: path.join(screenshots, name + '.png'), animations });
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
    viewport: document.documentElement.clientWidth,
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
    const assets = performance.getEntriesByType('resource').filter(entry => /\/arena-[6789]\//.test(entry.name));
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
  await page.locator('.ux-hero-secondary[data-ux-go]').click();
  assert.equal(await page.locator('#modeCards .mode-card').count(), 7);
  for (const image of await page.locator('#modeCards img').all()) {
    await image.scrollIntoViewIfNeeded();
    await image.evaluate(element => element.decode());
  }
}

// Sayfa yenileme süren tek oyunculu maça geri döndürür. Lobiye dönmek için önce maçtan açıkça çık.
async function leaveMatch(page) {
  if (await page.locator('body[data-view=lobby]').count()) return;
  await page.locator('#sessionLeave').click();
  await page.locator('body[data-view=lobby]').waitFor();
}

async function playMode(page, variant, touch = false) {
  await page.locator('[data-feature-mode=' + variant + ']')[touch ? 'tap' : 'click']();
  assert.equal(await page.locator('[data-variant=' + variant + ']').getAttribute('aria-pressed'), 'true');
  await page.locator('.mode.solo')[touch ? 'tap' : 'click']();
}

async function openProfile(page) {
  await page.locator('#sideNav [data-goto=heroTabs]').click();
  await page.locator('[data-hero-tab=collection]').click();
  await page.locator('.avatar-collection-panel summary').click();
  await page.locator('.portrait-choice').last().waitFor();
}

async function answerQuestion(page, room, correct, input = 'click') {
  const { answer, options } = room.current.q;
  const choice = correct ? answer : (answer + 1) % options.length;
  await page.locator('#options [data-choice="' + choice + '"]')[input]();
}

async function captureCombat(page, name) {
  if (!screenshots) return;
  await page.locator('.boss-world').evaluate(world => {
    for (const animation of world.getAnimations({ subtree: true })) {
      animation.pause();
      animation.currentTime = 620;
    }
  });
  await capture(page, name, '#bossWorld', 'allow');
}

async function run() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'oyunbilgi-browser-'));
  const gameConfig = { introMs: 2300, questionMs: 45000, rounds: 1, questionsPerRound: 2, revealMs: 1500 };
  const { server, io, rooms, auth } = createApp({ dataFile: path.join(dir, 'test.json'), gameConfig });
  let browser;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    if (screenshots) await fs.mkdir(screenshots, { recursive: true });
    browser = await chromium.launch({ executablePath: process.env.ARENA_CHROMIUM });
    const release = await fetch(origin + '/api/version').then(response => response.json());
    assert.equal(release.release, 'arena-9.0');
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
      await page.locator('#gameWorld[data-scene=dawn]').waitFor({state:'attached'});
      await assertFits(page);
      assert.ok(await page.locator('#authSubmit').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
      await capture(page, 'giris-' + label);
      if (page === mobile) {
        await page.setViewportSize({ width: 844, height: 390 });
        await page.locator('[data-tab=register]').tap({ trial: true });
        await page.setViewportSize({ width: 390, height: 844 });
      }
      await register(page, label);
      const background = await page.locator('.cinematic-art').evaluate(element => getComputedStyle(element).backgroundImage);
      assert.ok(background.includes('/arena-6/' + image));
      const hall = await page.locator('#launch').evaluate(element => getComputedStyle(element, '::before').backgroundImage);
      assert.match(hall, label === 'mobile' ? /hall-small\.webp/ : /hall\.webp/);
      await assertFits(page);
      await page.locator('#launchArt[data-cast]').evaluate(img=>img.decode());
      assert.ok(await page.locator('#launchAgenda').isVisible());
      if(label==='desktop'){
        await page.locator('#navFold').click();
        assert.equal(await page.locator('#navFold').getAttribute('aria-expanded'),'false');
        await page.locator('#navFold').click();
      }
      await capture(page, 'lobi-' + label);
      await measureLobby(page, label);
    }

    // Exercise a real WebGL2 renderer where available, including the illustrated fallback.
    const canRender = await desktop.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'));
    await desktop.locator('#rigToggle').click();
    if(canRender){
      await desktop.locator('.rig-active canvas[data-class=buyucu]').waitFor();
      await desktop.locator('#rigLeft').click();
      await desktop.locator('#rigStrike').click();
      await desktop.locator('#rigToggle').click();
      await desktop.locator('#launchArt').waitFor();
    }else{
      await desktop.locator('#rigNotice').filter({hasText:'Çizim görünümü'}).waitFor();
    }
    const more = mobile.locator('.ux-mobile-more');
    assert.equal(await more.getAttribute('open'), null);
    await more.locator('summary').tap();
    assert.notEqual(await more.getAttribute('open'), null);
    await more.locator('summary').tap();
    assert.equal(await more.getAttribute('open'), null);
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
    await desktop.locator('.arena-settings summary').click();
    await desktop.locator('#graphicsQuality').selectOption('high');
    await desktop.locator('.arena-settings summary').click();
    const classicCard = desktop.locator('#modeCards [data-variant=classic]');
    await classicCard.focus();
    await desktop.keyboard.press('ArrowRight');
    assert.ok(await desktop.locator('.mode-stage-art').evaluate(el => el.getAnimations().length > 0));
    assert.equal(await desktop.locator('#modeCards [data-variant=sprint]').getAttribute('aria-pressed'), 'true');
    assert.equal(await desktop.locator('#modeStage').getAttribute('data-selected-mode'), 'sprint');
    assert.match(await desktop.locator('#uxModeFacts').textContent(), /9 soru/);
    assert.match(await desktop.locator('.mode-stage-art').evaluate(el => getComputedStyle(el).backgroundImage), /deck-sprint\.webp/);
    assert.ok(await desktop.locator('#deckTeamSizes').evaluate(el => [...el.querySelectorAll('button')].every(button => button.scrollWidth <= button.clientWidth)));
    await capture(desktop, 'oyun-modlari', '#modesSection');
    await desktop.keyboard.press('End');
    assert.equal(await desktop.locator('#modeStage').getAttribute('data-selected-mode'), 'media');
    await capture(desktop, 'mod-multimedya', '#modeStage');
    await desktop.locator('#sideNav [data-goto=heroTabs]').click();
    await desktop.locator('[data-hero-tab=hero]').click();
    await desktop.locator('[data-hero-class=nisanci]').click();
    await desktop.locator('[data-hero-class=nisanci][aria-pressed=true]').waitFor();
    assert.equal(await desktop.locator('#heroHub .kit-slot').count(), 4);
    await desktop.locator('.profile-rig-toggle').click();
    if(canRender){
      await desktop.locator('#heroHub .rig-active canvas[data-class=nisanci]').waitFor();
      await desktop.locator('.profile-rig-turn').first().click();
      await desktop.locator('.profile-rig-toggle').click();
    }else{
      await desktop.locator('.profile-rig-notice').filter({hasText:'Çizim görünümü'}).waitFor();
    }
    await capture(desktop, 'kahraman-ekipman', '#heroHub');
    await desktop.locator('[data-hero-tab=treasure]').click();
    await desktop.locator('#shopSlotFilter').selectOption('weapon');
    assert.equal(await desktop.locator('.shop-item:visible').count(), 4);
    for(const image of await desktop.locator('.gear-art:visible').all()) await image.evaluate(img=>img.decode());
    await capture(desktop, 'hazine', '#shopHub');
    await desktop.locator('#shopOwnershipFilter').selectOption('owned');
    assert.equal(await desktop.locator('.shop-item:visible').count(), 0);
    assert.equal(await desktop.locator('.shop-empty').isVisible(), true);
    await desktop.locator('#shopOwnershipFilter').selectOption('all');
    await openProfile(desktop);
    const tree = desktop.locator('#skillTree');
    assert.equal(await tree.locator('.mastery-node').count(), 50);
    assert.equal(await tree.locator('.mastery-branch').count(), 5);
    await tree.locator('.mastery-branch').first().click();
    assert.equal(await tree.locator('.mastery-branch[aria-pressed=true]').count(), 1);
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

    await mobile.locator('.cinematic-hero [data-expedition-open]').tap();
    const journal = mobile.locator('#expeditionDialog');
    await journal.locator('[data-state=active]').waitFor();
    assert.equal(await journal.locator('#expeditionStatus').textContent(), '0/3 bölüm tamamlandı');
    assert.equal(await journal.locator('#expeditionGear button:disabled').count(), 3);
    for (const size of [{ width: 320, height: 720 }, { width: 844, height: 390 }, { width: 390, height: 844 }]) {
      await mobile.setViewportSize(size);
      assert.ok(await journal.evaluate(el => el.scrollWidth <= el.clientWidth));
      assert.ok(await journal.evaluate(el => el.getBoundingClientRect().height < window.innerHeight));
    }
    await capture(mobile, 'kesif-gunlugu-mobil', '#expeditionDialog');
    await journal.locator('#expeditionBestiary summary').nth(1).tap();
    await journal.locator('details[open] img').evaluate(img => img.decode());
    assert.match(await journal.locator('details[open] p').textContent(), /buz kalkanı/i);
    await journal.getByRole('button', { name: 'Kapat' }).tap();

    await mobile.locator('#heroPlay').tap();
    await mobile.locator('.mode.solo').waitFor();
    assert.equal(await mobile.locator('#modeStage').getAttribute('data-selected-mode'), 'classic');
    assert.match(await mobile.locator('.mode-stage-art').evaluate(el => getComputedStyle(el).backgroundImage), /deck-classic-small/);
    await assertFits(mobile);
    const roomCount = rooms.size;
    await mobile.locator('#practiceOpen').tap();
    const practice = mobile.locator('#practiceDialog');
    assert.equal(await mobile.evaluate(() => document.activeElement.id), 'practiceStart');
    await practice.locator('#practiceStart').tap();
    assert.equal(await practice.locator('#practiceClock').getAttribute('max'), '15');
    await practice.locator('#practiceFifty').tap();
    assert.equal(await practice.locator('#practiceAnswers button:visible').count(), 2);
    await practice.locator('#practiceTime').tap();
    assert.equal(await practice.locator('#practiceClock').getAttribute('max'), '20');
    await mobile.keyboard.press('2');
    await practice.getByText('Doğru! Mario’nun kardeşi Luigi.').waitFor();
    await capture(mobile, 'deneme-mobil', '#practiceDialog');
    await practice.locator('#practiceRetry').tap();
    assert.equal(await practice.locator('#practiceAnswers button:visible').count(), 4);
    await practice.locator('#practiceSkip').tap();
    await practice.getByText('Soruyu pas geçtin.', { exact: false }).waitFor();
    await mobile.keyboard.press('Escape');
    await practice.waitFor({ state: 'hidden' });
    assert.equal(rooms.size, roomCount);
    const rail = mobile.locator('#modeCards');
    assert.ok(await rail.evaluate(el => el.scrollWidth <= el.clientWidth));
    assert.equal(await rail.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length), 2);
    assert.equal(await rail.locator('.mode-card:visible').count(), 7);
    await mobile.locator('#modeCards [data-variant=boss]').tap();
    await mobile.locator('#bossChoice').waitFor();
    assert.equal(await mobile.locator('#deckTeamSizes').isVisible(), false);
    assert.equal(await mobile.locator('.mode-stage-art').evaluate(el => el.getAnimations().length), 0);
    await assertFits(mobile);
    await capture(mobile, 'mod-boss-mobil', '#modesSection');
    await mobile.locator('#modeCards [data-variant=classic]').tap();
    assert.equal(await mobile.locator('#deckTeamSizes').isVisible(), true);
    assert.equal(await mobile.locator('body').getAttribute('data-view'), 'lobby');
    await mobile.locator('.mode.solo').tap();
    await mobile.locator('#options .option').first().waitFor();
    assert.equal(await mobile.locator('#chatPanel').isVisible(), false);
    for (const viewport of [{ width: 320, height: 720 }, { width: 375, height: 812 }, { width: 844, height: 390 }]) {
      await mobile.setViewportSize(viewport);
      await assertFits(mobile);
      await mobile.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      const leave = await mobile.locator('#sessionLeave').boundingBox();
      assert.ok(leave && leave.y >= 0 && leave.y + leave.height <= viewport.height);
    }
    await mobile.setViewportSize({ width: 390, height: 844 });
    await capture(mobile, 'mobil-mac-ve-cikis');
    await mobile.locator('#sessionLeave').tap();
    await mobile.locator('.cinematic-hero').waitFor();
    await mobile.locator('#bottomNav [data-goto=dailyCard]').tap();
    await mobile.locator('#dailyBtn').tap();
    await mobile.locator('#view-daily').waitFor();
    await mobile.locator('#sessionLeave').tap();
    await mobile.locator('.cinematic-hero').waitFor();

    await mobile.locator('#bottomNav [data-goto=seasonCard]').tap();
    await mobile.locator('#clanDates').filter({ hasText:'Türkiye saati' }).waitFor();
    await mobile.locator('#clanRanks li').first().waitFor();
    await mobile.locator('#seasonRewards [data-cosmetic=bronze]').waitFor();
    assert.equal(await mobile.locator('#seasonRewards [data-cosmetic=bronze]').getAttribute('aria-pressed'), 'true');
    assert.equal(await mobile.locator('#seasonRewards [data-cosmetic=apex]').isDisabled(), true);
    await mobile.locator('#cupForm input').fill('Mobil Arena Kupası');
    await mobile.locator('#cupForm select').selectOption('32');
    await mobile.locator('#cupForm button').tap();
    await mobile.locator('#cups .cup-item').getByText('1 / 32 oyuncu').waitFor();
    await assertFits(mobile);
    await capture(mobile, 'sezon-envanteri-mobil', '#seasonRewards');

    await mobile.locator('#bottomNav [data-goto=heroTabs]').tap();
    await mobile.locator('[data-hero-tab=collection]').tap();
    const mobileTree = mobile.locator('#skillTree');
    const mobileGraph = mobileTree.locator('.mastery-svg');
    const beforeZoom = await mobileGraph.evaluate(element => element.clientWidth);
    await mobileTree.getByRole('button', { name: '+', exact: true }).tap();
    assert.ok(await mobileGraph.evaluate(element => element.clientWidth) > beforeZoom);
    await mobileTree.getByRole('button', { name: 'Sığdır', exact: true }).tap();
    assert.equal(await mobileGraph.evaluate(element => element.clientWidth <= element.parentElement.clientWidth), true);
    await mobile.locator('#bottomNav [data-goto=lobbyTop]').tap();
    await playMode(mobile, 'boss', true);
    const boss = mobile.locator('#bossWorld .boss-creature');
    await boss.waitFor();
    assert.equal(await mobile.locator('#chatPanel').evaluate(panel => getComputedStyle(panel).position), 'relative');
    await boss.evaluate(element => element.decode());
    assert.match(await boss.evaluate(element => element.currentSrc), /boss-small/);
    assert.match(await mobile.locator('.boss-hp').textContent(), /900/);
    assert.match(await mobile.locator('.boss-stage').evaluate(element => getComputedStyle(element, '::before').backgroundImage), /boss-cavern-small/);
    assert.equal(await mobile.locator('.boss-stage').evaluate(element => getComputedStyle(element, '::before').animationName), 'none');
    await capture(mobile, 'boss-mobil', '#bossWorld');
    const bossRoom = [...rooms.values()].find(room => room.config.variant === 'boss');
    await mobile.emulateMedia({ reducedMotion: 'no-preference' });
    await answerQuestion(mobile, bossRoom, false, 'tap');
    const counter = mobile.locator('#bossWorld[data-exchange=counter]');
    await counter.waitFor();
    assert.equal(await mobile.locator('.boss-actor').evaluate(element => getComputedStyle(element).animationName), 'guardian-lunge');
    assert.match(await counter.locator('.boss-damage').textContent(), /karşı saldırdı/);
    assert.match(await counter.locator('.boss-hp').textContent(), /^900/);
    await captureCombat(mobile, 'boss-karsi-saldiri');
    await mobile.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await mobile.locator('.boss-actor').evaluate(element => getComputedStyle(element).animationName), 'none');
    assert.equal(await counter.locator('.boss-comic-word').evaluate(element => getComputedStyle(element).animationName), 'none');
    await mobile.locator('#qProgress').filter({ hasText: 'Soru 2/2' }).waitFor();
    assert.equal(await mobile.locator('#bossWorld').getAttribute('data-exchange'), null);
    await mobile.emulateMedia({ reducedMotion: 'no-preference' });
    await answerQuestion(mobile, bossRoom, true, 'tap');
    const strike = mobile.locator('#bossWorld[data-exchange=strike]');
    await strike.waitFor();
    assert.equal(await mobile.locator('.boss-actor').evaluate(element => getComputedStyle(element).animationName), 'guardian-recoil');
    assert.match(await strike.locator('.boss-damage').textContent(), /hasar verdin/);
    assert.ok(bossRoom.bossHP < 900);
    await captureCombat(mobile, 'boss-oyuncu-saldirisi');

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
    await capture(desktop, 'fetih-haritasi', '#empireMap');

    for (const [variant, name] of [['classic', 'klasik'], ['sprint', 'sprint'], ['marathon', 'maraton'], ['media', 'multimedya']]) {
      await leaveMatch(desktop);
      await desktop.reload();
      await desktop.locator('.ux-hero-secondary[data-ux-go]').click();
      await desktop.locator('#modeCards [data-variant=' + variant + ']').click();
      await desktop.locator('.mode.solo').click();
      await desktop.locator('#view-game[data-variant=' + variant + '] #options button').first().waitFor();
      if (variant === 'classic') {
        assert.equal(await desktop.locator('#qTrack i').count(), gameConfig.questionsPerRound);
        assert.equal(await desktop.locator('#qTrack i.now').count(), 1);
      }
      const artPrefix = variant === 'marathon' ? 'mode-' : 'deck-';
      assert.match(await desktop.locator('#view-game .question-card').evaluate(element => getComputedStyle(element).backgroundImage),
        new RegExp(artPrefix + variant + '\\.webp'));
      assert.ok(await desktop.locator('#arenaStage').evaluate(el=>getComputedStyle(el).backgroundImage.includes('/arena-7/')));
      if (variant === 'classic') {
        await desktop.locator('#arenaStage .champion').evaluate(image=>image.decode());
        await desktop.locator('#arenaStage .guardian').evaluate(image=>image.decode());
        await capture(desktop, name, '#view-game .question-card');
      }
    }

    await leaveMatch(desktop);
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
    const royaleRoom = rooms.get(code);
    for (let number = 1; number <= 2; number++) {
      await desktop.locator('#qProgress').filter({ hasText: 'Soru ' + number + '/2' }).waitFor();
      await mobile.locator('#qProgress').filter({ hasText: 'Soru ' + number + '/2' }).waitFor();
      await answerQuestion(desktop, royaleRoom, true);
      await answerQuestion(mobile, royaleRoom, false, 'tap');
    }
    await desktop.locator('#view-result').waitFor();
    await mobile.locator('#view-result').waitFor();
    assert.equal(await desktop.locator('#winnerBanner').getAttribute('data-outcome'), 'win');
    assert.equal(await mobile.locator('#winnerBanner').getAttribute('data-outcome'), 'loss');
    for(const [page,scene] of [[desktop,'dawn'],[mobile,'ruins']]){
      await page.locator('#endingArt').evaluate(img=>img.decode());
      assert.ok(await page.locator('#winnerBanner').evaluate((el,key)=>getComputedStyle(el,'::before').backgroundImage.includes(key+'.webp'),scene));
    }
    assert.equal(await desktop.locator('#resultCorrect').textContent(), '2/2');
    assert.match(await desktop.locator('#resultInsight').textContent(),/100%/);
    assert.equal(await desktop.locator('#resultAccuracy').evaluate(el=>el.value), 100);
    assert.equal(await mobile.locator('#resultAccuracy').evaluate(el=>el.value), 0);
    assert.equal(await mobile.locator('#resultCorrect').textContent(), '0/2');
    assert.equal(await desktop.locator('#mvpCard b').textContent(), 'desktop');
    await assertFits(mobile);
    assert.match(await desktop.locator('#resultReward').textContent(), /^\+\d+ altın/);
    await capture(desktop, 'zafer-desktop', '#view-result');
    await capture(mobile, 'sonuc-mobil', '#view-result');

    await desktop.locator('#rematchBtn').click();
    await desktop.locator('#view-room').waitFor();
    assert.notEqual(await desktop.locator('#roomCode').textContent(), code);
    await desktop.locator('#leaveBtn').click();
    await desktop.locator('#sideNav [data-goto=modesSection]').click();
    await desktop.locator('#modeCards [data-variant=classic]').click();
    await desktop.locator('.mode[data-mode="2"]').click();
    await desktop.locator('#view-room').waitFor();
    const teamCode = await desktop.locator('#roomCode').textContent();
    await desktop.locator('#copyInvite').click();
    await desktop.locator('#roomCopyStatus').waitFor();
    assert.match(await desktop.locator('#roomCopyStatus').textContent(), /Davet (linki kopyalandı|bağlantısı seçildi)/);
    const switchTeam = desktop.locator('#teams button[data-team=B]');
    await switchTeam.focus();
    await desktop.keyboard.press('Enter');
    await desktop.locator('#teams [data-side=B] .match-player.is-local').waitFor();
    assert.equal(await desktop.evaluate(() => document.activeElement.textContent), 'Mavi Takım');
    await mobile.goto(origin + '/?oda=' + teamCode);
    await mobile.locator('#teams [data-side=A] .match-player.is-local').waitFor();
    assert.equal(await desktop.locator('#roomPopulation').textContent(), '2 / 4 oyuncu');
    await mobile.setViewportSize({ width: 320, height: 720 });
    await assertFits(mobile);
    const mobileRoom = mobile.locator('#view-room .room-head');
    assert.ok(await mobileRoom.evaluate(header => {
      const right = header.getBoundingClientRect().right;
      return [...header.querySelectorAll('button, code')].every(control => control.getBoundingClientRect().right <= right);
    }));
    await capture(desktop, 'bekleme-odasi-desktop', '#view-room');
    await capture(mobile, 'bekleme-odasi-mobil', '#view-room');
    await desktop.locator('#startBtn').click();
    await desktop.locator('#view-intro').waitFor();
    assert.deepEqual(await desktop.locator('.intro-players h3').allTextContents(), ['Kırmızı Takım', 'Mavi Takım']);
    await capture(desktop, 'karsilasma', '#view-intro', 'allow');
    await desktop.locator('#view-game').waitFor();
    // Düello sahnesi: iki takımın can barları, doğru cevapla saldırı ve hasar.
    const duelRoom = [...rooms.values()].find(active => active.code === teamCode);
    await desktop.locator('#duelWorld:not(.hidden) .duel-fill').first().waitFor();
    await mobile.locator('#duelWorld:not(.hidden)').waitFor();
    assert.match(await desktop.locator('#duelWorld .duel-left .duel-name').textContent(), /Mavi.*\(sen\)/);
    assert.match(await desktop.locator('#duelWorld .duel-left .duel-hp').textContent(), /^200 \/ 200 Can$/);
    await answerQuestion(desktop, duelRoom, true);
    await answerQuestion(mobile, duelRoom, false);
    const struck = desktop.locator('#duelWorld .duel-right.struck');
    await struck.waitFor();
    assert.equal(await desktop.locator('#duelWorld .duel-left').getAttribute('class'), 'duel-fighter duel-left attacking');
    assert.match(await struck.locator('.duel-hit').textContent(), /^−1[0-5]\d$/);
    await mobile.locator('#duelWorld .duel-left.struck').waitFor();
    await assertFits(mobile);
    for (const page of [desktop, mobile]) await page.locator('#duelWorld').evaluate(world => {
      for (const animation of world.getAnimations({ subtree: true })) { animation.pause(); animation.currentTime = 520; }
    });
    await capture(desktop, 'duello-desktop', '#duelWorld', 'allow');
    await capture(mobile, 'duello-mobil');
    await desktop.locator('#sessionLeave').click();
    await desktop.locator('#leaveMatchDialog').waitFor();
    await desktop.locator('#leaveMatchDialog [value=cancel]').click();
    await desktop.locator('#view-game').waitFor();
    await desktop.locator('#sessionLeave').click();
    await desktop.locator('#leaveMatchDialog [value=leave]').click();
    await desktop.locator('.cinematic-hero').waitFor();

    // Kahramanım: sınıf seçimi ve yetenek kuşanma. Test kullanıcısı 9. seviyeye çıkarılır.
    auth.getUser('desktop').platform.xp = require('../../src/hero').xpForLevel(9);
    await desktop.reload();
    await desktop.locator('.cinematic-hero').waitFor();
    await desktop.locator('#sideNav [data-goto=heroTabs]').click();
    await desktop.locator('[data-hero-tab=hero]').click();
    const heroHub = desktop.locator('#heroHub');
    await heroHub.locator('.hero-level-ring b').filter({ hasText: '9' }).waitFor();
    const panels = heroHub.locator('.hero-class .champion-art');
    assert.equal(await panels.count(), 5);
    assert.equal(await panels.evaluateAll(items => new Set(items.map(item => getComputedStyle(item).backgroundPositionX)).size), 5);
    await desktop.evaluate(async () => {
      const image = new Image();
      image.src = '/arena-7/champions.webp';
      await image.decode();
    });
    await heroHub.locator('[data-hero-class=nisanci]').click();
    await heroHub.locator('[data-hero-class=nisanci][aria-pressed=true]').waitFor();
    assert.equal(await desktop.locator('#launchArt').getAttribute('data-cast'),'nisanci');
    await heroHub.locator('[data-hero-skill=pierce]').click();
    await heroHub.locator('[data-hero-skill=pierce][aria-pressed=true]').waitFor();
    assert.deepEqual(await heroHub.locator('.hero-skill.equipped').evaluateAll(nodes => nodes.map(n => n.dataset.heroSkill)), ['crit', 'pierce']);
    assert.equal(await heroHub.locator('#heroStatus').textContent(), 'Kaydedildi.');
    await heroHub.evaluate(root => { for (const a of root.getAnimations({ subtree: true })) { a.pause(); a.currentTime = 700; } });
    await capture(desktop, 'kahramanim', '#heroHub');
    await desktop.reload();
    await desktop.locator('.cinematic-hero').waitFor();
    assert.equal(auth.getUser('desktop').hero.class, 'nisanci');

    // Hazine: satın alma, kuşanma ve sandık açma.
    Object.assign(auth.getUser('desktop').wallet, { gold: 700, chests: 1 });
    await desktop.locator('#sideNav [data-goto=heroTabs]').click();
    await desktop.locator('[data-hero-tab=treasure]').click();
    const shopHub = desktop.locator('#shopHub');
    await shopHub.locator('#shopGold').filter({ hasText: '700' }).waitFor();
    await shopHub.locator('[data-item=fx-storm] button').click();
    await shopHub.locator('[data-item=fx-storm].equipped').waitFor();
    assert.equal(await shopHub.locator('#shopGold').textContent(), '300');
    await shopHub.locator('[data-item=ring-jade] button').click();
    await shopHub.locator('[data-item=ring-jade].equipped').waitFor();
    await shopHub.locator('[data-item=cloak-amber] button').click();
    await desktop.locator('#launch[data-cloak=cloak-amber]').waitFor({state:'attached'});
    await shopHub.locator('#openChest').click();
    await shopHub.locator('.chest-reward').waitFor();
    await shopHub.evaluate(root => { for (const a of root.getAnimations({ subtree: true })) { a.pause(); a.currentTime = 600; } });
    await capture(desktop, 'sandik', '#shopHub', 'allow');
    await shopHub.locator('.chest-reward button').click();
    await shopHub.locator('#openChest[disabled]').waitFor();
    await capture(desktop, 'hazine', '#shopHub');
    assert.deepEqual(auth.getUser('desktop').wallet.equipped, { fx: 'fx-storm', ring: 'ring-jade', cloak: 'cloak-amber' });
    await desktop.locator('[data-hero-tab=hero]').click();
    await desktop.locator('#heroHub[data-ring=on]').waitFor();
    await desktop.locator('[data-hero-tab=hero]').press('ArrowRight');
    assert.equal(await desktop.locator('[data-hero-tab=stats]').getAttribute('aria-selected'), 'true');
    await desktop.locator('#statsHub:not(.tab-off) #pfBadges .badge-tile').first().waitFor();
    await capture(desktop, 'istatistikler', '#statsHub');
    await desktop.locator('#sideNav [data-goto=lobbyTop]').click();

    // Macera: harita, kilitler, ilk savaş ve sonraki bölümün açılması.
    await desktop.locator('#sideNav [data-goto=campaignHub]').click();
    const hub = desktop.locator('#campaignHub');
    await hub.locator('.realm-node[data-realm="0"].selected').waitFor();
    assert.equal(await hub.locator('.realm-node[data-realm="1"]').getAttribute('class'), 'realm-node locked');
    assert.equal(await hub.locator('[data-stage="1"]').isDisabled(), true);
    await capture(desktop, 'macera-haritasi', '#campaignHub');
    await hub.locator('#campaignStart').click();
    await desktop.locator('#enemyWorld:not(.hidden) .enemy-creature[data-art=svg] svg').waitFor();
    assert.equal(await desktop.locator('#enemyWorld').getAttribute('data-tier'), '0');
    assert.equal(await desktop.locator('#enemyWorld .enemy-creature .tier-3').first().isVisible(), false);
    const advRoom = [...rooms.values()].filter(active => active.config.variant === 'campaign' && active.players.has('desktop')).pop();
    assert.equal(advRoom.enemy.name, 'Kırağı Yavrusu');
    for (let i = 0; i < 5 && advRoom.status === 'playing'; i++) {
      const asked = advRoom.asked;
      await answerQuestion(desktop, advRoom, true);
      if (i === 0) {
        await desktop.locator('#enemyWorld[data-exchange]').waitFor();
        assert.equal(await desktop.locator('#enemyWorld').getAttribute('data-hero'), 'nisanci');
        assert.equal(await desktop.locator('#enemyWorld .enemy-hero').isVisible(), true);
        await desktop.locator('#enemyWorld').evaluate(world => { for (const a of world.getAnimations({ subtree: true })) { a.pause(); a.currentTime = 200; } });
        await capture(desktop, 'macera-savas', '#enemyWorld', 'allow');
      }
      const deadline = Date.now() + 10000;
      while (advRoom.status === 'playing' && advRoom.asked === asked && Date.now() < deadline) await new Promise(r => setTimeout(r, 50));
    }
    await desktop.locator('#view-result:not(.hidden)').waitFor();
    assert.match(await desktop.locator('#campaignVerdict').textContent(), /★/);
    assert.equal(await desktop.locator('#rematchBtn').textContent(), 'Macera haritasına dön');
    // Altı diyarın düşmanları, ilk ve son kademe süsleriyle aynı sahnede çizilir.
    await desktop.evaluate(async () => {
      const wall = document.createElement('div');
      wall.id = 'enemyGallery';
      wall.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:8px;width:1100px;background:#090b14;padding:8px';
      document.body.append(wall);
      const realms = [['buz', '#7fd3ff', 'arena-frost'], ['ejder', '#ff7a4d', 'boss-cavern'], ['golge', '#b48cff', 'arena-shadow'], ['ates', '#ff5d5d', 'boss-cavern'], ['altin', '#ffd166', 'expedition-road'], ['kristal', '#5ef2c4', 'arena-frost']];
      for (const [realm, color, backdrop] of realms) for (const stage of [0, 3]) {
        const box = document.createElement('section');
        box.className = 'enemy-world';
        wall.append(box);
        window.ArenaCampaign.enemy(box, { name: realm + ' ' + stage, realm, color, backdrop, art: 'flame', stage, hp: 100, maxHP: 100 });
      }
    });
    await desktop.locator('#enemyGallery .enemy-creature[data-art=svg] svg').nth(11).waitFor({state:'attached'});
    assert.equal(await desktop.locator('#enemyGallery .enemy-creature[data-art=svg] svg').count(), 12);
    assert.equal(await desktop.locator('#enemyGallery .enemy-world[data-tier="3"] .tier-3').first().isVisible(), true);
    await capture(desktop, 'macera-dusmanlar', '#enemyGallery', 'disabled');
    await desktop.evaluate(() => document.getElementById('enemyGallery').remove());
    // Beş sınıfın saldırısı: figür ve sınıfa özel mermi düşmana doğru gider.
    await desktop.evaluate(async () => {
      const wall = document.createElement('div');
      wall.id = 'heroAttackGallery';
      wall.style.cssText = 'display:grid;grid-template-columns:repeat(2,1fr);gap:8px;width:1100px;background:#090b14;padding:8px';
      document.body.append(wall);
      const fights = [['nisanci', 'ates', '#ff5d5d', 'boss-cavern'], ['buyucu', 'buz', '#7fd3ff', 'arena-frost'], ['stratejist', 'altin', '#ffd166', 'expedition-road'], ['pilot', 'kristal', '#5ef2c4', 'arena-frost'], ['avci', 'golge', '#b48cff', 'arena-shadow']];
      for (const [hero, realm, color, backdrop] of fights) {
        const box = document.createElement('section');
        box.className = 'enemy-world';
        wall.append(box);
        const e = { name: hero, realm, color, backdrop, art: 'flame', stage: 2, hp: 100, maxHP: 100, hero };
        window.ArenaCampaign.enemy(box, e, false);
        window.ArenaCampaign.enemy(box, { ...e, hp: 60, damage: 40, impact: hero === 'buyucu' ? 'empowered' : 'strike' }, true);
      }
      await Promise.all([...wall.querySelectorAll('img')].map(img => img.decode().catch(() => {})));
      await new Promise(r => setTimeout(r, 80));
      for (const a of wall.getAnimations({ subtree: true })) { a.pause(); a.currentTime = 180; }
    });
    assert.equal(await desktop.locator('#heroAttackGallery .enemy-hero:visible').count(), 5);
    await capture(desktop, 'macera-kahraman-saldirilari', '#heroAttackGallery', 'allow');
    await desktop.evaluate(() => document.getElementById('heroAttackGallery').remove());
    await desktop.locator('#rematchBtn').click();
    await hub.locator('[data-stage="1"]:not([disabled])').waitFor();
    assert.ok(auth.getUser('desktop').campaign.stars['0:0'] >= 1);
    await desktop.locator('#sideNav [data-goto=lobbyTop]').click();

    await desktop.locator('.arena-settings summary').click();
    await desktop.locator('#graphicsQuality').selectOption('high');
    await desktop.locator('.arena-settings summary').click();
    for (const [id, move] of [['frost', 'ice-surge'], ['shadow', 'shadow-dash']]) {
      await desktop.locator('[data-feature-mode=boss]').click();
      await desktop.locator('#bossChoice').selectOption(id);
      await desktop.locator('.mode.solo').click();
      const encounter = desktop.locator('#bossWorld[data-boss=' + id + ']');
      await encounter.waitFor();
      await encounter.locator('.boss-creature').evaluate(img => img.decode());
      assert.match(await encounter.locator('.boss-creature').evaluate(img => img.currentSrc), new RegExp('boss-' + id));
      assert.match(await encounter.locator('.boss-stage').evaluate(el => getComputedStyle(el, '::before').backgroundImage), new RegExp('arena-' + id));
      const room = [...rooms.values()].find(active => active.config.bossId === id);
      if (id === 'frost') {
        assert.equal(await encounter.getAttribute('data-shielded'), '');
        await answerQuestion(desktop, room, true);
        await desktop.locator('#bossWorld[data-exchange=block]').waitFor();
        assert.equal(room.bossHP, 900);
        assert.match(await encounter.locator('.boss-shield-meter').textContent(), /1\/2/);
        await desktop.locator('#qProgress').filter({ hasText: 'Soru 2/2' }).waitFor();
        await answerQuestion(desktop, room, true);
        await desktop.locator('#bossWorld[data-exchange=shatter]').waitFor();
        assert.ok(room.bossHP < 900);
        assert.equal(await encounter.getAttribute('data-shielded'), null);
        await encounter.locator('.boss-swipe-shatter').evaluate(img => img.decode());
        await captureCombat(desktop, 'boss-kalkan-kirildi');
      } else {
        await answerQuestion(desktop, room, false);
        const actor = desktop.locator('#bossWorld[data-exchange=counter] .boss-actor');
        await actor.waitFor();
        assert.equal(await actor.evaluate(el => getComputedStyle(el).animationName), move);
        assert.equal(await encounter.getAttribute('data-marked'), '');
        await captureCombat(desktop, 'boss-' + id);
        await desktop.locator('#qProgress').filter({ hasText: 'Soru 2/2' }).waitFor();
        await answerQuestion(desktop, room, true);
        await desktop.locator('#bossWorld[data-exchange=dispel]').waitFor();
        assert.equal(await encounter.getAttribute('data-marked'), null);
      }
      // İkinci cevap maçı bitirir. Görsel kaydı sırasında sonuç ekranına geçilebilir.
      await desktop.locator('#view-result:not(.hidden)').waitFor();
      await desktop.locator('#backBtn').click();
      await desktop.locator('.cinematic-hero').waitFor();
    }
    // Boss Rush'ta yetenek: Kritik Vuruş hazırlanır, doğru cevapla harcanır.
    await desktop.locator('[data-feature-mode=boss]').click();
    await desktop.locator('#bossChoice').selectOption('flame');
    await desktop.locator('.mode.solo').click();
    await desktop.locator('#bossWorld[data-boss=flame]').waitFor();
    const skillRoom = [...rooms.values()].filter(active => active.config.variant === 'boss' && active.status === 'playing' && active.players.get('desktop')?.skills?.crit !== undefined).pop();
    assert.deepEqual(await desktop.locator('#skillBar .skill-btn').evaluateAll(nodes => nodes.map(n => n.dataset.skill)), ['crit', 'pierce']);
    await desktop.locator('#skillBar [data-skill=crit]').click();
    await desktop.locator('#skillBar [data-skill=crit].armed').waitFor();
    assert.equal(skillRoom.players.get('desktop').armed.crit, true);
    await capture(desktop, 'boss-yetenek-hazir', '#view-game', 'allow');
    await answerQuestion(desktop, skillRoom, true);
    await desktop.locator('#bossWorld[data-exchange]').waitFor();
    assert.equal(skillRoom.players.get('desktop').armed.crit, undefined);
    await desktop.locator('#skillBar [data-skill=crit]:not(.armed)').waitFor();
    await desktop.locator('#sessionLeave').click();
    await desktop.locator('.cinematic-hero').waitFor();
    Object.assign(gameConfig, { rounds: 3, questionsPerRound: 3, revealMs: 500, roundBreakMs: 120 });
    const questPage = await browser.newPage({ viewport: { width: 1440, height: 960 }, colorScheme: 'dark' });
    watch(questPage);
    await questPage.goto(origin);
    await register(questPage, 'expedition');
    await questPage.locator('.cinematic-hero [data-expedition-open]').click();
    await questPage.locator('#expeditionQuests [data-state=active] button').click();
    assert.equal(await questPage.locator('#bossChoice').inputValue(), 'flame');
    assert.equal(await questPage.locator('body').getAttribute('data-view'), 'lobby');
    await questPage.locator('.mode.solo').click();
    await questPage.locator('#options .option').first().waitFor();
    const trial = [...rooms.values()].find(room => room.host === 'expedition' && room.config.bossId === 'flame');
    for (let i = 0; i < 9 && trial.bossHP > 0; i++) {
      const round = Math.floor(i / 3) + 1;
      const question = i % 3 + 1;
      await questPage.locator('#qProgress:visible').filter({ hasText: 'Tur ' + round + '/3 · Soru ' + question + '/3' }).waitFor();
      await answerQuestion(questPage, trial, true);
      await questPage.locator('#bossWorld[data-exchange]').waitFor();
    }
    assert.equal(trial.bossHP, 0);
    await questPage.locator('#resultTitle:visible').waitFor();
    assert.equal(await questPage.locator('#resultTitle').textContent(), 'Boss yenildi!');
    assert.equal(await questPage.locator('#expeditionResult').isVisible(), true);
    assert.match(await questPage.locator('#expeditionResultText').textContent(), /Kor Muhafızı/);
    await questPage.locator('#expeditionResult [data-expedition-open]').click();
    await questPage.locator('#expeditionBestiary details[data-victories="1"]').waitFor();
    assert.equal(await questPage.locator('#expeditionStatus').textContent(), '1/3 bölüm tamamlandı');
    const title = questPage.locator('#expeditionGear [data-expedition-equip=flame]');
    await title.click();
    await questPage.locator('#expeditionGear [data-expedition-equip=flame][aria-pressed=true]').waitFor();
    await capture(questPage, 'kesif-gunlugu-zafer', '#expeditionDialog');
    await questPage.reload();
    await questPage.locator('#openProfile').click();
    await questPage.locator('#statsHub:not(.tab-off) #pfHero .expedition-banner').getByText('Kor Muhafızı').waitFor();
    assert.equal(await questPage.locator('[data-hero-tab=stats]').getAttribute('aria-selected'), 'true');
    await questPage.locator('#sideNav [data-goto=lobbyTop]').click();
    await questPage.locator('.cinematic-hero [data-expedition-open]').click();
    await questPage.locator('#expeditionQuests [data-state=active] button').click();
    assert.equal(await questPage.locator('#bossChoice').inputValue(), 'frost');
    await questPage.locator('.mode.solo').click();
    await questPage.locator('#bossWorld .boss-player-marker .expedition-banner').getByText('Kor Muhafızı').waitFor();
    await capture(questPage, 'kesif-sancagi-karsilasma', '#bossWorld');
    assert.deepEqual(errors, []);
    console.log('Chromium: seven game modes, adventure map and battle, duel health and attacks, hero class and skills, treasure shop and chests, hero tabs, avatar persistence, touch, keyboard, map panning, mastery state, reduced motion, Battle Royale reconnect, lobby team switching, match intro, results, Boss Rush attacks and opponents, mobile match exit, season inventory, practice, expedition unlocks and profile persistence, and keyboard and touch mode selection passed.');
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
