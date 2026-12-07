'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { Store } = require('../src/store');
const expedition = require('../src/expedition');

function match(bossId, bossDefeated = true, username = 'player') {
  return { variant: 'boss', bossId, bossDefeated, teams: [{ members: [{ username }] }] };
}

test('expedition credits prior wins, unlocks chapters in order and persists valid cosmetics', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arena-expedition-'));
  try {
    const file = join(dir, 'test.json');
    const store = new Store(file);
    const user = store.data.users.player = { username: 'player', stats: { elo: 1200, points: 524 } };
    store.data.matches.push(match('shadow'), match('flame', true, 'someoneElse'), match('frost', false));
    const initial = expedition.snapshot(store, user);
    assert.deepEqual(initial.chapters.map(chapter => chapter.status), ['active', 'locked', 'locked']);
    assert.deepEqual(initial.chapters.map(chapter => chapter.victories), [0, 0, 1]);
    assert.throws(() => expedition.save(store, user, 'shadow'), /henüz kazanılmadı/);
    assert.equal(expedition.record(store, user, match('flame', false)), undefined);
    assert.deepEqual(expedition.record(store, user, match('flame')), { firstVictory: true, rewards: ['Kor Muhafızı'] });
    assert.deepEqual(expedition.record(store, user, match('frost')), { firstVictory: true, rewards: ['Kristal Kıran', 'Şafak Getiren'] });
    assert.deepEqual(expedition.record(store, user, match('shadow')), { firstVictory: false, rewards: [] });
    expedition.save(store, user, 'shadow');
    store.data.matches = [];
    store.save();
    const reloaded = new Store(file);
    const snapshot = expedition.snapshot(reloaded, reloaded.data.users.player);
    assert.equal(snapshot.complete, 3);
    assert.equal(snapshot.equipped.title, 'Şafak Getiren');
    assert.deepEqual(snapshot.chapters.map(chapter => chapter.victories), [1, 1, 2]);
    assert.deepEqual(reloaded.data.users.player.stats, { elo: 1200, points: 524 });
    assert.equal(expedition.save(reloaded, reloaded.data.users.player, null).equipped, null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
