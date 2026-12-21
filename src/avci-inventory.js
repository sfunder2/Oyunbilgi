'use strict';
// Gölge Avcısı kalıcı ilerleme: envanter, kuşanılan set, altın ve koşu kayıtları.
// Şema (user.avci, v1):
//   {
//     v: 1,
//     gold: number,                          // satıştan gelen altın
//     inventory: Item[],                     // en fazla CAPACITY eşya (src/items.js validItem)
//     equipped: { weapon, armor, charm },    // envanterdeki eşyaların uid'leri ya da null
//     runs: { started, finished, wins, bestSeconds, bestKills, day, lootRuns },
//     run: { id, mode, startedAt } | null,   // sunucuda açık koşu (tek)
//     ...                                    // diğer sistemlerin alanları (ör. class, talents) aynen korunur
//   }
// Ganimet yalnızca /api/avci/kosu/bitir içinde, sunucunun açtığı bir koşu için ve süreye göre sınırlanmış
// sonuçlarla atılır. Unity veya sayfa eşya üretemez.
const crypto = require('node:crypto');
const items = require('./items');

const VERSION = 1;
const CAPACITY = 30;
const RUN_TTL_MS = 30 * 60 * 1000;
const MODES = Object.freeze({
  forge: { id: 'forge', maxSeconds: 420 },  // Gece Hücumu: 3 dk + muhafız
  horde: { id: 'horde', maxSeconds: 420 },
  arpg: { id: 'arpg', maxSeconds: 900 },    // Mühür görevi
});
const MIN_LOOT_SECONDS = 20;     // bundan kısa koşu ganimet vermez
const MAX_KILL_RATE = 3;         // saniyede en fazla 3 düşman sayılır
const MAX_DROPS = 4;
const DAILY_LOOT_RUNS = 25;      // günde en fazla 25 koşu ganimet verir

function dayOf(t) { return new Date(t).toISOString().slice(0, 10); }
const int = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));

/** user.avci'yi okur, bozuk ya da eski kayıtları onarır. Bilinmeyen alanlara dokunmaz. */
function state(user) {
  const raw = user.avci && typeof user.avci === 'object' && !Array.isArray(user.avci) ? user.avci : {};
  const seen = new Set();
  const inventory = (Array.isArray(raw.inventory) ? raw.inventory : [])
    .filter((it) => items.validItem(it) && !seen.has(it.uid) && seen.add(it.uid))
    .slice(0, CAPACITY);
  const eq = raw.equipped && typeof raw.equipped === 'object' ? raw.equipped : {};
  const equipped = {};
  for (const slot of items.SLOTS) {
    const it = inventory.find((x) => x.uid === eq[slot]);
    equipped[slot] = it && items.BASES[it.base].slot === slot ? it.uid : null;
  }
  const r = raw.runs && typeof raw.runs === 'object' ? raw.runs : {};
  const runs = {
    started: int(r.started, 1e9), finished: int(r.finished, 1e9), wins: int(r.wins, 1e9),
    bestSeconds: int(r.bestSeconds, 1e6), bestKills: int(r.bestKills, 1e6),
    day: typeof r.day === 'string' ? r.day : null, lootRuns: int(r.lootRuns, 1e6),
  };
  const run = raw.run && typeof raw.run.id === 'string' && Object.hasOwn(MODES, raw.run.mode) && Number.isFinite(raw.run.startedAt)
    ? { id: raw.run.id, mode: raw.run.mode, startedAt: raw.run.startedAt } : null;
  user.avci = { ...raw, v: VERSION, gold: int(raw.gold, 1e9), inventory, equipped, runs, run };
  return user.avci;
}

function equippedItems(s) {
  return Object.fromEntries(items.SLOTS.map((slot) => [slot, s.inventory.find((x) => x.uid === s.equipped[slot]) || null]));
}

/** Unity'ye verilecek set (ForgeGear biçimi) ve toplam statlar. */
function loadout(user) {
  const s = state(user);
  const eq = equippedItems(s);
  return {
    weapon: items.unityItem(eq.weapon, 'weapon'),
    armor: items.unityItem(eq.armor, 'armor'),
    charm: items.unityItem(eq.charm, 'charm'),
    totals: items.totals(Object.values(eq)),
  };
}

function snapshot(user) {
  const s = state(user);
  const eq = equippedItems(s);
  return {
    gold: s.gold,
    capacity: CAPACITY,
    inventory: s.inventory.map((it) => ({ ...items.view(it), equipped: s.equipped[items.BASES[it.base].slot] === it.uid })),
    equipped: Object.fromEntries(items.SLOTS.map((slot) => [slot, eq[slot] ? items.view(eq[slot]) : null])),
    totals: items.totals(Object.values(eq)),
    runs: { started: s.runs.started, finished: s.runs.finished, wins: s.runs.wins, bestSeconds: s.runs.bestSeconds, bestKills: s.runs.bestKills },
  };
}

function find(s, uid) {
  const it = s.inventory.find((x) => x.uid === String(uid || ''));
  if (!it) throw Error('Eşya bulunamadı.');
  return it;
}

/** Eşyayı kendi yuvasına kuşanır. uid null ise slot boşaltılır. */
function equip(store, user, { uid, slot } = {}) {
  const s = state(user);
  if (uid === null || uid === undefined) {
    if (!items.SLOTS.includes(slot)) throw Error('Geçersiz yuva.');
    s.equipped[slot] = null;
  } else {
    const it = find(s, uid);
    s.equipped[items.BASES[it.base].slot] = it.uid;
  }
  store.save();
  return snapshot(user);
}

/** Kuşanılmamış eşyayı altına çevirir. */
function sell(store, user, uid) {
  const s = state(user);
  const it = find(s, uid);
  if (Object.values(s.equipped).includes(it.uid)) throw Error('Kuşanılmış eşya satılamaz.');
  const gold = items.priceOf(it);
  s.inventory = s.inventory.filter((x) => x !== it);
  s.gold += gold;
  store.save();
  return { gold, ...snapshot(user) };
}

/** Sunucuda yeni bir koşu açar. Açık eski koşu terk edilmiş sayılır. */
function startRun(store, user, mode = 'forge', now = Date.now()) {
  if (!Object.hasOwn(MODES, mode)) throw Error('Geçersiz mod.');
  const s = state(user);
  s.run = { id: crypto.randomBytes(12).toString('hex'), mode, startedAt: now };
  s.runs.started++;
  store.save();
  return { runId: s.run.id, mode, loadout: loadout(user) };
}

/** Koşu sonucundan ganimet sayısı ve kalitesi. Tüm girdiler sunucunun gördüğü süreye göre kırpılır. */
function lootPlan({ seconds, kills, success, maxSeconds }) {
  const sec = int(seconds, maxSeconds);
  const k = int(kills, Math.floor(sec * MAX_KILL_RATE));
  if (sec < MIN_LOOT_SECONDS) return { seconds: sec, kills: k, drops: 0, ilvl: 1, quality: 0, success: false };
  const ok = success === true && sec >= 60;
  const drops = Math.min(MAX_DROPS, 1 + Math.floor(k / 30) + (ok ? 1 : 0));
  const quality = Math.min(1, k / 150 + (ok ? 0.35 : 0));
  const ilvl = Math.min(items.MAX_ITEM_LEVEL, 1 + Math.floor(k / 12) + (ok ? 2 : 0));
  return { seconds: sec, kills: k, drops, ilvl, quality, success: ok };
}

/** Koşuyu kapatır, ganimeti atar ve envantere ekler. Envanter doluysa fazlası otomatik satılır. */
function finishRun(store, user, input = {}, now = Date.now(), rand = Math.random) {
  const s = state(user);
  const run = s.run;
  if (!run || run.id !== String(input.runId || '')) throw Error('Koşu bulunamadı.');
  s.run = null;
  const elapsed = (now - run.startedAt) / 1000;
  if (elapsed > RUN_TTL_MS / 1000) { store.save(); throw Error('Koşunun süresi doldu.'); }
  // İstemcinin bildirdiği süre, sunucunun ölçtüğünden uzun olamaz.
  const maxSeconds = Math.min(MODES[run.mode].maxSeconds, Math.floor(elapsed) + 2);
  const plan = lootPlan({ seconds: input.seconds, kills: input.kills, success: input.success, maxSeconds });
  const today = dayOf(now);
  if (s.runs.day !== today) { s.runs.day = today; s.runs.lootRuns = 0; }
  const capped = s.runs.lootRuns >= DAILY_LOOT_RUNS;
  if (plan.drops > 0 && !capped) s.runs.lootRuns++;
  const drops = [];
  const autoSold = [];
  if (!capped) {
    for (let i = 0; i < plan.drops; i++) {
      // Başarılı koşunun ilk ganimeti en az nadirdir.
      const rarity = i === 0 && plan.success ? (rand() < 0.5 ? 'epic' : 'rare') : null;
      const it = items.roll({ ilvl: plan.ilvl, quality: plan.quality, success: plan.success, rarity }, rand);
      if (s.inventory.length < CAPACITY) { s.inventory.push(it); drops.push(it); }
      else { s.gold += items.priceOf(it); autoSold.push(it); }
    }
  }
  s.runs.finished++;
  if (plan.success) s.runs.wins++;
  s.runs.bestSeconds = Math.max(s.runs.bestSeconds, plan.seconds);
  s.runs.bestKills = Math.max(s.runs.bestKills, plan.kills);
  store.save();
  return {
    drops: drops.map(items.view),
    autoSold: autoSold.map(items.view),
    dailyCap: capped,
    counted: { seconds: plan.seconds, kills: plan.kills, success: plan.success },
    ...snapshot(user),
  };
}

module.exports = { VERSION, CAPACITY, MODES, RUN_TTL_MS, MIN_LOOT_SECONDS, MAX_KILL_RATE, DAILY_LOOT_RUNS, state, loadout, snapshot, equip, sell, startRun, finishRun, lootPlan };
