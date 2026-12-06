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

test('dizin: yalnızca boş yeri olan, kapalı olmayan ve kendi olmadığın takımlar; arama çalışır', async () => {
  const s = await setup();
  try {
    const [a, b, c, d, seeker] = await Promise.all(['kaptan_a', 'kaptan_b', 'kaptan_c', 'kaptan_d', 'arayan'].map(s.user));
    const ta = await s.team(a, 'Retro Kurtları');
    const tb = await s.team(b, 'Espor Ekibi');
    const tc = await s.team(c, 'Kapalı Kutu');
    await s.team(d, 'Dolu Takım');
    await s.call(c, 'POST', '/api/teams/settings', { joinMode: 'closed' });
    // Dolu takım: 4 üye daha ekle
    const full = Object.values(s.srv.store.data.teams).find((t) => t.name === 'Dolu Takım');
    for (const n of ['u1', 'u2', 'u3', 'u4']) await s.call(await s.user('dolu_' + n), 'POST', '/api/teams/join', { code: full.id });

    const list = (await s.call(seeker, 'GET', '/api/teams/directory')).body;
    assert.deepStrictEqual(list.map((t) => t.name).sort(), ['Espor Ekibi', 'Retro Kurtları']);
    assert.ok(list.every((t) => t.free >= 1 && !t.requested));
    assert.strictEqual((await s.call(seeker, 'GET', '/api/teams/directory?q=retro')).body.length, 1);
    assert.strictEqual((await s.call(seeker, 'GET', '/api/teams/directory?q=yok')).body.length, 0);
    // Kendi takımını dizinde görmez
    assert.ok(!(await s.call(a, 'GET', '/api/teams/directory')).body.some((t) => t.id === ta.id));
    assert.strictEqual((await s.call(null, 'GET', '/api/teams/directory')).status, 401);
    assert.ok(tb && tc);
  } finally { s.close(); }
});

test('katılım modları: açık takıma doğrudan girilir, istekli takıma istek gider, kapalı takım reddeder', async () => {
  const s = await setup();
  try {
    const [a, b, c, p1, p2, p3] = await Promise.all(['kap_a', 'kap_b', 'kap_c', 'oyuncu1', 'oyuncu2', 'oyuncu3'].map(s.user));
    const open = await s.team(a, 'Açık Kapı');
    const req = await s.team(b, 'İstekli Takım');
    const closed = await s.team(c, 'Kapalı Takım');
    await s.call(a, 'POST', '/api/teams/settings', { joinMode: 'open', description: '  Herkes   gelsin\u0000  ' });
    await s.call(c, 'POST', '/api/teams/settings', { joinMode: 'closed' });
    assert.strictEqual((await s.call(a, 'GET', '/api/teams/mine')).body.team.description, 'Herkes gelsin');

    const joined = await s.call(p1, 'POST', `/api/teams/${open.id}/request`, {});
    assert.deepStrictEqual(joined.body, { joined: true });
    assert.strictEqual((await s.call(p1, 'GET', '/api/teams/mine')).body.team.name, 'Açık Kapı');

    const sent = await s.call(p2, 'POST', `/api/teams/${req.id}/request`, { message: 'Retro sorularda iyiyim\u0007 ' + 'x'.repeat(300) });
    assert.strictEqual(sent.body.joined, false);
    assert.strictEqual((await s.call(p2, 'POST', `/api/teams/${req.id}/request`, {})).status, 400); // tekrar istek
    assert.strictEqual((await s.call(p2, 'GET', '/api/teams/directory')).body.find((t) => t.id === req.id).requested, true);
    const mine = (await s.call(p2, 'GET', '/api/requests/mine')).body;
    assert.strictEqual(mine.requests.length, 1);
    assert.strictEqual(mine.requests[0].teamName, 'İstekli Takım');

    assert.strictEqual((await s.call(p3, 'POST', `/api/teams/${closed.id}/request`, {})).status, 400);
    assert.strictEqual((await s.call(p3, 'POST', '/api/teams/YOKTUR/request', {})).status, 400);
    assert.strictEqual((await s.call(p1, 'POST', `/api/teams/${req.id}/request`, {})).status, 400); // zaten takımda

    // Kaptan isteği görür: oyuncu bilgisi ve (kırpılmış, temiz) not ile
    const view = (await s.call(b, 'GET', '/api/teams/mine')).body.team;
    assert.strictEqual(view.requests.length, 1);
    assert.strictEqual(view.requests[0].username, 'oyuncu2');
    assert.strictEqual(view.requests[0].elo, 1000);
    assert.strictEqual(view.requests[0].message.length, 100);
    assert.ok(view.requests[0].message.startsWith('Retro sorularda iyiyim'));
    // Kaptan olmayan istekleri görmez
    assert.deepStrictEqual((await s.call(p1, 'GET', '/api/teams/mine')).body.team.requests, []);
  } finally { s.close(); }
});

test('istek kabul/red: yalnızca kaptan, kabulde diğer istekler kapanır, dolu takıma girilmez', async () => {
  const s = await setup();
  try {
    const [a, b, p] = await Promise.all(['kap_a', 'kap_b', 'aday'].map(s.user));
    const ta = await s.team(a, 'Takım A');
    const tb = await s.team(b, 'Takım B');
    await s.call(p, 'POST', `/api/teams/${ta.id}/request`, {});
    await s.call(p, 'POST', `/api/teams/${tb.id}/request`, {});
    const reqA = (await s.call(a, 'GET', '/api/teams/mine')).body.team.requests[0];
    assert.strictEqual((await s.call(p, 'POST', `/api/requests/${reqA.id}/accept`)).status, 400); // aday kendi isteğini kabul edemez
    assert.strictEqual((await s.call(b, 'POST', `/api/requests/${reqA.id}/accept`)).status, 400); // başka takımın kaptanı
    const ok = await s.call(a, 'POST', `/api/requests/${reqA.id}/accept`);
    assert.strictEqual(ok.status, 200);
    assert.strictEqual(ok.body.team.size, 2);
    // Diğer takıma giden istek kapandı
    assert.deepStrictEqual((await s.call(b, 'GET', '/api/teams/mine')).body.team.requests, []);
    assert.strictEqual((await s.call(p, 'GET', '/api/requests/mine')).body.requests.length, 0);

    // Reddetme ve 3 istek sınırı
    const q = await s.user('aday2');
    const extra = [];
    for (const n of ['x1', 'x2', 'x3']) extra.push(await s.team(await s.user('kap_' + n), 'Takım ' + n.toUpperCase()));
    for (const t of extra.slice(0, 3)) assert.strictEqual((await s.call(q, 'POST', `/api/teams/${t.id}/request`, {})).status, 200);
    const fourth = await s.call(q, 'POST', `/api/teams/${tb.id}/request`, {});
    assert.strictEqual(fourth.status, 400);
    assert.match(fourth.body.error, /en fazla 3/);
    const owner1 = Object.values(s.srv.store.data.teams).find((t) => t.id === extra[0].id).owner;
    const r1 = s.srv.store.data.teamRequests.find((r) => r.teamId === extra[0].id && r.status === 'pending');
    const ownerToken = (await s.call(null, 'POST', '/api/login', { username: owner1, password: 'gizli123' })).body.token;
    assert.strictEqual((await s.call(ownerToken, 'POST', `/api/requests/${r1.id}/decline`)).status, 200);
    assert.strictEqual((await s.call(q, 'GET', '/api/requests/mine')).body.requests.length, 2);
    assert.strictEqual((await s.call(q, 'POST', `/api/requests/${r1.id}/cancel`)).status, 400); // zaten kapandı
    // Oyuncu kendi isteğini geri çekebilir
    const r2 = s.srv.store.data.teamRequests.find((r) => r.teamId === extra[1].id && r.status === 'pending');
    assert.strictEqual((await s.call(q, 'POST', `/api/requests/${r2.id}/cancel`)).status, 200);

    // Dolu takıma kabul edilemez
    const full = await s.team(await s.user('kap_dolu'), 'Doluluk');
    const late = await s.user('gec_kalan');
    await s.call(late, 'POST', `/api/teams/${full.id}/request`, {});
    for (const n of ['d1', 'd2', 'd3', 'd4']) await s.call(await s.user('uye_' + n), 'POST', '/api/teams/join', { code: full.id });
    const lateReq = s.srv.store.data.teamRequests.find((r) => r.username === 'gec_kalan' && r.status === 'pending');
    const fullOwner = (await s.call(null, 'POST', '/api/login', { username: 'kap_dolu', password: 'gizli123' })).body.token;
    const refused = await s.call(fullOwner, 'POST', `/api/requests/${lateReq.id}/accept`);
    assert.strictEqual(refused.status, 400);
    assert.match(refused.body.error, /boş yer/);
  } finally { s.close(); }
});

test('davet: kaptan kullanıcı adıyla davet eder, oyuncu kabul/red eder, kaptan geri çeker', async () => {
  const s = await setup();
  try {
    const [a, p, q, member] = await Promise.all(['kaptan', 'davetli', 'davetli2', 'zaten_uye'].map(s.user));
    const t = await s.team(a, 'Davet Takımı');
    await s.team(member, 'Başka Takım');
    assert.strictEqual((await s.call(a, 'POST', '/api/teams/invite', { username: 'yok_boyle' })).status, 400);
    assert.strictEqual((await s.call(a, 'POST', '/api/teams/invite', { username: 'zaten_uye' })).status, 400);
    assert.strictEqual((await s.call(p, 'POST', '/api/teams/invite', { username: 'davetli2' })).status, 400); // kaptan değil

    const sent = await s.call(a, 'POST', '/api/teams/invite', { username: 'Davetli' }); // büyük/küçük harf farketmez
    assert.strictEqual(sent.status, 200, JSON.stringify(sent.body));
    assert.strictEqual(sent.body.team.invites.length, 1);
    assert.strictEqual((await s.call(a, 'POST', '/api/teams/invite', { username: 'davetli' })).status, 400); // zaten davetli
    await s.call(a, 'POST', '/api/teams/invite', { username: 'davetli2' });

    const mine = (await s.call(p, 'GET', '/api/requests/mine')).body;
    assert.strictEqual(mine.invites.length, 1);
    assert.strictEqual(mine.invites[0].teamName, 'Davet Takımı');
    const inviteId = mine.invites[0].id;
    assert.strictEqual((await s.call(q, 'POST', `/api/requests/${inviteId}/accept`)).status, 400); // başkasının daveti
    assert.strictEqual((await s.call(a, 'POST', `/api/requests/${inviteId}/accept`)).status, 400); // kaptan kendi davetini kabul edemez
    const accepted = await s.call(p, 'POST', `/api/requests/${inviteId}/accept`);
    assert.strictEqual(accepted.status, 200);
    assert.strictEqual(accepted.body.team.id, t.id);
    assert.strictEqual(accepted.body.team.size, 2);

    // davetli2: reddeder
    const inv2 = (await s.call(q, 'GET', '/api/requests/mine')).body.invites[0];
    assert.strictEqual((await s.call(q, 'POST', `/api/requests/${inv2.id}/decline`)).status, 200);
    // kaptan başka bir daveti geri çeker
    await s.call(a, 'POST', '/api/teams/invite', { username: 'davetli2' });
    const inv3 = (await s.call(a, 'GET', '/api/teams/mine')).body.team.invites[0];
    assert.strictEqual((await s.call(a, 'POST', `/api/requests/${inv3.id}/cancel`)).status, 200);
    assert.strictEqual((await s.call(q, 'GET', '/api/requests/mine')).body.invites.length, 0);
  } finally { s.close(); }
});

test('ayarlar, üye çıkarma ve kaptan devri: yalnızca kaptan; planlı düellodaki üye çıkarılamaz', async () => {
  const s = await setup();
  try {
    const [a, b, c] = await Promise.all(['kaptan', 'uye_b', 'uye_c'].map(s.user));
    const t = await s.team(a, 'Yönetim Takımı');
    await s.call(b, 'POST', '/api/teams/join', { code: t.id });
    await s.call(c, 'POST', '/api/teams/join', { code: t.id });
    assert.strictEqual((await s.call(b, 'POST', '/api/teams/settings', { joinMode: 'open' })).status, 400);
    assert.strictEqual((await s.call(a, 'POST', '/api/teams/settings', { joinMode: 'herkes' })).status, 400);
    assert.strictEqual((await s.call(b, 'POST', '/api/teams/kick', { username: 'uye_c' })).status, 400);
    assert.strictEqual((await s.call(a, 'POST', '/api/teams/kick', { username: 'kaptan' })).status, 400);
    assert.strictEqual((await s.call(a, 'POST', '/api/teams/kick', { username: 'yabanci' })).status, 400);
    const kicked = await s.call(a, 'POST', '/api/teams/kick', { username: 'uye_c' });
    assert.strictEqual(kicked.body.team.size, 2);
    assert.strictEqual((await s.call(c, 'GET', '/api/teams/mine')).body.team, null);
    // Çıkarılan oyuncu tekrar istek gönderebilir (engel yok)
    assert.strictEqual((await s.call(c, 'POST', `/api/teams/${t.id}/request`, {})).status, 200);

    // Planlı düellodaki üye çıkarılamaz
    const rivalOwner = await s.user('rakip_kaptan');
    const rival = await s.team(rivalOwner, 'Rakipler');
    await s.call(await s.user('rakip_uye'), 'POST', '/api/teams/join', { code: rival.id });
    const duel = (await s.call(a, 'POST', '/api/duels', { opponentCode: rival.id })).body.duels[0];
    await s.call(rivalOwner, 'POST', `/api/duels/${duel.id}/accept`);
    const blocked = await s.call(a, 'POST', '/api/teams/kick', { username: 'uye_b' });
    assert.strictEqual(blocked.status, 400);
    assert.match(blocked.body.error, /düello/);

    // Kaptan devri
    assert.strictEqual((await s.call(a, 'POST', '/api/teams/transfer', { username: 'yabanci' })).status, 400);
    const moved = await s.call(a, 'POST', '/api/teams/transfer', { username: 'uye_b' });
    assert.strictEqual(moved.body.team.isOwner, false);
    assert.strictEqual((await s.call(b, 'GET', '/api/teams/mine')).body.team.isOwner, true);
    assert.strictEqual((await s.call(a, 'POST', '/api/teams/settings', { joinMode: 'open' })).status, 400); // eski kaptan yetkisiz
  } finally { s.close(); }
});

test('takım dağılınca bekleyen istek ve davetler kapanır', async () => {
  const s = await setup();
  try {
    const [a, p, q] = await Promise.all(['yalniz_kaptan', 'bekleyen', 'davetli'].map(s.user));
    const t = await s.team(a, 'Kısa Ömür');
    await s.call(p, 'POST', `/api/teams/${t.id}/request`, {});
    await s.call(a, 'POST', '/api/teams/invite', { username: 'davetli' });
    assert.strictEqual((await s.call(a, 'POST', '/api/teams/leave')).status, 200);
    assert.deepStrictEqual((await s.call(p, 'GET', '/api/requests/mine')).body, { requests: [], invites: [] });
    assert.deepStrictEqual((await s.call(q, 'GET', '/api/requests/mine')).body, { requests: [], invites: [] });
  } finally { s.close(); }
});
