'use strict';
// Görsel sorular: "Bu ekran görüntüsü hangi oyuna ait?" ve "Bu kapak görseli hangi oyuna ait?".
// Görseller depoya kopyalanmaz; Steam'in herkese açık mağaza verisinden (appdetails) çalışma zamanında alınır
// ve Steam'in kendi CDN adresinden gösterilir. Oyun adı da aynı kayıttan geldiği için görsel ile cevap hep tutarlıdır.
// Ağa ulaşılamazsa ya da kayıt bozuksa o oyun sessizce atlanır; yeterli oyun yoksa görsel kategoriler hiç görünmez.
const fs = require('fs');
const path = require('path');

// [Steam uygulama no, grup]. Grup, yanıltıcı şıkları benzer türden seçmek içindir.
const GAMES = [
  [70, 'fps'], [220, 'fps'], [730, 'fps'], [550, 'fps'], [782330, 'fps'], [1172470, 'fps'], [578080, 'fps'], [2050650, 'korku'],
  [400, 'bulmaca'], [620, 'bulmaca'], [1426210, 'bulmaca'],
  [489830, 'rpg'], [292030, 'rpg'], [1091500, 'rpg'], [1245620, 'rpg'], [374320, 'rpg'], [1086940, 'rpg'], [814380, 'rpg'], [377160, 'rpg'], [22380, 'rpg'], [2358720, 'rpg'],
  [105600, 'indie'], [413150, 'indie'], [945360, 'indie'], [1145360, 'indie'], [367520, 'indie'], [504230, 'indie'], [268910, 'indie'], [391540, 'indie'], [646570, 'indie'],
  [1174180, 'aksiyon'], [271590, 'aksiyon'], [252950, 'aksiyon'], [582010, 'aksiyon'], [230410, 'aksiyon'], [1085660, 'aksiyon'], [553850, 'aksiyon'],
  [570, 'moba'], [440, 'fps'],
  [289070, 'strateji'], [281990, 'strateji'], [261550, 'strateji'],
  [227300, 'hayatta'], [4000, 'hayatta'], [252490, 'hayatta'], [346110, 'hayatta'], [892970, 'hayatta'], [1623730, 'hayatta'], [1966720, 'korku'], [238960, 'rpg'],
];

const MAX_SHOTS = 6;
const MIN_GAMES = 12; // bundan azı varsa görsel kategoriler devreye girmez
const SHOT_CAT = 'Ekran Görüntüsünden Oyun Bul';
const COVER_CAT = 'Kapak Görselinden Oyun Bul';
const REFRESH_MS = 7 * 24 * 3600 * 1000;

let cache = { fetchedAt: 0, games: [] }; // games: [{ id, group, name, header, shots: [] }]

const cleanName = (n) => String(n || '').replace(/[®™©]/g, '').replace(/\s+/g, ' ').trim();
/** Yalnızca Steam'in kendi CDN adreslerine izin verilir. */
const safeUrl = (u) => {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && /(^|\.)steamstatic\.com$|(^|\.)steamcdn-a\.akamaihd\.net$/.test(x.hostname) ? x.toString() : null;
  } catch (_) { return null; }
};

function parseApp(id, group, body) {
  const entry = body && body[id];
  if (!entry || !entry.success || !entry.data || entry.data.type !== 'game') return null;
  const d = entry.data;
  const name = cleanName(d.name);
  const header = safeUrl(d.header_image);
  const shots = (d.screenshots || []).map((s) => safeUrl(s.path_thumbnail || s.path_full)).filter(Boolean).slice(0, MAX_SHOTS);
  if (!name || name.length > 60 || !header || !shots.length) return null;
  return { id, group, name, header, shots };
}

/** Soru satırları üretir; yeterli oyun yoksa boş döner. Satır: [soru, doğru, ...3 yanlış] + .image */
function rows(kind, rand = Math.random) {
  const games = cache.games;
  if (games.length < MIN_GAMES) return [];
  const out = [];
  for (const g of games) {
    const same = games.filter((o) => o.id !== g.id && o.group === g.group);
    const rest = games.filter((o) => o.id !== g.id && o.group !== g.group);
    const pool = [...same.sort(() => rand() - 0.5), ...rest.sort(() => rand() - 0.5)];
    const wrong = [];
    for (const o of pool) { if (wrong.length < 3 && o.name !== g.name && !wrong.includes(o.name)) wrong.push(o.name); }
    if (wrong.length < 3) continue;
    const image = kind === 'shot' ? g.shots[Math.floor(rand() * g.shots.length)] : g.header;
    out.push(Object.assign([kind === 'shot' ? 'Bu ekran görüntüsü hangi oyuna ait?' : 'Bu kapak görseli hangi oyuna ait?', g.name, ...wrong], { image }));
  }
  return out;
}

const dynamic = () => ({ [SHOT_CAT]: () => rows('shot'), [COVER_CAT]: () => rows('cover') });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchOne(id, group, fetchImpl) {
  const res = await fetchImpl(`https://store.steampowered.com/api/appdetails?appids=${id}&l=english&cc=us`, { signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'oyunbilgi-quiz' } });
  if (!res.ok) return null;
  return parseApp(id, group, await res.json());
}

/** Arka planda Steam'den oyun kayıtlarını yükler; sonuç dosyada saklanır. Tek seferde bir istek (hız sınırı için). */
function start({ dir, fetchImpl = globalThis.fetch, delayMs = 1500, log = console.log } = {}) {
  const file = dir ? path.join(dir, 'visual-cache.json') : null;
  try { if (file && fs.existsSync(file)) cache = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { /* bozuk önbellek yok sayılır */ }
  let stopped = false;
  async function refresh() {
    const games = [];
    for (const [id, group] of GAMES) {
      if (stopped) return;
      try { const g = await fetchOne(id, group, fetchImpl); if (g) games.push(g); } catch (_) { /* bu oyun atlanır */ }
      await sleep(delayMs);
    }
    if (games.length >= MIN_GAMES) {
      cache = { fetchedAt: Date.now(), games };
      try { if (file) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, JSON.stringify(cache)); } } catch (_) { /* yazılamazsa bellekte kalır */ }
      log(`Görsel sorular hazır: ${games.length} oyun`);
    } else log(`Görsel sorular için yeterli oyun alınamadı (${games.length}).`);
  }
  const stale = Date.now() - (cache.fetchedAt || 0) > REFRESH_MS;
  if (stale && typeof fetchImpl === 'function') refresh().catch(() => {});
  const timer = setInterval(() => { if (Date.now() - cache.fetchedAt > REFRESH_MS && typeof fetchImpl === 'function') refresh().catch(() => {}); }, 6 * 3600 * 1000);
  timer.unref();
  return { stop: () => { stopped = true; clearInterval(timer); } };
}

const _setCache = (c) => { cache = c; }; // testler için

module.exports = { GAMES, SHOT_CAT, COVER_CAT, MIN_GAMES, parseApp, safeUrl, rows, dynamic, start, _setCache };
