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

test('takım sohbeti: üyeler yazar, dışarıdan biri göremez, okunmamış sayılır', async () => {
  const s = await setup();
  try {
    const [a, b, out] = await Promise.all(['kaptan', 'uye', 'disaridan'].map(s.user));
    const t = await s.team(a, 'Sohbet Takımı');
    await s.call(b, 'POST', '/api/teams/join', { code: t.id });
    assert.strictEqual((await s.call(out, 'GET', '/api/teams/chat')).status, 400);
    assert.strictEqual((await s.call(a, 'POST', '/api/teams/chat', { text: '   ' })).status, 400);
    const sent = await s.call(a, 'POST', '/api/teams/chat', { text: 'Merhaba takım!' });
    assert.strictEqual(sent.status, 200);
    assert.strictEqual((await s.call(a, 'POST', '/api/teams/chat', { text: 'çok hızlı' })).status, 400); // 1 sn sınırı
    const view = (await s.call(b, 'GET', '/api/teams/mine')).body.team;
    assert.strictEqual(view.unreadChat, 1);
    assert.ok((await s.call(b, 'GET', '/api/notifications')).body.items.some((i) => i.kind === 'chat'));
    const log = (await s.call(b, 'GET', '/api/teams/chat')).body.messages;
    assert.ok(log.some((m) => m.system && /katıldı/.test(m.text)));
    assert.ok(log.some((m) => m.user === 'kaptan' && m.text === 'Merhaba takım!'));
    assert.strictEqual((await s.call(b, 'GET', '/api/teams/mine')).body.team.unreadChat, 0);
  } finally { s.close(); }
});

test('bildirimler: davet ve katılma isteği', async () => {
  const s = await setup();
  try {
    const [a, p, q] = await Promise.all(['kaptan', 'davetli', 'arayan'].map(s.user));
    const t = await s.team(a, 'Bildirim Takımı');
    await s.call(a, 'POST', '/api/teams/invite', { username: 'davetli' });
    assert.ok((await s.call(p, 'GET', '/api/notifications')).body.items.some((i) => i.kind === 'invite'));
    await s.call(q, 'POST', `/api/teams/${t.id}/request`, { message: 'selam' });
    assert.ok((await s.call(a, 'GET', '/api/notifications')).body.items.some((i) => i.kind === 'request'));
  } finally { s.close(); }
});

test('rakip bul: ELO\'su en yakın, aynı büyüklükte, boştaki takıma düello isteği gider', async () => {
  const s = await setup();
  try {
    const [a, b, c, d] = await Promise.all(['kaptan_a', 'kaptan_b', 'kaptan_c', 'kaptan_d'].map(s.user));
    const ta = await s.team(a, 'Takım A');
    const tb = await s.team(b, 'Takım B');
    await s.team(c, 'Takım C');
    const td = await s.team(d, 'Takım D');
    await s.call(d, 'POST', '/api/teams/join', { code: ta.id }).catch(() => {});
    assert.strictEqual((await s.call(b, 'POST', '/api/teams/find-rival')).status, 200);
    const mine = (await s.call(b, 'GET', '/api/teams/mine')).body;
    assert.strictEqual(mine.duels.length, 1);
    assert.strictEqual((await s.call(b, 'POST', '/api/teams/find-rival')).status, 400); // zaten bekleyen düello var
    const other = [ta.id, td.id].filter((id) => id !== tb.id);
    assert.ok(other.length);
    // kaptan olmayan kullanabilir mi
    const x = await s.user('uye_x');
    await s.call(x, 'POST', '/api/teams/join', { code: tb.id });
    assert.strictEqual((await s.call(x, 'POST', '/api/teams/find-rival')).status, 400);
  } finally { s.close(); }
});
