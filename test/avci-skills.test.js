'use strict';
// Gölge Avcısı yetenek ağacı: veri tutarlılığı, puan doğrulaması, uzmanlık, sıfırlama ve HTTP uçları.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const skills = require('../src/avci-skills');
const hero = require('../src/hero');
const { createApp } = require('../src/app');

const userAt = (level, extra = {}) => ({ username: 'u', platform: { xp: hero.xpForLevel(level) }, ...extra });
const learn = (u, sinif, dugum) => skills.learn(null, u, { sinif, dugum });

test('ağaç verisi: her sınıfta 3 dal × 6–8 düğüm, ön koşullar ve etkiler geçerli', () => {
  assert.deepStrictEqual(skills.validateTrees(), []);
  for (const [cid, tree] of Object.entries(skills.TREES)) {
    for (const b of tree.branches) {
      // Uzmanlık kademesine (5) ulaşmak için yeterli alt kademe puanı olmalı
      const below5 = b.nodes.filter((x) => x.tier < 5).reduce((s, x) => s + x.max, 0);
      assert.ok(below5 >= skills.TIER_POINTS[5], `${cid}.${b.id} son kademeye ulaşılabilmeli`);
      assert.ok(b.spec?.effects?.length, `${cid}.${b.id} uzmanlık etkisi`);
    }
  }
  // Sınıftan bağımsız: geçersiz veri doğrulayıcıda yakalanır
  const broken = { x: { branches: [{ id: 'a', nodes: [{ id: 'n', tier: 1, max: 1, effect: { stat: 'yok' }, req: ['z'] }] }] } };
  assert.ok(skills.validateTrees(broken).length >= 3);
});

test('puanlar hesap seviyesinden gelir ve üst sınırı vardır', () => {
  assert.strictEqual(skills.pointsFor(1), 0);
  assert.strictEqual(skills.pointsFor(5), 4);
  assert.strictEqual(skills.pointsFor(100), skills.MAX_POINTS);
  const s = skills.snapshot(userAt(6), 'savasci');
  assert.strictEqual(s.points, 5);
  assert.strictEqual(s.available, 5);
  assert.strictEqual(s.branches.length, 3);
});

test('harcama: puan, en üst kademe, ön koşul ve dal eşiği sunucuda doğrulanır', () => {
  const u = userAt(1);
  assert.throws(() => learn(u, 'savasci', 'demir-deri'), /puanın kalmadı/);
  u.platform.xp = hero.xpForLevel(5); // 4 puan
  learn(u, 'savasci', 'demir-deri');
  assert.throws(() => learn(u, 'savasci', 'dayaniklilik'), /dalında 2 puan/);
  learn(u, 'savasci', 'demir-deri');
  learn(u, 'savasci', 'dayaniklilik');
  learn(u, 'savasci', 'demir-deri');
  assert.strictEqual(u.avci.talents.ranks['savasci.demir-deri'], 3);
  assert.strictEqual(skills.snapshot(u, 'savasci').available, 0);
  u.platform.xp = hero.xpForLevel(8);
  assert.throws(() => learn(u, 'savasci', 'demir-deri'), /en üst kademe/);
  assert.throws(() => learn(u, 'savasci', 'kalkan-darbesi'), /dalında 5 puan/);
  learn(u, 'savasci', 'dayaniklilik');
  assert.throws(() => learn(u, 'savasci', 'kalkan-darbesi'), /Önce Kalkan Ustası/);
  assert.throws(() => learn(u, 'savasci', 'yok'), /Böyle bir yetenek yok/);
  assert.throws(() => learn(u, 'okcu', 'demir-deri'), /Geçersiz sınıf/);
  assert.throws(() => skills.learn(null, u, { sinif: 'savasci', dugum: 'kalkan-ustasi', rank: 2 }), /Ağaç değişti/);
});

test('sınıflar ayrı harcanır: diğer sınıfın puanı ve düğümü karışmaz', () => {
  const u = userAt(3, { avci: { version: 1, class: 'buyucu', inventory: [{ uid: 'x' }], gold: 5 } });
  learn(u, 'buyucu', 'kivilcim');
  learn(u, 'buyucu', 'kivilcim');
  assert.throws(() => learn(u, 'buyucu', 'kivilcim'), /puanın kalmadı/);
  learn(u, 'suikastci', 'zehirli-uc');
  assert.strictEqual(skills.snapshot(u).class, 'buyucu', 'varsayılan görünüm etkin sınıf');
  assert.deepStrictEqual(u.avci.inventory, [{ uid: 'x' }], 'envanter alanlarına dokunulmaz');
  assert.strictEqual(u.avci.gold, 5);
});

test('uzmanlık: 10. seviyede seçilir, 4–5. kademeyi yalnızca o dalda açar ve etkiye eklenir', () => {
  const u = userAt(9);
  assert.throws(() => skills.specialize(null, u, { sinif: 'buyucu', dal: 'ates' }), /10\. seviyede/);
  u.platform.xp = hero.xpForLevel(31); // 30 puan
  for (const id of ['kivilcim', 'kivilcim', 'kivilcim', 'ates-topu', 'yanik', 'yanik', 'genis-patlama', 'genis-patlama']) learn(u, 'buyucu', id);
  assert.throws(() => learn(u, 'buyucu', 'cehennem'), /Yalnızca Ateş uzmanlığında/);
  assert.throws(() => skills.specialize(null, u, { sinif: 'buyucu', dal: 'yildiz' }), /Geçersiz dal/);
  let s = skills.specialize(null, u, { sinif: 'buyucu', dal: 'ates' });
  assert.strictEqual(s.specialization, 'ates');
  assert.throws(() => skills.specialize(null, u, { sinif: 'buyucu', dal: 'buz' }), /zaten seçildi/);
  learn(u, 'buyucu', 'cehennem');
  // Buz dalında 4. kademe kapalı kalır
  for (const id of ['ayaz', 'ayaz', 'buz-oku', 'donma', 'donma', 'donma', 'sogukluk', 'sogukluk']) learn(u, 'buyucu', id);
  assert.throws(() => learn(u, 'buyucu', 'kar-firtinasi'), /Yalnızca Buz uzmanlığında/);
  const e = skills.effects(u, 'buyucu');
  assert.strictEqual(e.stats.damage, 0.24, '3×%4 kıvılcım + %12 uzmanlık');
  assert.strictEqual(e.stats.critDamage, 0.12);
  assert.deepStrictEqual(e.actives.sort(), ['ates-topu', 'buz-oku']);
  s = skills.snapshot(u, 'buyucu');
  assert.strictEqual(s.branches[0].nodes.find((x) => x.id === 'meteor').open, false, 'meteor kor ister');
});

test('sıfırlama: ilki ücretsiz, sonrakiler user.avci.gold harcar ve uzmanlığı kaldırır', () => {
  const u = userAt(12);
  assert.throws(() => skills.reset(null, u, { sinif: 'savasci' }), /Sıfırlanacak/);
  learn(u, 'savasci', 'keskin-kilic');
  skills.specialize(null, u, { sinif: 'savasci', dal: 'kasap' });
  learn(u, 'buyucu', 'kivilcim');
  let s = skills.reset(null, u, { sinif: 'savasci' });
  assert.strictEqual(s.spent, 0);
  assert.strictEqual(s.specialization, null);
  assert.strictEqual(s.reset.cost, skills.RESET_STEP);
  assert.strictEqual(u.avci.talents.ranks['buyucu.kivilcim'], 1, 'diğer sınıf korunur');
  learn(u, 'savasci', 'keskin-kilic');
  assert.throws(() => skills.reset(null, u, { sinif: 'savasci' }), /150 altın/);
  u.avci.gold = 200;
  s = skills.reset(null, u, { sinif: 'savasci' });
  assert.strictEqual(u.avci.gold, 50);
  assert.strictEqual(s.reset.cost, 300);
  assert.strictEqual(skills.resetCost(1000), skills.RESET_MAX);
});

test('bozuk kayıt güvenle okunur', () => {
  const u = userAt(4, { avci: { talents: { ranks: [1, 2], spec: 'x' } } });
  const s = skills.snapshot(u, 'suikastci');
  assert.strictEqual(s.spent, 0);
  assert.deepStrictEqual(u.avci.talents.ranks, {});
  u.avci.talents.ranks['suikastci.zehirli-uc'] = 99; // elle bozulmuş kademe en çok kademede kesilir
  assert.strictEqual(skills.snapshot(u, 'suikastci').spent, 3);
});

test('HTTP: GET/POST /api/avci/yetenek, oturum ve kalıcılık', async () => {
  const file = path.join(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'yetenek-')), 'db.json');
  const srv = createApp({ dataFile: file });
  await new Promise((r) => srv.server.listen(0, r));
  const url = `http://localhost:${srv.server.address().port}`;
  const call = async (token, method, p, body) => {
    const res = await fetch(url + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json() };
  };
  try {
    const guest = await call(null, 'GET', '/api/avci/yetenek');
    assert.strictEqual(guest.status, 200);
    assert.strictEqual(guest.body.guest, true);
    assert.strictEqual(guest.body.points, 0);
    assert.strictEqual((await call(null, 'POST', '/api/avci/yetenek', { sinif: 'savasci', dugum: 'demir-deri' })).status, 401);
    const token = (await call(null, 'POST', '/api/register', { username: 'agac1', password: 'gizli123' })).body.token;
    let r = await call(token, 'GET', '/api/avci/yetenek?sinif=suikastci');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.class, 'suikastci');
    assert.strictEqual(r.body.points, 0);
    r = await call(token, 'POST', '/api/avci/yetenek', { sinif: 'suikastci', dugum: 'ceviklik' });
    assert.strictEqual(r.status, 400);
    assert.match(r.body.error, /puan/);
    srv.auth.getUser('agac1').platform = { ...(srv.auth.getUser('agac1').platform || {}), xp: hero.xpForLevel(11) };
    r = await call(token, 'POST', '/api/avci/yetenek', { islem: 'ac', sinif: 'suikastci', dugum: 'ceviklik' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.spent, 1);
    r = await call(token, 'POST', '/api/avci/yetenek', { islem: 'uzman', sinif: 'suikastci', dal: 'golge' });
    assert.strictEqual(r.body.specialization, 'golge');
    assert.strictEqual(r.body.effects.stats.dodge, 0.13);
    assert.strictEqual((await call(token, 'GET', '/api/avci/yetenek?sinif=okcu')).status, 400);
    assert.strictEqual((await call(token, 'POST', '/api/avci/yetenek', { islem: 'sil', sinif: 'suikastci' })).status, 400);
    srv.store.save();
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    const rec = Object.values(saved.users).find((x) => x.username === 'agac1');
    assert.strictEqual(rec.avci.talents.ranks['suikastci.ceviklik'], 1);
    assert.strictEqual(rec.avci.talents.spec.suikastci, 'golge');
    const page = await fetch(url + '/avci-yetenek.html');
    assert.strictEqual(page.status, 200);
    assert.match(await page.text(), /Yetenek ağacı/);
    assert.match(await (await fetch(url + '/avci-forge.html')).text(), /href="\/avci-yetenek\.html"/, 'oyundan ağaca bağlantı');
  } finally {
    srv.server.closeAllConnections?.();
    await new Promise((r) => srv.server.close(r));
    srv.io?.close?.();
  }
});
