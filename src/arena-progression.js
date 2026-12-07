'use strict';
const BOSSES = Object.freeze({
  flame: 'Alev Muhafızı',
  frost: 'Kristal Ejderha',
  shadow: 'Gölge Lordu',
});

function bossState(hp, streak, damage, id = 'flame') {
  return { id, name: BOSSES[id], hp, maxHP: 900, phase: hp <= 0 ? 4 : hp <= 300 ? 3 : hp <= 600 ? 2 : 1, streak, damage };
}

function hit(hp,streak,answer){if(!answer?.correct)return bossState(hp,0,0);const next=streak+1,damage=Math.min(hp,Math.round(answer.points*(next%3===0?1.5:1)));return bossState(hp-damage,next,damage);}
const REWARDS = [
  { id: 'bronze', name: 'Bronz Çerçeve', points: 0 },
  { id: 'neon', name: 'Neon Avatar', points: 1000 },
  { id: 'ember', name: 'Kor Çerçevesi', points: 2000 },
  { id: 'gold', name: 'Altın Çerçeve', points: 3000 },
  { id: 'frost', name: 'Kristal Çerçeve', points: 4000 },
  { id: 'jade', name: 'Zümrüt Çerçeve', points: 5000 },
  { id: 'legend', name: 'Efsane Avatar', points: 6000 },
  { id: 'shadow', name: 'Gölge Çerçevesi', points: 7000 },
  { id: 'dawn', name: 'Şafak Çerçevesi', points: 8000 },
  { id: 'royal', name: 'Kraliyet Çerçevesi', points: 9000 },
  { id: 'apex', name: 'Arena Şampiyonu Çerçevesi', points: 10000 },
];
const rewardsByPoints = new Map(REWARDS.map(reward => [reward.points, reward]));

function pass(points) {
  const p = Math.max(0, Number(points) || 0);
  const level = Math.min(50, Math.floor(p / 200));
  return {
    points: p, level, next: Math.min(10000, (level + 1) * 200),
    tiers: Array.from({ length: 50 }, (_, i) => {
      const threshold = (i + 1) * 200;
      const reward = rewardsByPoints.get(threshold);
      return { level: i + 1, points: threshold, name: reward?.name ?? 'Ustalık madalyası ' + (i + 1), unlocked: p >= threshold,
        rewardId: reward?.id ?? null };
    }),
  };
}

module.exports = { BOSSES, REWARDS, bossState, hit, pass };
