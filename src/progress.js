'use strict';
// Oyuncu profili: lig merdiveni, başarılar/rozetler (gizli olanlar dahil) ve performans özeti.
// Başarılar kayıtlı sayaçlardan türetilir; ayrıca bir yerde saklanmaz.
const { LEAGUES, leagueOf } = require('./ranking');

const ACHIEVEMENTS = [
  { id: 'first_match', icon: '🎮', name: 'İlk Maç', desc: 'İlk maçını tamamla.', test: (c) => c.matches >= 1 },
  { id: 'ten_wins', icon: '🏅', name: '10 Galibiyet', desc: '10 maç kazan.', test: (c) => c.wins >= 10 },
  { id: 'fifty_matches', icon: '🎯', name: 'Deneyimli', desc: '50 maç oyna.', test: (c) => c.matches >= 50 },
  { id: 'streak_7', icon: '🔥', name: 'Ateşli Seri', desc: 'Günlük soruları 7 gün üst üste oyna.', test: (c) => c.bestStreak >= 7 },
  { id: 'sharp', icon: '🧠', name: 'Keskin Zihin', desc: '100 doğru cevap ver.', test: (c) => c.correct >= 100 },
  { id: 'gold', icon: '🥇', name: 'Altın Lig', desc: 'Altın lige ulaş.', test: (c) => c.elo >= 1250 },
  { id: 'diamond', icon: '💎', name: 'Elmas Lig', desc: 'Elmas lige ulaş.', test: (c) => c.elo >= 1550 },
  { id: 'champion', icon: '👑', name: 'Şampiyon', desc: 'Şampiyon lige ulaş.', test: (c) => c.elo >= 1750 },
  { id: 'perfect_daily', icon: '✨', name: 'Kusursuz', desc: 'Günün 10 Sorusunu tamamen doğru yap.', hidden: true, test: (c) => c.perfects >= 1 },
  { id: 'unbeaten', icon: '⚡', name: 'Yenilmez', desc: 'Üst üste 5 maç kazan.', hidden: true, test: (c) => c.bestWinStreak >= 5 },
  { id: 'loyal', icon: '📅', name: 'Sadık Oyuncu', desc: 'Günlük soruları 30 kez oyna.', hidden: true, test: (c) => c.dailyPlayed >= 30 },
];

function counters(user, platformProfile) {
  const s = user.stats || {};
  const d = user.daily || {};
  return {
    matches: s.matches || 0, wins: s.wins || 0, correct: s.correct || 0, elo: s.elo || 1000,
    bestWinStreak: s.bestWinStreak || 0, bestStreak: d.best || 0, perfects: d.perfects || 0, dailyPlayed: d.played || 0,
    xp: (platformProfile && platformProfile.xp) || 0,
  };
}

function achievements(user, platformProfile) {
  const c = counters(user, platformProfile);
  return ACHIEVEMENTS.map((a) => {
    const done = a.test(c);
    // Gizli başarı kazanılana kadar adı ve açıklaması saklanır.
    return a.hidden && !done
      ? { id: a.id, hidden: true, done: false, icon: '❓', name: 'Gizli başarı', desc: 'Keşfedilmeyi bekliyor…' }
      : { id: a.id, hidden: !!a.hidden, done, icon: a.icon, name: a.name, desc: a.desc };
  });
}

/** Lig merdiveni (alttan üste) ve oyuncunun konumu. */
function ladder(elo) {
  const steps = LEAGUES.slice().reverse(); // Bronz → Şampiyon
  const idx = steps.findIndex((l) => l.name === leagueOf(elo).name);
  const next = steps[idx + 1] || null;
  const floor = Number.isFinite(steps[idx].min) ? steps[idx].min : 0;
  return {
    steps: steps.map((l) => ({ name: l.name, icon: l.icon, min: Number.isFinite(l.min) ? l.min : 0 })),
    current: steps[idx].name,
    next: next ? { name: next.name, icon: next.icon, min: next.min, remaining: Math.max(0, next.min - elo) } : null,
    progress: next ? Math.max(0, Math.min(1, (elo - floor) / (next.min - floor))) : 1,
  };
}

function profile(user, platformProfile) {
  const s = user.stats || {};
  const lg = leagueOf(s.elo || 1000);
  const cats = Object.entries((platformProfile && platformProfile.categories) || {})
    .filter(([, v]) => v.total > 0)
    .map(([name, v]) => ({ name, correct: v.correct, total: v.total, accuracy: Math.round((100 * v.correct) / v.total) }))
    .sort((a, b) => b.accuracy - a.accuracy);
  const list = achievements(user, platformProfile);
  return {
    username: user.username,
    elo: s.elo || 1000,
    league: lg.name,
    leagueIcon: lg.icon,
    ladder: ladder(s.elo || 1000),
    xp: (platformProfile && platformProfile.xp) || 0,
    level: (platformProfile && platformProfile.level) || 1,
    hero: require('./hero').hero((platformProfile && platformProfile.xp) || 0),
    stats: { matches: s.matches || 0, wins: s.wins || 0, correct: s.correct || 0, answered: s.answered || 0, points: s.points || 0, bestWinStreak: s.bestWinStreak || 0, dailyBest: (user.daily && user.daily.best) || 0 },
    eloHistory: s.eloHistory || [],
    categories: cats,
    achievements: list,
    earned: list.filter((a) => a.done).length,
  };
}

module.exports = { ACHIEVEMENTS, achievements, ladder, profile };
