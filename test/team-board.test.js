'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../src/app');

async function setup() {
  const clock = { t: Date.parse('2026-12-07T09:00:00Z') };
  const srv = createApp({ now: () => clock.t });
  await new Promise((r) => srv.server.listen(0, r));
  const url = `http://localhost:${srv.server.address().port}`;
  const call = async (token, method, path, body) => {
    const res = await fetch(url + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  };
  const user = async (name) => (await call(null, 'POST', '/api/register', { username: name, password: 'gizli123' })).body.token;
  const team = async (token, name) => (await call(token, 'POST', '/api/teams', { name })).body.team;
  return { srv, clock, call, user, team, close: () => srv.io.close() };
}

test('takım liderlik tablosu, profil ve karşılaştırma', async () => {
  const s = await setup();
  try {
    const [a, b] = await Promise.all(['kaptan_a', 'kaptan_b'].map(s.user));
    const ta = await s.team(a, 'Alfa Takım');
    const tb = await s.team(b, 'Beta Takım');
    const board = (await s.call(null, 'GET', '/api/teams/leaderboard')).body;
    assert.strictEqual(board.length, 2); // düello oynamamış takımlar da listelenir
    assert.ok('todayAvg' in board[0] && 'weekAvg' in board[0] && !('members' in board[0]));
    const prof = await s.call(null, 'GET', `/api/teams/${ta.id}/profile`);
    assert.strictEqual(prof.status, 200);
    assert.strictEqual(prof.body.name, 'Alfa Takım');
    assert.strictEqual(prof.body.members[0].username, 'kaptan_a');
    assert.strictEqual((await s.call(null, 'GET', '/api/teams/YOKTUR/profile')).status, 400);
    const cmp = await s.call(null, 'GET', `/api/teams/compare?a=${ta.id}&b=${tb.id}`);
    assert.strictEqual(cmp.status, 200);
    assert.ok(cmp.body.metrics.length >= 5);
    assert.deepStrictEqual(cmp.body.headToHead, { a: 0, b: 0, draws: 0 });
    assert.strictEqual((await s.call(null, 'GET', `/api/teams/compare?a=${ta.id}&b=${ta.id}`)).status, 400);
  } finally { s.close(); }
});
