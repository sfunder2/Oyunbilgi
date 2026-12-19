'use strict';
// Merkezi XP ödülü. Oyuncunun her eylemi (maç, günlük sorular, hikâye, düello, sandık...) XP'yi
// yalnızca buradan alır. Kurallar sunucuda; istemci yalnızca olay adını bildirir, miktarı asla.
//
// Kötüye kullanıma karşı üç katman:
//  1. Olay başına günlük adet ya da XP sınırı (perDay / dailyCap).
//  2. Bir kez verilen ödüller (once): aynı anahtar ikinci kez ödül vermez.
//  3. Azalan getiri: gün içinde toplam XP SOFT_CAP'i geçince kazanç yarıya, HARD_CAP'i geçince dörtte bire iner.
const hero = require('./hero');
const avciData = () => require('./avci');

const SOFT_CAP = 1500;
const HARD_CAP = 3000;

/** Olay türü -> kural. xp sabit miktardır; amount() varsa miktarı olay ayrıntısından hesaplar. */
const RULES = Object.freeze({
  match: { label: 'Maç', amount: ({ correct = 0, won = false, bossDefeated = false }) => 10 + 10 * clampInt(correct, 0, 60) + (won ? 20 : 0) + (bossDefeated ? 30 : 0) },
  daily_login: { label: 'Günlük giriş', xp: 15, perDay: 1 },
  daily_quiz: { label: 'Günün 10 Sorusu', perDay: 1, amount: ({ correct = 0, streak = 0 }) => 20 + 10 * clampInt(correct, 0, 10) + (correct >= 10 ? 50 : 0) + Math.min(50, 5 * clampInt(streak, 0, 1000)) },
  duel: { label: 'Takım düellosu', perDay: 3, amount: ({ result }) => (result === 'win' ? 40 : result === 'draw' ? 25 : 15) },
  rpg_answer: { label: 'Hikâye: doğru cevap', xp: 5, dailyCap: 100, cooldownMs: 2500 },
  rpg_battle: { label: 'Hikâye: savaş', once: true, amount: ({ id, result }) => (RPG_BATTLES[id] ? RPG_BATTLES[id][result === 'affedildi' ? 'spare' : 'win'] : 0) },
  rpg_region: { label: 'Hikâye: yeni bölge', xp: 25, once: true },
  rpg_ending: { label: 'Hikâye: final', xp: 150, once: true },
  avci_answer: { label: 'Gölge Avcısı: doğru cevap', xp: 5, dailyCap: 120, cooldownMs: 2000 },
  avci_quest: { label: 'Gölge Avcısı: görev', once: true, amount: ({ id }) => (Object.hasOwn(avciData().QUESTS, id) ? avciData().QUESTS[id] : 0) },
  avci_stone: { label: 'Gölge Avcısı: bilgi taşı', xp: 20, once: true },
  hero_class: { label: 'Sınıf seçimi', xp: 25, once: true },
  team_join: { label: 'Takıma katıldın', xp: 25, once: true },
  friend: { label: 'Yeni arkadaş', xp: 10, perDay: 3 },
  chest: { label: 'Sandık açtın', xp: 10, perDay: 5 },
});

// Hikâye modunun savaşları ve bölgeleri (public/rpg/rpg-data.js ile aynı kimlikler).
const RPG_BATTLES = Object.freeze({
  hafiz: { win: 40, spare: 35 },
  bocek: { win: 50, spare: 45 },
  yarasa: { win: 60, spare: 55 },
  golge: { win: 120, spare: 120 },
});
const RPG_REGIONS = Object.freeze(['koy', 'magara', 'taht']);

function clampInt(v, lo, hi) {
  const n = Math.floor(Number(v) || 0);
  return Math.max(lo, Math.min(hi, n));
}

function dayKey(now) {
  return new Date(now + 3 * 3600000).toISOString().slice(0, 10); // Türkiye saati
}

function ledger(user, now) {
  const l = (user.xpLog ||= {});
  l.once ??= {};
  l.last ??= {};
  const day = dayKey(now);
  if (l.day !== day) { l.day = day; l.today = 0; l.raw = 0; l.byType = {}; }
  l.today ??= 0;
  l.raw ??= l.today;
  l.byType ??= {};
  return l;
}

function scale(raw, today) {
  let left = raw, out = 0, at = today;
  for (const [limit, k] of [[SOFT_CAP, 1], [HARD_CAP, 0.5], [Infinity, 0.25]]) {
    if (left <= 0) break;
    const room = Math.max(0, limit - at);
    const part = Math.min(left, room);
    out += part * k; at += part; left -= part;
  }
  return Math.floor(out);
}

/**
 * XP verir. Her yerden yalnızca bu çağrılır.
 * @param {object} user kayıtlı kullanıcı
 * @param {string} type RULES anahtarı
 * @param {{key?:string}&object} [detail] olay ayrıntısı; once kurallarında key anahtarı tekilliği belirler
 * @returns {{type:string,label:string,xp:number,total:number,level:number,levelUp:boolean,hero:object,reduced:boolean}|null}
 */
function grant(user, type, detail = {}, now = Date.now()) {
  const rule = Object.hasOwn(RULES, type) ? RULES[type] : null;
  if (!user || !rule) return null;
  const l = ledger(user, now);
  const stat = (l.byType[type] ||= { count: 0, xp: 0 });
  const onceKey = rule.once ? type + ':' + String(detail.key ?? '') : null;
  if (onceKey && l.once[onceKey]) return null;
  if (rule.perDay && stat.count >= rule.perDay) return null;
  if (rule.cooldownMs && now - (l.last[type] || 0) < rule.cooldownMs) return null;
  let raw = Math.max(0, Math.floor(rule.amount ? rule.amount(detail) : rule.xp));
  if (rule.dailyCap) raw = Math.min(raw, Math.max(0, rule.dailyCap - stat.xp));
  if (!raw) return null;
  const xp = scale(raw, l.raw); // basamaklar ham kazanca göre: azalan getiri öngörülebilir
  const p = (user.platform ||= { xp: 0, rating: 1000, rankedMatches: 0, categories: {}, friends: [] });
  const before = hero.levelOf(p.xp || 0);
  p.xp = (p.xp || 0) + xp;
  l.today += xp;
  l.raw += raw;
  stat.count += 1;
  stat.xp += raw;
  l.last[type] = now;
  if (onceKey) l.once[onceKey] = new Date(now).toISOString();
  const h = hero.hero(p.xp);
  return { type, label: rule.label, xp, total: p.xp, level: h.level, levelUp: h.level > before, hero: h, reduced: xp < raw };
}

/** Bugünkü XP özeti: profil ekranında "Bugün kazandığın XP" için. */
function today(user, now = Date.now()) {
  const l = ledger(user, now);
  return {
    day: l.day, xp: l.today, softCap: SOFT_CAP, hardCap: HARD_CAP,
    sources: Object.entries(RULES).map(([type, r]) => ({
      type, label: r.label, xp: l.byType[type]?.xp || 0, count: l.byType[type]?.count || 0,
      perDay: r.perDay || null, dailyCap: r.dailyCap || null, once: !!r.once,
    })),
  };
}

/** Hikâye modundan gelen olay. Kimlikleri sunucudaki listeye göre doğrular. */
function rpg(user, body = {}, now = Date.now()) {
  const event = String(body.event || '');
  const id = String(body.id || '');
  if (event === 'answer') return grant(user, 'rpg_answer', {}, now);
  if (event === 'battle') {
    if (!Object.hasOwn(RPG_BATTLES, id)) throw Error('Geçersiz savaş.');
    const result = body.result === 'affedildi' ? 'affedildi' : 'yenildi';
    return grant(user, 'rpg_battle', { key: id, id, result }, now);
  }
  if (event === 'region') {
    if (!RPG_REGIONS.includes(id)) throw Error('Geçersiz bölge.');
    return grant(user, 'rpg_region', { key: id }, now);
  }
  if (event === 'ending') return grant(user, 'rpg_ending', { key: 'golge' }, now);
  throw Error('Geçersiz olay.');
}

/** Gölge Avcısı (3D RPG) olayları: görev bitişi ve bilgi taşı. Kimlikler sunucudaki listeden doğrulanır. */
function avci(user, body = {}, now = Date.now()) {
  const event = String(body.event || '');
  const id = String(body.id || '');
  const data = avciData();
  if (event === 'quest') {
    if (!Object.hasOwn(data.QUESTS, id)) throw Error('Geçersiz görev.');
    return grant(user, 'avci_quest', { key: id, id }, now);
  }
  if (event === 'stone') {
    if (!data.STONES.includes(id)) throw Error('Geçersiz bilgi taşı.');
    return grant(user, 'avci_stone', { key: id }, now);
  }
  throw Error('Geçersiz olay.');
}

module.exports = { avci, RULES, RPG_BATTLES, RPG_REGIONS, SOFT_CAP, HARD_CAP, grant, today, rpg, dayKey };
