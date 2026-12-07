'use strict';
// Düello sahnesi: iki takımlı maçlarda puanı can barına çeviren sunum katmanı.
// Kural değişmez. Her takımın canı = maks. can − rakibin toplam puanı. Kazananı yine puan belirler,
// bu yüzden canı az olan taraf her zaman puanı az olan taraftır.
const VARIANTS = new Set(['classic', 'sprint', 'marathon', 'media']);
const HP_PER_QUESTION = 100; // hız bonusu olmadan doğru cevabın puanı

function applies({ solo, royale, variant, teams }) {
  return !solo && !royale && teams === 2 && VARIANTS.has(variant || 'classic');
}

function maxHP(totalQuestions) {
  return Math.max(1, Math.floor(totalQuestions) || 1) * HP_PER_QUESTION;
}

/**
 * @param {{id:string,name:string,score:number,members:{avatar?:number|null}[]}[]} scores iki takım
 * @param {number} max maks. can
 * @param {Record<string,number>} [previous] bir önceki sorudaki puanlar (takım kimliği → puan)
 */
function state(scores, max, previous = {}) {
  const [a, b] = scores;
  const side = (me, rival) => {
    const hp = Math.max(0, Math.round(max - rival.score));
    const taken = Math.max(0, Math.round(rival.score - (previous[rival.id] ?? rival.score))); // bu soruda aldığı hasar
    const avatar = me.members.find((m) => Number.isInteger(m.avatar))?.avatar ?? null;
    const look = me.members.find((m) => m.look)?.look;
    return { id: me.id, name: me.name, hp, taken, avatar, size: me.members.length, ...(look ? { fx: look.fx?.color, ring: look.ring?.color, title: look.title?.name } : {}) };
  };
  const teams = [side(a, b), side(b, a)];
  const down = teams.find((t) => t.hp === 0);
  return { maxHP: max, teams, ko: down ? down.id : null };
}

function snapshotScores(scores) {
  return Object.fromEntries(scores.map((s) => [s.id, s.score]));
}

module.exports = { VARIANTS, HP_PER_QUESTION, applies, maxHP, state, snapshotScores };
