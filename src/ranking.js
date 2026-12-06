'use strict';
// ELO puanı, lig rozetleri ve haftalık sıralama yardımcıları.
const START_ELO = 1000;
const K = 32;

const LEAGUES = [
  { name: 'Şampiyon', icon: '👑', min: 1750 },
  { name: 'Elmas', icon: '💎', min: 1550 },
  { name: 'Platin', icon: '🔷', min: 1400 },
  { name: 'Altın', icon: '🥇', min: 1250 },
  { name: 'Gümüş', icon: '🥈', min: 1100 },
  { name: 'Bronz', icon: '🥉', min: -Infinity },
];

function leagueOf(elo) {
  return LEAGUES.find((l) => elo >= l.min);
}

/**
 * İki takımın ELO değişimi. Takım derecesi üyelerin ortalamasıdır.
 * @param {number[]} ratingsA
 * @param {number[]} ratingsB
 * @param {number} scoreA 1 = A kazandı, 0.5 = berabere, 0 = A kaybetti
 * @returns {{a:number, b:number}} her iki takımın HER üyesine eklenecek değişim
 */
function eloDelta(ratingsA, ratingsB, scoreA) {
  const avg = (r) => r.reduce((x, y) => x + y, 0) / r.length;
  const expectedA = 1 / (1 + 10 ** ((avg(ratingsB) - avg(ratingsA)) / 400));
  const a = Math.round(K * (scoreA - expectedA));
  return { a, b: 0 - a };
}

/** Haftayı ISO benzeri "YYYY-Www" anahtarına çevirir (UTC, hafta Pazartesi başlar). */
function weekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Eski kayıtlarda olmayan alanları tamamlar ve hafta değiştiyse haftalık puanı sıfırlar. */
function normalizeUser(user, now = new Date()) {
  const s = user.stats;
  if (typeof s.elo !== 'number') s.elo = START_ELO;
  const wk = weekKey(now);
  if (s.weekKey !== wk) {
    s.weekKey = wk;
    s.weeklyPoints = 0;
  }
  if (typeof s.weeklyPoints !== 'number') s.weeklyPoints = 0;
  return user;
}

module.exports = { START_ELO, K, LEAGUES, leagueOf, eloDelta, weekKey, normalizeUser };
