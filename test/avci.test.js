'use strict';
// Gölge Avcısı (3D RPG): sorular sunucudan gelir, doğru cevap istemciye gitmez, XP sunucuda verilir;
// sayfa ve modüller yayınlanır, ana menüde giriş vardır, oyun verisi kendi içinde tutarlıdır.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createApp } = require('../src/app');
const avci = require('../src/avci');
const xp = require('../src/xp');

const T0 = Date.UTC(2026, 11, 19, 9);

test('soru doğru cevabı içermez, cevap bir kez ve sunucuda kontrol edilir', () => {
  const q = avci.ask('savas', T0);
  assert.ok(q.id && q.text && q.options.length >= 2);
  assert.ok(!('answer' in q), 'doğru cevap istemciye gitmemeli');
  const right = avci._pending.get(q.id).answer;
  assert.deepStrictEqual(avci.check(q.id, right, T0 + 1000), { correct: true, answer: right });
  assert.throws(() => avci.check(q.id, right, T0 + 2000), /bulunamadı/, 'aynı soru ikinci kez cevaplanamaz');
  const q2 = avci.ask('boss', T0);
  const wrong = (avci._pending.get(q2.id).answer + 1) % q2.options.length;
  assert.strictEqual(avci.check(q2.id, wrong, T0).correct, false);
  const q3 = avci.ask('genel', T0);
  assert.strictEqual(avci.check(q3.id, avci._pending.get(q3.id).answer, T0 + 10 * 60 * 1000).correct, false, 'süresi geçen cevap sayılmaz');
  assert.ok(avci.poolFor('boss').every((c) => /Boss|Efsanevi|Uzman/.test(c)));
  assert.ok(avci.poolFor('uydurma').length > 10, 'bilinmeyen tema tüm kategorilere düşer');
});

test('görev ve bilgi taşı XP\'si bir kez, kimlikler sunucuda doğrulanır', () => {
  const u = { username: 'a', platform: { xp: 0 } };
  assert.strictEqual(xp.avci(u, { event: 'quest', id: 'kurtlar' }, T0).xp, 60);
  assert.strictEqual(xp.avci(u, { event: 'quest', id: 'kurtlar' }, T0), null);
  assert.strictEqual(xp.avci(u, { event: 'stone', id: 'tas3' }, T0).xp, 20);
  assert.throws(() => xp.avci(u, { event: 'quest', id: '__proto__' }, T0), /Geçersiz görev/);
  assert.throws(() => xp.avci(u, { event: 'stone', id: 'tas9' }, T0), /Geçersiz bilgi taşı/);
  assert.throws(() => xp.avci(u, { event: 'xp', amount: 9999 }, T0), /Geçersiz olay/);
});

test('HTTP: soru, cevap ve XP uçları; sayfa ve ana menü girişi', async () => {
  const clock = { t: T0 };
  const srv = createApp({ now: () => clock.t });
  await new Promise((r) => srv.server.listen(0, r));
  const url = `http://localhost:${srv.server.address().port}`;
  const call = async (token, method, p, body) => {
    const res = await fetch(url + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json() };
  };
  try {
    // Giriş yapmadan da oynanır, XP verilmez
    const q = (await call(null, 'GET', '/api/avci/soru?tema=savas')).body;
    assert.ok(q.id && !('answer' in q));
    const anon = await call(null, 'POST', '/api/avci/cevap', { id: q.id, choice: 0 });
    assert.strictEqual(anon.status, 200); assert.strictEqual(anon.body.xpGrant, null);
    assert.strictEqual((await call(null, 'POST', '/api/avci/cevap', { id: q.id, choice: 0 })).status, 400);
    // Giriş yapan oyuncu doğru cevapta XP alır
    const token = (await call(null, 'POST', '/api/register', { username: 'avci1', password: 'gizli123' })).body.token;
    const q2 = (await call(token, 'GET', '/api/avci/soru')).body;
    const right = avci._pending.get(q2.id).answer;
    const ok = await call(token, 'POST', '/api/avci/cevap', { id: q2.id, choice: right });
    assert.strictEqual(ok.body.correct, true); assert.strictEqual(ok.body.xpGrant.xp, 5);
    const quest = await call(token, 'POST', '/api/xp/avci', { event: 'quest', id: 'albasti' });
    assert.strictEqual(quest.body.xpGrant.xp, 200);
    assert.strictEqual((await call(token, 'POST', '/api/xp/avci', { event: 'quest', id: 'albasti' })).body.xpGrant, null);
    assert.strictEqual((await call(null, 'POST', '/api/xp/avci', { event: 'quest', id: 'kurtlar' })).status, 401);
    // Sayfa, modüller, Three.js ve menü
    const page = await fetch(url + '/avci.html'); assert.strictEqual(page.status, 200);
    assert.match(await page.text(), /type="module" src="avci\/avci\.js/);
    for (const f of ['/avci/avci.js', '/avci/avci-data.js', '/avci/avci-world.js', '/avci/avci-models.js', '/avci/avci.css', '/vendor/three-0.187.0.min.mjs', '/vendor/THREE-LICENSE.txt']) {
      const r = await fetch(url + f); assert.strictEqual(r.status, 200, f); await r.arrayBuffer();
    }
    const index = await (await fetch(url + '/')).text();
    assert.strictEqual((index.match(/data-avci-mode onclick="location\.href='\/avci-forge\.html'"/g) || []).length, 2, 'masaüstü ve mobil menüde giriş');
  } finally {
    srv.server.closeAllConnections?.();
    await new Promise((r) => srv.server.close(r));
    srv.io?.close?.();
  }
});

test('oyun verisi tutarlı: görevler, konuşmalar, düşmanlar ve sunucu kimlikleri', async () => {
  const D = await import(pathToFileURL(path.join(__dirname, '..', 'public', 'avci', 'avci-data.js')).href);
  assert.deepStrictEqual(Object.keys(D.QUESTS).sort(), Object.keys(avci.QUESTS).sort(), 'görev kimlikleri sunucuyla aynı');
  assert.deepStrictEqual(D.STONES.map((s) => s.id).sort(), [...avci.STONES].sort(), 'bilgi taşları sunucuyla aynı');
  for (const sp of D.SPAWNS) assert.ok(D.ENEMY_TYPES[sp.type], `${sp.id} türü yok`);
  const npcIds = new Set(D.NPCS.map((n) => n.id));
  const events = new Set();
  for (const [id, nodes] of Object.entries(D.DIALOG)) {
    for (const n of nodes) {
      assert.ok(n.who && n.text, `${id} düğümü eksik`);
      if (n.event) events.add(n.event);
      if (n.start) assert.ok(D.QUESTS[n.start], `${id} olmayan görevi başlatıyor`);
      for (const o of n.options || []) {
        if (o.next) assert.ok(D.DIALOG[o.next], `${id} → ${o.next} yok`);
        if (o.start) assert.ok(D.QUESTS[o.start], `${id} olmayan görevi başlatıyor`);
        if (o.ask) { assert.ok(D.DIALOG[o.ask.ok] && D.DIALOG[o.ask.fail], `${id} soru dalları eksik`); assert.ok(Object.hasOwn(avci.THEMES, o.ask.theme), `${id} tema`); }
      }
    }
  }
  for (const c of D.CLUES) events.add(c.event);
  const killable = new Set(Object.keys(D.ENEMY_TYPES).map((t) => 'kill:' + t));
  for (const [id, q] of Object.entries(D.QUESTS)) {
    for (const st of q.steps) {
      const ok = events.has(st.on) || killable.has(st.on) || st.on === 'enter:harabe';
      assert.ok(ok, `${id}: "${st.on}" olayını tetikleyen bir şey yok`);
      assert.ok(D.PLACES[st.at] || npcIds.has(st.at), `${id}: işaret yeri ${st.at} yok`);
    }
  }
  // Her kişinin her durumda açtığı konuşma var
  const S = { quests: {}, flags: {}, dead: [] };
  for (const n of D.NPCS) { const d = D.dialogFor(n.id, S); if (d) assert.ok(D.DIALOG[d], `${n.id} → ${d}`); }
  for (const s of D.STONES) assert.ok(Object.hasOwn(avci.THEMES, s.theme));
});
