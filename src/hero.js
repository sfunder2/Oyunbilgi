'use strict';
// Tek kahraman seviyesi. Profil, Arena paneli ve maç sonu aynı XP'den aynı seviyeyi okur.
// Seviye L'ye ulaşmak için gereken toplam XP: 50 × (L − 1) × (L + 2). İlk adım 200 XP, her adım 100 XP büyür.
const MAX_LEVEL = 100;
const TITLES = [
  { level: 50, name: 'Efsane' },
  { level: 35, name: 'Kahraman' },
  { level: 20, name: 'Şövalye' },
  { level: 10, name: 'Savaşçı' },
  { level: 5, name: 'Maceracı' },
  { level: 1, name: 'Çırak' },
];

function xpForLevel(level) {
  const l = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return 50 * (l - 1) * (l + 2);
}

function levelOf(xp) {
  const value = Math.max(0, Math.floor(Number(xp) || 0));
  let level = 1;
  while (level < MAX_LEVEL && xpForLevel(level + 1) <= value) level++;
  return level;
}

function titleOf(level) {
  return TITLES.find((t) => level >= t.level).name;
}

/** Kahraman kartı için seviye özeti. */
function hero(xp) {
  const value = Math.max(0, Math.floor(Number(xp) || 0));
  const level = levelOf(value);
  const floor = xpForLevel(level);
  const max = level >= MAX_LEVEL;
  const needed = max ? 0 : xpForLevel(level + 1) - floor;
  const current = value - floor;
  return { xp: value, level, title: titleOf(level), current: max ? 0 : current, needed, progress: max ? 1 : current / needed, max };
}

// Sınıflar ustalık dallarıyla eşleşir. Sınıf bonusu yalnızca Boss Rush hasarını etkiler, puanı ve ELO'yu değil.
const CLASSES = Object.freeze({
  nisanci: { id: 'nisanci', name: 'Nişancı', group: 'FPS', color: '#5aa9ff', perk: 'FPS sorularında boss\'lara ve macera düşmanlarına %20 fazla hasar.' },
  buyucu: { id: 'buyucu', name: 'Büyücü', group: 'RPG', color: '#ff5d5d', perk: 'RPG sorularında boss\'lara ve macera düşmanlarına %20 fazla hasar.' },
  stratejist: { id: 'stratejist', name: 'Stratejist', group: 'Strateji', color: '#4cd07d', perk: 'Strateji sorularında boss\'lara ve macera düşmanlarına %20 fazla hasar.' },
  pilot: { id: 'pilot', name: 'Pilot', group: 'Yarış', color: '#ffc94a', perk: 'Yarış sorularında boss\'lara ve macera düşmanlarına %20 fazla hasar.' },
  avci: { id: 'avci', name: 'Gölge Avcısı', group: 'Korku', color: '#b07cff', perk: 'Korku sorularında boss\'lara ve macera düşmanlarına %20 fazla hasar.' },
});
const CLASS_BONUS = 1.2;

// Yetenekler seviyeyle açılır. Oyuncu en fazla iki tanesini kuşanır, her biri Boss Rush maçında bir kez kullanılır.
const SKILLS = Object.freeze({
  guard: { id: 'guard', name: 'Kalkan', unlock: 2, desc: 'Bir yanlış cevapta serin bozulmaz, boss sana mühür bırakamaz.' },
  crit: { id: 'crit', name: 'Kritik Vuruş', unlock: 4, desc: 'Sonraki doğru cevabın hasarı 1,5 kat olur.' },
  time: { id: 'time', name: 'Zaman Bükücü', unlock: 6, desc: 'Bu soruya 5 saniye ekler.' },
  pierce: { id: 'pierce', name: 'Delici Vuruş', unlock: 9, desc: 'Sonraki doğru vuruş buz kalkanını, zırhı ve mührü yok sayar.' },
});
const MAX_EQUIPPED = 2;

function unlockedSkills(level) {
  return Object.values(SKILLS).filter((s) => level >= s.unlock).map((s) => s.id);
}

function equippedSkills(stored, level) {
  const open = unlockedSkills(level);
  const list = Array.isArray(stored) ? stored.filter((id) => open.includes(id)) : open;
  return [...new Set(list)].slice(0, MAX_EQUIPPED);
}

/** Kahraman kartı: seviye, sınıf ve yetenekler. */
function sheet(user) {
  const h = hero(user?.platform?.xp || 0);
  const stored = user?.hero || {};
  const cls = Object.hasOwn(CLASSES, stored.class) ? CLASSES[stored.class] : null;
  const open = unlockedSkills(h.level);
  const equipped = equippedSkills(stored.skills, h.level);
  return {
    ...h,
    class: cls ? cls.id : null,
    classes: Object.values(CLASSES),
    skills: Object.values(SKILLS).map((s) => ({ ...s, unlocked: open.includes(s.id), equipped: equipped.includes(s.id) })),
    equipped,
    maxEquipped: MAX_EQUIPPED,
    cosmetics: require('./shop').equipped(user),
  };
}

function save(store, user, input = {}) {
  const level = levelOf(user?.platform?.xp || 0);
  const next = { ...(user.hero || {}) };
  if (input.class !== undefined) {
    if (input.class !== null && !Object.hasOwn(CLASSES, input.class)) throw Error('Geçersiz sınıf.');
    next.class = input.class;
  }
  if (input.skills !== undefined) {
    if (!Array.isArray(input.skills) || input.skills.length > MAX_EQUIPPED || new Set(input.skills).size !== input.skills.length) throw Error('En fazla ' + MAX_EQUIPPED + ' farklı yetenek kuşanabilirsin.');
    const open = unlockedSkills(level);
    if (input.skills.some((id) => !open.includes(id))) throw Error('Bu yetenek henüz açılmadı.');
    next.skills = input.skills;
  }
  user.hero = next;
  store.save();
  return sheet(user);
}

/** Maça girerken oyuncu kartına eklenen özet. Sunucu yetenekleri burada bir kez doğrular. */
function card(user) {
  const s = sheet(user);
  return { level: s.level, title: s.title, class: s.class, skills: s.equipped };
}

/** Soru kategorisi sınıfın dalına giriyor mu? */
function classMatches(classId, category) {
  const cls = CLASSES[classId];
  if (!cls) return false;
  const group = require('./personalization').GROUPS.find(([name]) => name === cls.group);
  return !!group && group[1].test(String(category || ''));
}

module.exports = { MAX_LEVEL, TITLES, xpForLevel, levelOf, titleOf, hero, CLASSES, CLASS_BONUS, SKILLS, MAX_EQUIPPED, unlockedSkills, sheet, save, card, classMatches };
