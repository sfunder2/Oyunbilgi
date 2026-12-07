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

module.exports = { MAX_LEVEL, TITLES, xpForLevel, levelOf, titleOf, hero };
