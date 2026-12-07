'use strict';
const BOSSES = Object.freeze({
  flame: 'Alev Muhafızı',
  frost: 'Kristal Ejderha',
  shadow: 'Gölge Lordu',
});

const BOSS_RULES = Object.freeze({
  flame: 'Son 300 HP’de zırh kuşanır. Üçüncü seri vuruşun zırhı deler.',
  frost: 'Buz kalkanını kırmak için art arda iki doğru cevap ver.',
  shadow: 'Yanlış cevap Gölge Mührü bırakır. Sonraki doğru cevap mührü siler ve yarım hasar verir.',
});
const ICE_SHIELD_LENGTH = 2;

function bossState(hp, streak, damage, id = 'flame', shieldActive = id === 'frost', impact = null, marked = false) {
  const shield = id === 'frost'
    ? { active: shieldActive, charge: shieldActive ? streak : ICE_SHIELD_LENGTH, needed: ICE_SHIELD_LENGTH }
    : null;
  return {
    id, name: BOSSES[id], rule: BOSS_RULES[id], hp, maxHP: 900,
    phase: hp <= 0 ? 4 : hp <= 300 ? 3 : hp <= 600 ? 2 : 1,
    streak, damage, shield, impact, marked, armored: id === 'flame' && hp > 0 && hp <= 300,
  };
}

function resolveHit(boss, answer) {
  const { hp, streak, id, shield, marked, armored } = boss;
  if (!answer?.correct) return bossState(hp, 0, 0, id, shield?.active, null, id === 'shadow');
  const next = streak + 1;
  if (shield?.active && next < ICE_SHIELD_LENGTH) return bossState(hp, next, 0, id, true, 'block');
  const critical = next % 3 === 0;
  const reduced = marked || (armored && !critical);
  const damage = Math.min(hp, Math.round(answer.points * (reduced ? 0.5 : critical ? 1.5 : 1)));
  const impact = shield?.active ? 'shatter' : marked ? 'dispel' : reduced ? 'armor' : null;
  return bossState(hp - damage, next, damage, id, false, impact);
}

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

module.exports = { BOSSES, BOSS_RULES, REWARDS, bossState, resolveHit, pass };
