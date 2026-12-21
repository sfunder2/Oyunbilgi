'use strict';
// Gölge Avcısı kalıcı envanter, ekipman ve ganimet: katalog tutarlılığı, şema onarımı,
// sunucu zarlı ganimet sınırları ve HTTP uçları.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const items = require('../src/items');
const inv = require('../src/avci-inventory');

const T0 = Date.UTC(2026, 11, 21, 10);
const store = { saves: 0, save() { this.saves++; } };
function seeded(seed = 1) { let x = seed >>> 0; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

test('katalog: her temel eşyanın yuvası, soketi ve statları geçerli; Unity kimlikleri korunur', () => {
  for (const b of Object.values(items.BASES)) {
    assert.ok(items.SLOTS.includes(b.slot), b.id);
    assert.match(b.id, /^[a-z]+$/, 'forge-ui id kuralı');
    assert.ok(b.visual.startsWith(b.slot + '_'), b.id + ' soket adı ' + b.visual);
    assert.ok(Object.keys(b.stats).every((s) => items.STATS.includes(s)));
  }
  for (const id of ['iron', 'scout', 'ember', 'ward', 'soul', 'void', 'guard', 'night']) assert.ok(items.BASES[id], id);
  for (const slot of items.SLOTS) assert.ok(Object.values(items.BASES).some((b) => b.slot === slot && b.minLevel === 1), slot);
});

test('roll: nadirliğe göre ek özellik, seviyeyle büyüyen statlar ve geçerli kayıt', () => {
  const rand = seeded(7);
  for (let i = 0; i < 500; i++) {
    const it = items.roll({ ilvl: 1 + (i % 20), quality: (i % 10) / 10, success: i % 2 === 0 }, rand);
    assert.ok(items.validItem(it), JSON.stringify(it));
    assert.equal(it.affixes.length, items.RARITIES[it.rarity].affixes);
    assert.equal(new Set(it.affixes.map((a) => a.id)).size, it.affixes.length, 'aynı ek iki kez gelmez');
    assert.ok(items.BASES[it.base].minLevel <= it.ilvl);
    if (i % 2 === 1) assert.notEqual(it.rarity, 'legendary', 'başarısız koşuda efsanevi düşmez');
  }
  const lo = items.statsOf({ uid: 'a'.repeat(16), base: 'void', rarity: 'epic', ilvl: 6, affixes: [] });
  const hi = items.statsOf({ uid: 'b'.repeat(16), base: 'void', rarity: 'epic', ilvl: 16, affixes: [] });
  assert.ok(hi.damage > lo.damage);
  const v = items.view({ uid: 'c'.repeat(16), base: 'ember', rarity: 'rare', ilvl: 1, affixes: [{ id: 'keskin', value: 2 }] });
  assert.equal(v.title, 'Keskin Kor Dişleri');
  assert.match(v.detail, /bıçak hasarı/);
  assert.equal(items.unityItem(null, 'charm').id, 'empty');
  assert.equal(items.unityItem(null, 'weapon').slot, 'Weapon');
});

test('toplam statlar üst sınırı aşmaz', () => {
  const big = Array.from({ length: 3 }, (_, i) => ({ uid: String(i).repeat(16), base: 'guard', rarity: 'legendary', ilvl: 20, affixes: [{ id: 'tasli', value: 0.5 }] }));
  assert.equal(items.totals(big).defense, items.CAPS.defense);
});

test('şema: bozuk kayıtlar atılır, kopyalar tekleşir, yanlış yuvadaki kuşanım boşalır, diğer alanlar korunur', () => {
  const good = { uid: '0123456789abcdef', base: 'ember', rarity: 'rare', ilvl: 3, affixes: [{ id: 'keskin', value: 2 }] };
  const u = { avci: { gold: '12', talents: { x: 1 }, inventory: [good, good, { uid: 'x', base: 'ember' }, { ...good, uid: 'fedcba9876543210', base: '__proto__' }, { ...good, uid: '1111111111111111', affixes: [{ id: 'tasli', value: 0.1 }] }], equipped: { armor: good.uid, weapon: good.uid } } };
  const s = inv.state(u);
  assert.equal(s.v, 1);
  assert.equal(s.inventory.length, 1);
  assert.equal(s.gold, 12);
  assert.deepEqual(s.equipped, { weapon: good.uid, armor: null, charm: null });
  assert.deepEqual(s.talents, { x: 1 }, 'yetenek ağacı gibi başka sistemlerin alanı silinmez');
  assert.equal(inv.state({}).inventory.length, 0);
  assert.equal(inv.state({ avci: [] }).gold, 0);
});

test('lootPlan: kısa koşu ganimetsiz, öldürme sayısı süreyle sınırlı, başarı ganimeti artırır', () => {
  assert.equal(inv.lootPlan({ seconds: 10, kills: 50, success: true, maxSeconds: 420 }).drops, 0);
  const capped = inv.lootPlan({ seconds: 30, kills: 99999, success: false, maxSeconds: 420 });
  assert.equal(capped.kills, 30 * inv.MAX_KILL_RATE);
  const claimTooLong = inv.lootPlan({ seconds: 400, kills: 10, success: true, maxSeconds: 62 });
  assert.equal(claimTooLong.seconds, 62);
  const lose = inv.lootPlan({ seconds: 180, kills: 60, success: false, maxSeconds: 420 });
  const win = inv.lootPlan({ seconds: 180, kills: 60, success: true, maxSeconds: 420 });
  assert.ok(win.drops > lose.drops && win.ilvl > lose.ilvl && win.quality > lose.quality);
  assert.ok(inv.lootPlan({ seconds: 420, kills: 1e6, success: true, maxSeconds: 420 }).drops <= 4);
});

test('koşu: sunucu açar, bir kez kapanır, süreyi sunucu ölçer, envanter dolunca fazlası satılır', () => {
  const u = { username: 'a' };
  const r = inv.startRun(store, u, 'forge', T0);
  assert.equal(r.loadout.weapon.id, 'iron');
  assert.throws(() => inv.finishRun(store, u, { runId: 'yanlis' }, T0 + 1000), /Koşu bulunamadı/);
  const r2 = inv.startRun(store, u, 'forge', T0);
  // İstemci 180 sn dedi ama sunucuda yalnızca 15 sn geçti: ganimet yok.
  const early = inv.finishRun(store, u, { runId: r2.runId, seconds: 180, kills: 120, success: true }, T0 + 15000, seeded(2));
  assert.equal(early.drops.length, 0);
  assert.equal(early.counted.seconds, 17);
  assert.throws(() => inv.finishRun(store, u, { runId: r2.runId, seconds: 180 }, T0 + 16000), /Koşu bulunamadı/, 'aynı koşu iki kez bitmez');
  const r3 = inv.startRun(store, u, 'forge', T0);
  const out = inv.finishRun(store, u, { runId: r3.runId, seconds: 185, kills: 90, success: true }, T0 + 190000, seeded(3));
  assert.equal(out.drops.length, 4, '1 + 90/30 + başarı = 5, üst sınır 4');
  assert.ok(['rare', 'epic'].includes(out.drops[0].rarity), 'başarılı koşunun ilk ganimeti en az nadir');
  assert.equal(out.inventory.length, 4);
  assert.equal(out.runs.wins, 1);
  // Envanteri doldur
  u.avci.inventory = Array.from({ length: inv.CAPACITY }, (_, i) => ({ uid: i.toString(16).padStart(16, '0'), base: 'iron', rarity: 'normal', ilvl: 1, affixes: [] }));
  const r4 = inv.startRun(store, u, 'forge', T0);
  const full = inv.finishRun(store, u, { runId: r4.runId, seconds: 100, kills: 40 }, T0 + 100000, seeded(4));
  assert.equal(full.drops.length, 0);
  assert.equal(full.autoSold.length, 2);
  assert.ok(full.gold > 0);
  const r5 = inv.startRun(store, u, 'forge', T0);
  assert.throws(() => inv.finishRun(store, u, { runId: r5.runId }, T0 + inv.RUN_TTL_MS + 5000), /süresi doldu/);
  assert.throws(() => inv.startRun(store, u, '__proto__', T0), /Geçersiz mod/);
});

test('günlük ganimet sınırı', () => {
  const u = { username: 'b' };
  for (let i = 0; i < inv.DAILY_LOOT_RUNS; i++) {
    const r = inv.startRun(store, u, 'forge', T0);
    inv.finishRun(store, u, { runId: r.runId, seconds: 30, kills: 1 }, T0 + 31000, seeded(i + 1));
    u.avci.inventory = [];
  }
  const r = inv.startRun(store, u, 'forge', T0);
  const out = inv.finishRun(store, u, { runId: r.runId, seconds: 30, kills: 1 }, T0 + 31000);
  assert.equal(out.dailyCap, true);
  assert.equal(out.drops.length, 0);
  const next = inv.startRun(store, u, 'forge', T0 + 86400000);
  assert.equal(inv.finishRun(store, u, { runId: next.runId, seconds: 30, kills: 1 }, T0 + 86400000 + 31000).drops.length, 1, 'ertesi gün sınır sıfırlanır');
});

test('kuşan ve sat: yuva eşyanın kendi yuvasıdır, kuşanılmış eşya satılmaz', () => {
  const u = { avci: { inventory: [
    { uid: 'aaaaaaaaaaaaaaaa', base: 'void', rarity: 'epic', ilvl: 8, affixes: [{ id: 'keskin', value: 3 }, { id: 'uzun', value: 0.1 }] },
    { uid: 'bbbbbbbbbbbbbbbb', base: 'ward', rarity: 'normal', ilvl: 2, affixes: [] },
  ] } };
  let s = inv.equip(store, u, { uid: 'aaaaaaaaaaaaaaaa' });
  assert.equal(s.equipped.weapon.uid, 'aaaaaaaaaaaaaaaa');
  assert.ok(s.totals.damage > 0);
  assert.equal(inv.loadout(u).weapon.id, 'void');
  assert.equal(inv.loadout(u).weapon.rarity, 'epic');
  assert.throws(() => inv.sell(store, u, 'aaaaaaaaaaaaaaaa'), /Kuşanılmış/);
  s = inv.sell(store, u, 'bbbbbbbbbbbbbbbb');
  assert.ok(s.gold > 0 && s.inventory.length === 1);
  assert.throws(() => inv.sell(store, u, 'bbbbbbbbbbbbbbbb'), /bulunamadı/);
  s = inv.equip(store, u, { uid: null, slot: 'weapon' });
  assert.equal(s.equipped.weapon, null);
  assert.throws(() => inv.equip(store, u, { uid: null, slot: 'kafa' }), /Geçersiz yuva/);
});

test('HTTP: envanter uçları giriş ister, koşu sonunda ganimet kalıcıdır', async () => {
  const clock = { t: T0 };
  const srv = createApp({ now: () => clock.t });
  await new Promise((r) => srv.server.listen(0, r));
  const url = `http://localhost:${srv.server.address().port}`;
  const call = async (token, method, p, body) => {
    const res = await fetch(url + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json() };
  };
  try {
    assert.equal((await call(null, 'GET', '/api/avci/envanter')).status, 401);
    assert.equal((await call(null, 'POST', '/api/avci/kosu/basla', {})).status, 401);
    const reg = await call(null, 'POST', '/api/register', { username: 'avcienv', password: 'sifre1234' });
    const token = reg.body.token;
    assert.ok(token, JSON.stringify(reg.body));
    const empty = await call(token, 'GET', '/api/avci/envanter');
    assert.equal(empty.status, 200);
    assert.deepEqual(empty.body.inventory, []);
    const start = await call(token, 'POST', '/api/avci/kosu/basla', { mode: 'forge' });
    assert.equal(start.status, 200);
    clock.t += 200000;
    const end = await call(token, 'POST', '/api/avci/kosu/bitir', { runId: start.body.runId, seconds: 190, kills: 75, success: true });
    assert.equal(end.status, 200);
    assert.ok(end.body.drops.length >= 3);
    const again = await call(token, 'POST', '/api/avci/kosu/bitir', { runId: start.body.runId, seconds: 190, kills: 75, success: true });
    assert.equal(again.status, 400);
    const first = end.body.drops[0];
    const eq = await call(token, 'POST', '/api/avci/kusan', { uid: first.uid });
    assert.equal(eq.body.equipped[first.slot].uid, first.uid);
    const bag = await call(token, 'GET', '/api/avci/envanter');
    assert.equal(bag.body.inventory.length, end.body.drops.length, 'ganimet kalıcıdır');
    const other = end.body.drops.find((d) => d.uid !== first.uid);
    const sold = await call(token, 'POST', '/api/avci/sat', { uid: other.uid });
    assert.equal(sold.status, 200);
    assert.equal(sold.body.gold, other.price);
    assert.equal((await call(token, 'POST', '/api/avci/sat', { uid: first.uid })).status, 400);
  } finally {
    srv.server.close();
  }
});
