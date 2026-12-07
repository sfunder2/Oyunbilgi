'use strict';

const { BOSSES, BOSS_RULES } = require('./arena-progression');

const CHAPTERS = [
  { id: 'flame', chapter: 'Kor Kapısı', story: 'Geçidi tutan muhafızı alt et ve kuzeye açılan yolu bul.', title: 'Kor Muhafızı', appearance: 'Kor sancağı' },
  { id: 'frost', chapter: 'Kristal Geçit', story: 'Buz kalkanını kır ve ejderhanın sakladığı mührü ele geçir.', title: 'Kristal Kıran', appearance: 'Kristal sancağı' },
  { id: 'shadow', chapter: 'Son Nöbet', story: 'Mührü gölge kulesine götür ve geceyi sonlandır.', title: 'Şafak Getiren', appearance: 'Şafak sancağı' },
];

function defeatedBoss(match) {
  if (match.variant !== 'boss' || match.bossDefeated !== true) return null;
  const id = match.bossId ?? 'flame';
  return Object.hasOwn(BOSSES, id) ? id : null;
}

function ledger(store, user) {
  if (user.expedition) return user.expedition;
  const data = { victories: {}, equipped: null };
  for (const match of store.data.matches) {
    const id = defeatedBoss(match);
    if (id && match.teams.some(team => team.members.some(player => player.username === user.username))) {
      data.victories[id] = (data.victories[id] || 0) + 1;
    }
  }
  return data;
}

function unlockedChapters(victories) {
  const firstUnfinished = CHAPTERS.findIndex(chapter => !victories[chapter.id]);
  return firstUnfinished === -1 ? CHAPTERS : CHAPTERS.slice(0, firstUnfinished);
}

function equipped(data) {
  if (!data?.equipped) return null;
  const item = unlockedChapters(data.victories).find(chapter => chapter.id === data.equipped);
  return item ? { id: item.id, title: item.title, appearance: item.appearance } : null;
}

function snapshot(store, user) {
  const data = ledger(store, user);
  const complete = unlockedChapters(data.victories).length;
  return {
    complete,
    equipped: equipped(data),
    chapters: CHAPTERS.map((chapter, index) => ({
      ...chapter,
      boss: BOSSES[chapter.id],
      rule: BOSS_RULES[chapter.id],
      victories: data.victories[chapter.id] || 0,
      status: index < complete ? 'complete' : index === complete ? 'active' : 'locked',
    })),
  };
}

function save(store, user, id) {
  const data = ledger(store, user);
  if (id !== null && !unlockedChapters(data.victories).some(chapter => chapter.id === id)) {
    throw Error('Bu keşif ödülü henüz kazanılmadı.');
  }
  data.equipped = id;
  user.expedition = data;
  store.save();
  return snapshot(store, user);
}

function record(store, user, summary) {
  const id = defeatedBoss(summary);
  if (!id) return;
  const data = ledger(store, user);
  const previous = unlockedChapters(data.victories).length;
  data.victories[id] = (data.victories[id] || 0) + 1;
  user.expedition = data;
  const rewards = unlockedChapters(data.victories).slice(previous).map(chapter => chapter.title);
  return { firstVictory: data.victories[id] === 1, rewards };
}

module.exports = { snapshot, save, record, equipped };
