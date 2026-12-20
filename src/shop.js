'use strict';
// Altın, sandık ve kozmetik mağaza. Hepsi sunucuda hesaplanır; eşyalar yalnızca görünüştür, oyuna güç katmaz.
// Gerçek parayla satın alma yoktur.
const DAILY_CAP = 300; // günde maçlardan kazanılabilecek en fazla altın (sandıklar hariç)
const MATCHES_PER_CHEST = 3;
const MAX_CHESTS = 5;

const SLOTS = Object.freeze({
  fx: 'Vuruş efekti',
  title: 'Unvan',
  ring: 'Portre halkası',
  cloak: 'Zırh ve pelerin',
  weapon: 'Silah ve aura',
});

const ITEMS = Object.freeze([
  { id: 'cloak-moon', slot: 'cloak', name: 'Ay Muhafızı', price: 310, color: '#7fddfc', rarity: 'nadir' },
  { id: 'cloak-sun', slot: 'cloak', name: 'Güneş Hükümdarı', price: 480, color: '#ffe28c', rarity: 'destansı' },
  { id: 'weapon-star', slot: 'weapon', name: 'Yıldız Asası', price: 300, color: '#de82ff', rarity: 'nadir' },
  { id: 'weapon-thunder', slot: 'weapon', name: 'Fırtına Çekici', price: 430, color: '#82baff', rarity: 'destansı' },
  { id: 'cloak-amber', slot: 'cloak', name: 'Gün Batımı', price: 100, color: '#ff9148', rarity: 'yaygın' },
  { id: 'cloak-violet', slot: 'cloak', name: 'Mor Alacakaranlık', price: 240, color: '#cd94ff', rarity: 'nadir' },
  { id: 'weapon-tide', slot: 'weapon', name: 'Ayaz', price: 160, color: '#56f3ff', rarity: 'nadir' },
  { id: 'weapon-rose', slot: 'weapon', name: 'Kızıl Alev', price: 360, color: '#ff587f', rarity: 'destansı' },
  { id: 'fx-ember', slot: 'fx', name: 'Kor Kılıcı', price: 150, color: '#ff7a3d', rarity: 'yaygın' },
  { id: 'fx-frost', slot: 'fx', name: 'Buz Kesiği', price: 150, color: '#7fe3ff', rarity: 'yaygın' },
  { id: 'fx-venom', slot: 'fx', name: 'Zehir İzi', price: 250, color: '#8cff6b', rarity: 'nadir' },
  { id: 'fx-storm', slot: 'fx', name: 'Altın Yıldırım', price: 400, color: '#ffd54a', rarity: 'destansı' },
  { id: 'title-sage', slot: 'title', name: 'Bilge', price: 120, color: '#c9b8ff', rarity: 'yaygın' },
  { id: 'title-night', slot: 'title', name: 'Gece Kuşu', price: 120, color: '#8fa7ff', rarity: 'yaygın' },
  { id: 'title-dragon', slot: 'title', name: 'Ejder Avcısı', price: 300, color: '#ff8b5c', rarity: 'nadir' },
  { id: 'title-legend', slot: 'title', name: 'Efsane Avcısı', price: 500, color: '#ffd77a', rarity: 'destansı' },
  { id: 'ring-jade', slot: 'ring', name: 'Zümrüt Halka', price: 200, color: '#3fd48a', rarity: 'yaygın' },
  { id: 'ring-crimson', slot: 'ring', name: 'Kızıl Halka', price: 200, color: '#ff4d6d', rarity: 'yaygın' },
  { id: 'ring-astral', slot: 'ring', name: 'Yıldız Halkası', price: 350, color: '#b88cff', rarity: 'nadir' },
  { id: 'ring-prism', slot: 'ring', name: 'Prizma Halkası', price: 600, color: 'prism', rarity: 'destansı' },
]);
const byId = new Map(ITEMS.map((i) => [i.id, i]));

function dayKey(now) {
  return new Date(now + 3 * 3600000).toISOString().slice(0, 10); // Türkiye saati
}

function wallet(user) {
  const w = (user.wallet ||= {});
  w.gold ??= 0;
  w.chests ??= 0;
  w.progress ??= 0;
  w.owned ??= [];
  w.equipped ??= {};
  w.history ??= [];
  w.today ??= { day: null, gold: 0 };
  return w;
}

function log(w, entry) {
  w.history.unshift(entry);
  w.history.length = Math.min(w.history.length, 20);
}

/**
 * Maç sonu ödülü. Tek başına antrenman da altın verir ama günlük sınır herkes için aynıdır.
 * @returns {{gold:number, chest:boolean, capped:boolean}}
 */
function award(user, { correct = 0, won = false, bossDefeated = false, variant = 'classic' }, now = Date.now()) {
  const w = wallet(user);
  const day = dayKey(now);
  if (w.today.day !== day) w.today = { day, gold: 0 };
  const raw = 5 + 2 * Math.max(0, correct | 0) + (won ? 10 : 0) + (bossDefeated ? 25 : 0);
  const gold = Math.max(0, Math.min(raw, DAILY_CAP - w.today.gold));
  w.today.gold += gold;
  w.gold += gold;
  w.progress += 1;
  const before = w.chests;
  let chest = false;
  if (w.progress >= MATCHES_PER_CHEST) {
    w.progress = 0;
    if (w.chests < MAX_CHESTS) { w.chests += 1; chest = true; }
  }
  if ((won || bossDefeated) && !w.today.victoryChest && w.chests < MAX_CHESTS) {
    w.today.victoryChest = true;
    w.chests++;
    chest = true;
  }
  if (gold || chest) log(w, { t: new Date(now).toISOString(), kind: 'match', variant, gold, chest });
  return { gold, chest, capped: gold < raw, ...(w.chests - before > 1 ? { chestCount: 2 } : {}) };
}

function snapshot(user) {
  const w = wallet(user);
  return {
    gold: w.gold,
    chests: w.chests,
    progress: w.progress,
    perChest: MATCHES_PER_CHEST,
    maxChests: MAX_CHESTS,
    today: w.today.day === dayKey(Date.now()) ? w.today.gold : 0,
    dailyCap: DAILY_CAP,
    slots: SLOTS,
    items: ITEMS.map((i) => ({ ...i, owned: w.owned.includes(i.id), equipped: w.equipped[i.slot] === i.id })),
    equipped: equipped(user),
    history: w.history.slice(0, 10),
  };
}

/** Kuşanılmış eşyaların görünür özeti (maç kartı, düello, kahraman paneli). */
function equipped(user) {
  const w = user?.wallet;
  const out = {};
  for (const slot of Object.keys(SLOTS)) {
    const item = byId.get(w?.equipped?.[slot]);
    if (item && w.owned.includes(item.id)) out[slot] = { id: item.id, name: item.name, color: item.color };
  }
  return out;
}

function buy(store, user, id) {
  const w = wallet(user);
  const item = byId.get(id);
  if (!item) throw Error('Böyle bir eşya yok.');
  if (w.owned.includes(id)) throw Error('Bu eşya zaten sende.');
  if (w.gold < item.price) throw Error('Yeterli altının yok.');
  w.gold -= item.price;
  w.owned.push(id);
  w.equipped[item.slot] = id;
  log(w, { t: new Date().toISOString(), kind: 'buy', item: id, gold: -item.price });
  store.save();
  return snapshot(user);
}

function equip(store, user, slot, id) {
  const w = wallet(user);
  if (!Object.hasOwn(SLOTS, slot)) throw Error('Geçersiz yuva.');
  if (id === null) delete w.equipped[slot];
  else {
    const item = byId.get(id);
    if (!item || item.slot !== slot) throw Error('Bu eşya bu yuvaya takılamaz.');
    if (!w.owned.includes(id)) throw Error('Bu eşya sende değil.');
    w.equipped[slot] = id;
  }
  store.save();
  return snapshot(user);
}

/** Sandık: %40 sahip olunmayan bir eşya (varsa), yoksa 40–120 altın. */
function openChest(store, user, rand = Math.random) {
  const w = wallet(user);
  if (w.chests < 1) throw Error('Açılacak sandığın yok.');
  w.chests -= 1;
  const missing = ITEMS.filter((i) => !w.owned.includes(i.id) && i.rarity !== 'destansı');
  let reward;
  if (missing.length && rand() < 0.4) {
    const item = missing[Math.floor(rand() * missing.length) % missing.length];
    w.owned.push(item.id);
    reward = { kind: 'item', item: { id: item.id, name: item.name, slot: item.slot, color: item.color, rarity: item.rarity } };
  } else {
    const gold = 40 + Math.floor(rand() * 81);
    w.gold += gold;
    reward = { kind: 'gold', gold };
  }
  log(w, { t: new Date().toISOString(), kind: 'chest', ...(reward.kind === 'gold' ? { gold: reward.gold } : { item: reward.item.id }) });
  store.save();
  return { reward, shop: snapshot(user) };
}

module.exports = { DAILY_CAP, MATCHES_PER_CHEST, MAX_CHESTS, SLOTS, ITEMS, dayKey, wallet, award, snapshot, equipped, buy, equip, openChest };
