'use strict';
const test = require('node:test');
const assert = require('node:assert');
const hero = require('../src/hero');
const { Room } = require('../src/game');

const store = () => ({ data: {}, save() {} });
const userAt = (level, extra = {}) => ({ username: 'aaa', stats: {}, platform: { xp: hero.xpForLevel(level) }, ...extra });

test('yetenekler seviyeyle açılır, en fazla iki tane kuşanılır', () => {
  assert.deepStrictEqual(hero.unlockedSkills(1), []);
  assert.deepStrictEqual(hero.unlockedSkills(4), ['guard', 'crit']);
  assert.deepStrictEqual(hero.unlockedSkills(9), ['guard', 'crit', 'time', 'pierce']);
  const fresh = hero.sheet(userAt(6));
  assert.strictEqual(fresh.class, null);
  assert.deepStrictEqual(fresh.equipped, ['guard', 'crit']);
  const u = userAt(6);
  const s = hero.save(store(), u, { class: 'buyucu', skills: ['time', 'guard'] });
  assert.strictEqual(s.class, 'buyucu');
  assert.deepStrictEqual(s.equipped, ['time', 'guard']);
  assert.throws(() => hero.save(store(), u, { skills: ['pierce'] }), /açılmadı/);
  assert.throws(() => hero.save(store(), u, { skills: ['guard', 'crit', 'time'] }), /En fazla 2/);
  assert.throws(() => hero.save(store(), u, { skills: ['guard', 'guard'] }), /En fazla 2/);
  assert.throws(() => hero.save(store(), u, { class: 'ejderha' }), /Geçersiz sınıf/);
  assert.deepStrictEqual(hero.card(u), { level: 6, title: 'Maceracı', class: 'buyucu', skills: ['time', 'guard'] });
});

test('sınıf kendi dalındaki kategorileri tanır', () => {
  assert.strictEqual(hero.classMatches('nisanci', 'Counter-Strike ve Valorant'), true);
  assert.strictEqual(hero.classMatches('buyucu', 'RPG ve Açık Dünya'), true);
  assert.strictEqual(hero.classMatches('buyucu', 'Counter-Strike ve Valorant'), false);
  assert.strictEqual(hero.classMatches(null, 'RPG ve Açık Dünya'), false);
});

function bossRoom(skills, cls = null, bossId = 'flame') {
  const events = [];
  const room = new Room({ code: 'HERO', mode: 'solo', host: 'aaa', config: { variant: 'boss', bossId, questionMs: 100000, revealMs: 100000 }, emit: (e, d) => events.push([e, d]) });
  room.join('aaa');
  room.players.get('aaa').card = { hero: { level: 9, class: cls, skills } };
  room.start('aaa');
  return { room, events };
}

test('Kritik Vuruş sonraki doğru cevabın hasarını 1,5 kat yapar, puan değişmez', () => {
  const { room, events } = bossRoom(['crit']);
  try {
    room.current.q.category = 'Nötr';
    assert.throws(() => room.useSkill('aaa', 'guard'), /kuşanılmamış/);
    assert.deepStrictEqual(room.useSkill('aaa', 'crit'), { type: 'crit', armed: ['crit'] });
    assert.throws(() => room.useSkill('aaa', 'crit'), /kullanıldı/);
    const res = room.answer('aaa', room.current.q.answer);
    const boss = events.find(([e]) => e === 'game:reveal')[1].boss;
    assert.strictEqual(boss.damage, Math.round(res.points * 1.5));
    assert.strictEqual(room.players.get('aaa').points, res.points);
    assert.deepStrictEqual(room.players.get('aaa').armed, {});
  } finally { room.stop(); }
});

test('Kalkan yanlış cevapta seriyi ve canı korur', () => {
  const { room, events } = bossRoom(['guard'], null, 'shadow');
  try {
    room.boss = { ...room.boss, streak: 2 };
    room.useSkill('aaa', 'guard');
    room.answer('aaa', (room.current.q.answer + 1) % room.current.q.options.length);
    const boss = events.find(([e]) => e === 'game:reveal')[1].boss;
    assert.deepStrictEqual([boss.impact, boss.streak, boss.marked, boss.hp], ['guard', 2, false, 900]);
  } finally { room.stop(); }
});

test('Delici Vuruş buz kalkanını tek doğru cevapla deler', () => {
  const { room, events } = bossRoom(['pierce'], null, 'frost');
  try {
    assert.strictEqual(room.boss.shield.active, true);
    room.useSkill('aaa', 'pierce');
    room.answer('aaa', room.current.q.answer);
    const boss = events.find(([e]) => e === 'game:reveal')[1].boss;
    assert.strictEqual(boss.impact, 'pierce');
    assert.ok(boss.hp < 900);
    assert.strictEqual(boss.shield.active, false);
  } finally { room.stop(); }
});

test('Zaman Bükücü süreyi uzatır; sınıf bonusu kendi dalında hasarı %20 artırır', () => {
  const { room, events } = bossRoom(['time'], 'nisanci');
  try {
    const before = room.current.endsAt;
    room.useSkill('aaa', 'time');
    assert.strictEqual(room.current.endsAt, before + 5000);
    room.current.q.category = 'Counter-Strike ve Valorant';
    const res = room.answer('aaa', room.current.q.answer);
    const boss = events.find(([e]) => e === 'game:reveal')[1].boss;
    assert.strictEqual(boss.damage, Math.round(res.points * 1.2));
    assert.strictEqual(boss.impact, 'empowered');
  } finally { room.stop(); }
});

test('yetenekler Boss Rush dışında kullanılamaz', () => {
  const room = new Room({ code: 'C', mode: 'solo', host: 'aaa', config: { questionMs: 100000, revealMs: 100000 }, emit() {} });
  try {
    room.join('aaa');
    room.players.get('aaa').card = { hero: { level: 9, skills: ['crit'] } };
    room.start('aaa');
    assert.throws(() => room.useSkill('aaa', 'crit'), /Şu an/);
  } finally { room.stop(); }
});
