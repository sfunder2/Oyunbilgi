'use strict';
// Gölge Avcısı eşya kataloğu ve ganimet zarı. Ganimet yalnızca sunucuda atılır; istemci sonucu görür.
// Statlar Unity'deki ForgeGear alanlarıyla aynıdır (damage, reach, health, defense, spirit, radius),
// böylece kuşanılan set ileride Unity'ye doğrudan verilebilir. `visual` alanı Blender kahramanındaki
// weapon_* / armor_* / charm_* soket adlarını taşır (docs/blender-hero.md).
const crypto = require('node:crypto');

const SLOTS = Object.freeze(['weapon', 'armor', 'charm']);
const UNITY_SLOT = Object.freeze({ weapon: 'Weapon', armor: 'Armor', charm: 'Charm' });
const STATS = Object.freeze(['damage', 'reach', 'health', 'defense', 'spirit', 'radius']);

// Nadirlik: çarpan, ek özellik sayısı ve satış değeri.
const RARITIES = Object.freeze({
  normal: { id: 'normal', name: 'Normal', mult: 1, affixes: 0, price: 6 },
  rare: { id: 'rare', name: 'Nadir', mult: 1.25, affixes: 1, price: 18 },
  epic: { id: 'epic', name: 'Destansı', mult: 1.55, affixes: 2, price: 45 },
  legendary: { id: 'legendary', name: 'Efsanevi', mult: 1.9, affixes: 3, price: 110 },
});
const RARITY_ORDER = Object.freeze(['normal', 'rare', 'epic', 'legendary']);

// Temel eşyalar. stats: eşya seviyesi 1, normal nadirlikteki değerler. minLevel: bu eşyanın düşebildiği en düşük eşya seviyesi.
// Unity'deki mevcut kimlikler (iron, scout, ember, ward, soul, void, guard, night) aynen korunur.
const BASES = Object.freeze({
  iron: { id: 'iron', slot: 'weapon', name: 'Gözcü Bıçakları', visual: 'weapon_iron', minLevel: 1, stats: { damage: 2 } },
  ember: { id: 'ember', slot: 'weapon', name: 'Kor Dişleri', visual: 'weapon_ember', minLevel: 1, stats: { damage: 5, reach: 0.25 } },
  bone: { id: 'bone', slot: 'weapon', name: 'Kemik Hançerler', visual: 'weapon_iron', minLevel: 3, stats: { damage: 7, reach: 0.1 } },
  void: { id: 'void', slot: 'weapon', name: 'Gece Yarıkları', visual: 'weapon_void', minLevel: 6, stats: { damage: 9, reach: 0.4 } },
  scout: { id: 'scout', slot: 'armor', name: 'Gözcü Zırhı', visual: 'armor_scout', minLevel: 1, stats: { health: 8 } },
  ward: { id: 'ward', slot: 'armor', name: 'Yemin Omuzluğu', visual: 'armor_ward', minLevel: 1, stats: { health: 20, defense: 0.08 } },
  hide: { id: 'hide', slot: 'armor', name: 'Kurt Postu', visual: 'armor_ward', minLevel: 3, stats: { health: 28, defense: 0.05 } },
  guard: { id: 'guard', slot: 'armor', name: 'Gece Muhafızı Zırhı', visual: 'armor_guard', minLevel: 6, stats: { health: 32, defense: 0.12 } },
  soul: { id: 'soul', slot: 'charm', name: 'Ruh Düğümü', visual: 'charm_soul', minLevel: 1, stats: { spirit: 5, radius: 0.3 } },
  ash: { id: 'ash', slot: 'charm', name: 'Kül Mührü', visual: 'charm_soul', minLevel: 3, stats: { spirit: 7, health: 6 } },
  night: { id: 'night', slot: 'charm', name: 'Gece Çekirdeği', visual: 'charm_night', minLevel: 6, stats: { spirit: 9, radius: 0.55 } },
});

// Ek özellikler: adın önüne gelir. Değer eşya seviyesiyle büyür.
const AFFIXES = Object.freeze({
  keskin: { id: 'keskin', name: 'Keskin', stat: 'damage', min: 1, max: 3, slots: ['weapon', 'charm'] },
  uzun: { id: 'uzun', name: 'Uzun', stat: 'reach', min: 0.05, max: 0.15, slots: ['weapon'] },
  saglam: { id: 'saglam', name: 'Sağlam', stat: 'health', min: 4, max: 10, slots: ['armor', 'charm'] },
  tasli: { id: 'tasli', name: 'Taşlı', stat: 'defense', min: 0.02, max: 0.04, slots: ['armor'] },
  ruhani: { id: 'ruhani', name: 'Ruhani', stat: 'spirit', min: 1, max: 3, slots: ['charm', 'weapon'] },
  dikenli: { id: 'dikenli', name: 'Dikenli', stat: 'damage', min: 1, max: 2, slots: ['armor'] },
  genis: { id: 'genis', name: 'Geniş', stat: 'radius', min: 0.05, max: 0.15, slots: ['charm'] },
});

// Toplam statlara üst sınır: Unity tarafındaki dengeyi korur.
const CAPS = Object.freeze({ damage: 60, reach: 1.5, health: 200, defense: 0.6, spirit: 60, radius: 2 });
const MAX_ITEM_LEVEL = 20;
const LEVEL_GROWTH = 0.08;

const round = (v, stat) => (stat === 'damage' || stat === 'health' || stat === 'spirit' ? Math.round(v) : Math.round(v * 100) / 100);
const clampLevel = (l) => Math.max(1, Math.min(MAX_ITEM_LEVEL, Math.floor(Number(l) || 1)));
const pick = (list, rand) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
const levelScale = (ilvl) => 1 + LEVEL_GROWTH * (clampLevel(ilvl) - 1);

/** Kayıtlı bir eşya örneğinin geçerli olup olmadığı. Bozuk kayıtlar envanterden atılır. */
function validItem(it) {
  if (!it || typeof it !== 'object' || typeof it.uid !== 'string' || !/^[a-f0-9]{16}$/.test(it.uid)) return false;
  if (!Object.hasOwn(BASES, it.base) || !Object.hasOwn(RARITIES, it.rarity)) return false;
  if (!Number.isInteger(it.ilvl) || it.ilvl < 1 || it.ilvl > MAX_ITEM_LEVEL) return false;
  if (!Array.isArray(it.affixes) || it.affixes.length > RARITIES[it.rarity].affixes) return false;
  return it.affixes.every((a) => a && Object.hasOwn(AFFIXES, a.id) && Number.isFinite(a.value) && a.value > 0 && AFFIXES[a.id].slots.includes(BASES[it.base].slot));
}

/** Eşyanın son statları: temel × nadirlik × seviye + ek özellikler. */
function statsOf(it) {
  const base = BASES[it.base];
  const out = Object.fromEntries(STATS.map((s) => [s, 0]));
  const k = RARITIES[it.rarity].mult * levelScale(it.ilvl);
  for (const [s, v] of Object.entries(base.stats)) out[s] += v * k;
  for (const a of it.affixes) out[AFFIXES[a.id].stat] += a.value;
  for (const s of STATS) out[s] = round(out[s], s);
  return out;
}

const STAT_TEXT = {
  damage: (v) => `+${v} bıçak hasarı`,
  reach: (v) => `+${String(v).replace('.', ',')} m menzil`,
  health: (v) => `+${v} azami can`,
  defense: (v) => `%${Math.round(v * 100)} hasar azaltma`,
  spirit: (v) => `+${v} ruh hasarı`,
  radius: (v) => `+${String(v).replace('.', ',')} m fırtına alanı`,
};
function detailOf(stats) {
  return STATS.filter((s) => stats[s] > 0).map((s) => STAT_TEXT[s](stats[s])).join(' · ') || 'Temel eşya';
}

function titleOf(it) {
  const prefix = it.affixes.length ? AFFIXES[it.affixes[0].id].name + ' ' : '';
  return prefix + BASES[it.base].name;
}

/** İstemciye giden görünüm. */
function view(it) {
  const base = BASES[it.base];
  const stats = statsOf(it);
  return {
    uid: it.uid, base: base.id, slot: base.slot, visual: base.visual,
    rarity: it.rarity, rarityName: RARITIES[it.rarity].name, ilvl: it.ilvl,
    title: titleOf(it), detail: detailOf(stats), stats,
    affixes: it.affixes.map((a) => ({ id: a.id, name: AFFIXES[a.id].name, stat: AFFIXES[a.id].stat, value: a.value })),
    price: priceOf(it),
  };
}

/** Unity ForgeGear biçimi (forge-ui.mjs readLoadout ile uyumlu). */
function unityItem(it, slot) {
  if (!it) {
    const empty = { weapon: ['iron', 'Gözcü Bıçakları'], armor: ['scout', 'Gözcü Zırhı'], charm: ['empty', 'Tılsım yok'] }[slot];
    return { id: empty[0], title: empty[1], detail: 'Temel eşya', slot: UNITY_SLOT[slot], rarity: 'normal', visual: '', ...Object.fromEntries(STATS.map((s) => [s, 0])) };
  }
  const v = view(it);
  return { id: v.base, title: v.title, detail: v.detail, slot: UNITY_SLOT[v.slot], rarity: v.rarity, visual: v.visual, ...v.stats };
}

function priceOf(it) {
  return Math.round(RARITIES[it.rarity].price * (1 + 0.1 * (it.ilvl - 1)));
}

/** Kuşanılan eşyaların toplam statları, üst sınırlarla. */
function totals(items) {
  const out = Object.fromEntries(STATS.map((s) => [s, 0]));
  for (const it of items) if (it) { const st = statsOf(it); for (const s of STATS) out[s] += st[s]; }
  for (const s of STATS) out[s] = round(Math.min(CAPS[s], out[s]), s);
  return out;
}

function newUid(rand) {
  if (rand === Math.random) return crypto.randomBytes(8).toString('hex');
  let s = '';
  for (let i = 0; i < 16; i++) s += Math.floor(rand() * 16).toString(16);
  return s;
}

/** Nadirlik ağırlıkları: daha iyi koşu daha iyi ganimet. Efsanevi yalnızca başarılı koşuda düşer. */
function rarityWeights({ quality = 0, success = false } = {}) {
  const q = Math.max(0, Math.min(1, Number(quality) || 0));
  return {
    normal: 60 - 35 * q,
    rare: 30 + 10 * q,
    epic: 9 + 17 * q,
    legendary: success ? 1 + 7 * q : 0,
  };
}

function rollRarity(weights, rand) {
  const total = RARITY_ORDER.reduce((n, r) => n + weights[r], 0);
  let x = rand() * total;
  for (const r of RARITY_ORDER) { x -= weights[r]; if (x < 0) return r; }
  return 'normal';
}

/** Tek bir eşya üretir. */
function roll({ ilvl = 1, quality = 0, success = false, slot = null, rarity = null } = {}, rand = Math.random) {
  const level = clampLevel(ilvl);
  const r = rarity && Object.hasOwn(RARITIES, rarity) ? rarity : rollRarity(rarityWeights({ quality, success }), rand);
  const s = slot && SLOTS.includes(slot) ? slot : pick(SLOTS, rand);
  const bases = Object.values(BASES).filter((b) => b.slot === s && b.minLevel <= level);
  const base = pick(bases, rand);
  const pool = Object.values(AFFIXES).filter((a) => a.slots.includes(s));
  const affixes = [];
  for (let i = 0; i < RARITIES[r].affixes && pool.length; i++) {
    const a = pool.splice(Math.floor(rand() * pool.length), 1)[0];
    const raw = (a.min + (a.max - a.min) * rand()) * levelScale(level);
    affixes.push({ id: a.id, value: Math.max(round(raw, a.stat), a.stat === 'damage' || a.stat === 'health' || a.stat === 'spirit' ? 1 : 0.01) });
  }
  return { uid: newUid(rand), base: base.id, rarity: r, ilvl: level, affixes };
}

module.exports = {
  SLOTS, UNITY_SLOT, STATS, RARITIES, RARITY_ORDER, BASES, AFFIXES, CAPS, MAX_ITEM_LEVEL,
  validItem, statsOf, detailOf, titleOf, view, unityItem, priceOf, totals, rarityWeights, roll,
};
