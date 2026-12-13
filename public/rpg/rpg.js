// Gezilebilir 2D RPG prototipi: bir oda + bahçe, bir NPC, bir soru savaşı.
// Bağımlılık yok: Canvas 2D, piksel çizimler koddan üretilir. Sanal çözünürlük 320×240,
// tuval tam sayı katıyla büyütülür; yazılar gerçek çözünürlükte çizildiği için keskin kalır.
// Bu sayfa yalnızca bir denemedir: sorular yerel, ödül sunucuya gitmez.
import { TILE, MAP, SOLID, START, ENTITIES, DIALOG, BATTLES, ITEMS, PLAYER } from './rpg-data.js';

// Sanal ekran boyutu (VW×VH) ekranın şekline göre değişir: masaüstünde ~320×240,
// telefonda dikeyde ~190 genişlik (yaklaşık 12 döşeme) ve ekranın tamamı.
let VW = 320, VH = 240;
const SAVE_KEY = 'oyunbilgi-rpg-prototip';
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = document.getElementById('rpg');
const ctx = canvas.getContext('2d');
const live = document.getElementById('live');
const FONT = '"Courier New", ui-monospace, monospace';
let S = 3;

/* ---------------- Ekran boyutu ---------------- */
function resize() {
  const el = canvas.parentElement, cs = getComputedStyle(el);
  const w = Math.max(160, el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
  const h = Math.max(160, el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom));
  // Küçük ekranda yakınlaştır: kısa kenarda ~190 sanal piksel görünsün. Büyük ekranda 320×240'ı sığdır.
  const unit = Math.min(w, h) < 640 ? Math.min(w, h) / 190 : Math.min(w / 320, h / 240);
  VW = Math.min(w / unit, 480); VH = Math.min(h / unit, 360);
  const dpr = Math.min(devicePixelRatio || 1, 3);
  S = Math.max(1, Math.round(unit * dpr));
  canvas.width = Math.round(VW * S); canvas.height = Math.round(VH * S);
  canvas.style.width = Math.round(VW * unit) + 'px';
  canvas.style.height = Math.round(VH * unit) + 'px';
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 200));
if (window.ResizeObserver) new ResizeObserver(() => resize()).observe(canvas.parentElement);
resize();

/* ---------------- Piksel çizimler ---------------- */
const PAL = {
  k: '#1a1423', s: '#f2c79b', h: '#6b3f22', e: '#1a1423', b: '#3d7bd9', c: '#2f9e8f', p: '#3b3355', w: '#ffffff',
  o: '#8a5a33', O: '#c58b52', y: '#ffc93c', t: '#efd9b4', l: '#d9b98a', g: '#58b04a', G: '#2f7a37', L: '#c9e8a0', r: '#e0566b',
};
function sprite(rows) {
  const w = Math.max(...rows.map((r) => r.length)), c = document.createElement('canvas');
  c.width = w; c.height = rows.length;
  const g = c.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) { g.fillStyle = PAL[ch]; g.fillRect(x, y, 1, 1); } }));
  return c;
}
const mirror = (half) => half.map((r) => r + [...r].reverse().join(''));

const HERO_BODY = ['..kbbbbbbk..', '.kccbbbbcck.', '.ksccccccsk.', '.kkcccccckk.', '..kcccccck..', '..kppppppk..'];
const LEGS = [['..kppkkppk..', '..kpk..kpk..', '..kkk..kkk..'], ['...kpkkpk...', '...kpkkpk...', '...kkkkkk...']];
const HEADS = {
  down: ['....kkkk....', '...khhhhk...', '..khhhhhhk..', '..khsssshk..', '..ksessesk..', '..kssssssk..', '...kssssk...'],
  up: ['....kkkk....', '...khhhhk...', '..khhhhhhk..', '..khhhhhhk..', '..khhhhhhk..', '..khhhhhhk..', '...khhhhk...'],
  side: ['....kkkk....', '...khhhhk...', '..khhhhhhk..', '..khhsssskk.', '..khhssesk..', '..khssssssk.', '...kssssk...'],
};
const HERO = {};
for (const dir of ['down', 'up', 'side']) HERO[dir] = LEGS.map((legs) => sprite([...HEADS[dir], ...HERO_BODY, ...legs]));

const OWL = sprite(mirror([
  '.kk....', '.kok...', '.kookkk', 'koooooo', 'kowwwoo', 'kowwewo', 'koowwwo', 'koooooy',
  'kootttt', 'kottttt', 'kottltt', 'kottttt', '.kootll', '.kooooo', '..kyykk', '..kk...',
]));
const FROG = sprite(mirror([
  '.kkk....', 'kgggk...', 'kgwekkkk', 'kgwwgggg', 'kggggggg', 'kggggggg', 'kGkkkkkk',
  'kggggggg', '.kgLLLLL', '.kgLLLLL', 'kggLLLLL', 'kGkgLLLL', '.kkkkkkk',
]));
const SIGN = sprite(['.kkkkkkkkkkkk.', 'kOOOOOOOOOOOOk', 'kOllllllllllOk', 'kOOOOOOOOOOOOk', 'kOllllllllllOk', 'kOOOOOOOOOOOOk', '.kkkkkkkkkkkk.', '......ko......', '......ko......', '......ko......', '.....kook.....']);

/* ---------------- Döşemeler (16×16, kodla çizilir) ---------------- */
const TILES = {};
function tile(key, draw) { const c = document.createElement('canvas'); c.width = c.height = TILE; draw(c.getContext('2d')); TILES[key] = c; }
const R = (g, col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
tile('.', (g) => { R(g, '#7a5236', 0, 0, 16, 16); R(g, '#6a4630', 0, 7, 16, 1); R(g, '#6a4630', 0, 15, 16, 1); R(g, '#6a4630', 9, 0, 1, 7); R(g, '#6a4630', 3, 8, 1, 7); R(g, '#86603f', 1, 2, 5, 1); });
tile('r', (g) => { R(g, '#8c2d3f', 0, 0, 16, 16); R(g, '#b8485a', 0, 3, 16, 1); R(g, '#b8485a', 0, 12, 16, 1); R(g, '#e9b44c', 7, 7, 2, 2); });
tile('#', (g) => { R(g, '#3a3150', 0, 0, 16, 16); R(g, '#4a4066', 0, 0, 16, 3); for (let y = 4; y < 16; y += 4) R(g, '#2c2540', 0, y, 16, 1); R(g, '#2c2540', 7, 4, 1, 4); R(g, '#2c2540', 3, 8, 1, 4); R(g, '#2c2540', 11, 12, 1, 4); });
tile('B', (g) => {
  R(g, '#4a2f1d', 0, 0, 16, 16); R(g, '#2b1a10', 1, 1, 14, 6); R(g, '#2b1a10', 1, 9, 14, 6);
  const cols = ['#d94f4f', '#3d7bd9', '#e9b44c', '#58b04a', '#9b59d0', '#e07b39'];
  for (let i = 0; i < 6; i++) { R(g, cols[i], 1 + i * 2 + (i > 2 ? 1 : 0), 2 + (i % 2), 2, 5 - (i % 2)); R(g, cols[5 - i], 2 + i * 2, 10 + (i % 3 === 0 ? 1 : 0), 2, 5 - (i % 3 === 0 ? 1 : 0)); }
});
tile('T', (g) => { R(g, '#7a5236', 0, 0, 16, 16); R(g, '#a87545', 0, 1, 16, 11); R(g, '#c89462', 1, 2, 14, 2); R(g, '#5a3a22', 0, 12, 16, 2); R(g, '#efe6cf', 4, 5, 6, 4); R(g, '#1a1423', 5, 6, 4, 1); });
tile(',', (g) => { R(g, '#4f9a45', 0, 0, 16, 16); R(g, '#5fae52', 3, 4, 1, 2); R(g, '#5fae52', 11, 9, 1, 2); R(g, '#438a3b', 7, 12, 1, 2); R(g, '#438a3b', 13, 2, 1, 2); });
tile('v', (g) => { R(g, '#3f8a3a', 0, 0, 16, 16); for (let x = 0; x < 16; x += 3) { R(g, '#2f6e2e', x, 6 + (x % 2) * 4, 1, 6); R(g, '#6cc25a', x + 1, 3 + (x % 2) * 5, 1, 5); } });
tile('f', (g) => { g.drawImage(TILES[','], 0, 0); R(g, '#ffd23f', 4, 5, 2, 2); R(g, '#ff7aa8', 10, 9, 2, 2); R(g, '#fff', 7, 3, 2, 2); });
tile('~', (g) => { R(g, '#2b6cb0', 0, 0, 16, 16); R(g, '#4a90d9', 2, 4, 5, 1); R(g, '#4a90d9', 9, 10, 5, 1); });
tile('t', (g) => { R(g, '#4f9a45', 0, 0, 16, 16); R(g, '#5a3a22', 7, 10, 3, 6); R(g, '#24602a', 1, 1, 14, 11); R(g, '#2f7a37', 3, 2, 9, 6); R(g, '#3f9447', 5, 3, 3, 2); });
tile('=', (g) => { R(g, '#8f8a7e', 0, 0, 16, 16); R(g, '#a8a394', 1, 1, 6, 6); R(g, '#a8a394', 9, 2, 6, 5); R(g, '#a8a394', 2, 9, 5, 6); R(g, '#a8a394', 9, 9, 6, 6); });

/* ---------------- Girdi: klavye + dokunmatik ---------------- */
const held = new Set(), pressed = new Set();
const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', KeyZ: 'ok', Enter: 'ok', Space: 'ok', KeyX: 'back', Escape: 'back', ShiftLeft: 'back', ShiftRight: 'back' };
addEventListener('keydown', (e) => { const k = KEYMAP[e.code]; if (!k) return; e.preventDefault(); if (!held.has(k)) pressed.add(k); held.add(k); });
addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) held.delete(k); });
addEventListener('blur', () => held.clear());
for (const btn of document.querySelectorAll('[data-key]')) {
  const k = btn.dataset.key;
  const down = (e) => { e.preventDefault(); btn.setPointerCapture?.(e.pointerId); if (!held.has(k)) pressed.add(k); held.add(k); btn.classList.add('on'); };
  const up = () => { held.delete(k); btn.classList.remove('on'); };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('lostpointercapture', up);
}
const hit = (k) => pressed.has(k);
// Tuvale dokunma: menü düğmeleri ve şıklar her karede "zones" listesine yazılır.
let zones = [];
canvas.addEventListener('pointerdown', (e) => {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * VW / r.width, y = (e.clientY - r.top) * VH / r.height;
  for (const z of zones) if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) { z.fn(); return; }
  if (game.mode !== 'world') pressed.add('ok');
});

/* ---------------- Oyun durumu ---------------- */
const fresh = () => ({
  x: START.x * TILE, y: START.y * TILE, dir: START.dir, hp: PLAYER.hp, maxHp: PLAYER.hp, lv: PLAYER.lv, xp: 0, gold: 0,
  flags: {}, items: ITEMS.map((i) => ({ ...i })),
});
function load() { try { const d = JSON.parse(localStorage.getItem(SAVE_KEY)); if (d && typeof d.x === 'number') return { ...fresh(), ...d }; } catch { /* bozuk kayıt: baştan başla */ } return fresh(); }
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(P)); } catch { /* gizli sekme vb. */ } }

let P = load();
const game = { mode: 'world', t: 0, fade: 1, fadeTo: 0, after: null, step: 0 };
const say = (msg) => { live.textContent = msg; };

/* ---------------- Harita ve çarpışma ---------------- */
const MW = MAP[0].length, MH = MAP.length;
const tileAt = (tx, ty) => (tx < 0 || ty < 0 || tx >= MW || ty >= MH ? '#' : MAP[ty][tx]);
const entities = () => ENTITIES.filter((e) => !(e.kind === 'frog' && P.flags.kurbaga === 'yenildi'));
function blocked(px, py) {
  // Oyuncunun ayak kutusu (12×7) ile döşeme ve kişilere çarpma
  const box = { x: px + 2, y: py + 9, w: 12, h: 7 };
  for (const [cx, cy] of [[box.x, box.y], [box.x + box.w - 1, box.y], [box.x, box.y + box.h - 1], [box.x + box.w - 1, box.y + box.h - 1]]) {
    if (SOLID.has(tileAt(Math.floor(cx / TILE), Math.floor(cy / TILE)))) return true;
  }
  for (const e of entities()) {
    if (!e.solid) continue;
    const ex = e.x * TILE + 1, ey = e.y * TILE + 4;
    if (box.x < ex + 14 && box.x + box.w > ex && box.y < ey + 12 && box.y + box.h > ey) return true;
  }
  return false;
}
function facingEntity() {
  const cx = P.x + 8 + ({ left: -12, right: 12 }[P.dir] || 0), cy = P.y + 12 + ({ up: -12, down: 12 }[P.dir] || 0);
  return entities().find((e) => cx >= e.x * TILE - 2 && cx < e.x * TILE + 18 && cy >= e.y * TILE - 2 && cy < e.y * TILE + 18);
}

/* ---------------- Diyalog ---------------- */
const dlg = { pages: [], i: 0, shown: 0, choice: 0, then: null };
function openDialog(pages, then) {
  Object.assign(dlg, { pages, i: 0, shown: 0, choice: 0, then });
  game.mode = 'dialog'; announce();
}
function announce() { const p = dlg.pages[dlg.i]; if (p) say((p.who ? p.who + ': ' : '') + p.text + (p.choices ? ' Seçenekler: ' + p.choices.join(', ') : '')); }
function pageDone() {
  const p = dlg.pages[dlg.i];
  if (p.set) Object.assign(P.flags, p.set);
  if (p.save) { P.hp = P.maxHp; save(); }
  if (p.choices) {
    const follow = DIALOG[p.pick]?.[dlg.choice];
    if (follow) { dlg.pages = [...dlg.pages.slice(0, dlg.i + 1), ...follow]; }
  }
  dlg.i++; dlg.shown = 0; dlg.choice = 0;
  if (dlg.i >= dlg.pages.length) { game.mode = dlg.backTo || 'world'; dlg.backTo = null; const t = dlg.then; dlg.then = null; t?.(); } else announce();
}
function updateDialog(dt) {
  const p = dlg.pages[dlg.i];
  dlg.shown = Math.min(p.text.length, dlg.shown + dt * (REDUCED ? 999 : 45));
  if (p.choices && dlg.shown >= p.text.length) {
    if (hit('left') || hit('up')) dlg.choice = Math.max(0, dlg.choice - 1);
    if (hit('right') || hit('down')) dlg.choice = Math.min(p.choices.length - 1, dlg.choice + 1);
  }
  if (hit('ok') || (hit('back') && !p.choices)) { if (dlg.shown < p.text.length) dlg.shown = p.text.length; else pageDone(); }
}
function drawDialog(top) {
  const p = dlg.pages[dlg.i]; if (!p) return;
  const h = VW < 260 ? 80 : 68, y = top ? 8 : VH - h - 8;
  box(8, y, VW - 16, h);
  let ty = y + 14;
  if (p.who) { text(p.who, 18, ty, 8, '#ffc93c', 'bold'); ty += 12; }
  wrap(p.text.slice(0, Math.floor(dlg.shown)), 18, ty, VW - 36, 9, '#fff', 11);
  if (p.choices && dlg.shown >= p.text.length) {
    p.choices.forEach((c, i) => {
      const cx = 30 + i * (VW - 40) / p.choices.length, cy = y + h - 12;
      if (i === dlg.choice) star(cx - 10, cy - 3);
      text(c, cx, cy, 9, i === dlg.choice ? '#ffc93c' : '#fff', 'bold');
      zones.push({ x: cx - 14, y: cy - 10, w: 100, h: 16, fn: () => { dlg.choice = i; pageDone(); } });
    });
  } else if (dlg.shown >= p.text.length && Math.floor(game.t * 2) % 2) text('▼', VW - 24, y + h - 8, 8, '#fff');
}

/* ---------------- Dünya ---------------- */
let walkT = 0;
function updateWorld(dt) {
  let dx = 0, dy = 0;
  if (held.has('left')) dx -= 1; if (held.has('right')) dx += 1;
  if (held.has('up')) dy -= 1; if (held.has('down')) dy += 1;
  const speed = held.has('back') ? 110 : 70;
  if (dx || dy) {
    P.dir = dy < 0 ? 'up' : dy > 0 ? 'down' : dx < 0 ? 'left' : 'right';
    if (dx && dy) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }
    const nx = P.x + dx * speed * dt, ny = P.y + dy * speed * dt;
    if (!blocked(nx, P.y)) P.x = nx;
    if (!blocked(P.x, ny)) P.y = ny;
    walkT += dt;
  } else walkT = 0;
  if (hit('ok')) {
    const e = facingEntity();
    if (e) {
      const talk = DIALOG[e.talk]; const pages = typeof talk === 'function' ? talk(P.flags) : talk;
      openDialog(pages, e.battle && !P.flags.kurbaga ? () => startBattle(e.battle) : null);
    }
  }
}
function camera() {
  const fit = (p, view, size) => (view >= size ? (size - view) / 2 : Math.min(Math.max(p - view / 2, 0), size - view));
  const cx = Math.round(fit(P.x + 8, VW, MW * TILE)), cy = Math.round(fit(P.y + 8, VH, MH * TILE));
  return { cx, cy };
}
function drawWorld() {
  const { cx, cy } = camera();
  ctx.save(); ctx.setTransform(S, 0, 0, S, -cx * S, -cy * S);
  const x0 = Math.floor(cx / TILE), y0 = Math.floor(cy / TILE);
  for (let ty = y0 - 1; ty <= y0 + VH / TILE + 1; ty++) for (let tx = x0 - 1; tx <= x0 + VW / TILE + 1; tx++) {
    const t = TILES[tileAt(tx, ty)]; if (t) ctx.drawImage(t, tx * TILE, ty * TILE);
  }
  // Kişiler ve oyuncu y'ye göre sıralanır: öndeki arkadakini örter.
  const list = entities().map((e) => ({ y: e.y * TILE + 16, draw: () => drawEntity(e) }));
  list.push({ y: P.y + 16, draw: drawPlayer });
  list.sort((a, b) => a.y - b.y).forEach((o) => o.draw());
  ctx.restore();
  // Yakındaki kişi için ipucu
  if (game.mode === 'world' && facingEntity()) {
    const e = facingEntity();
    ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0);
    text('Z / A: konuş', e.x * TILE - cx - 12, e.y * TILE - cy - 6, 7, '#fff', 'bold', '#000');
    ctx.restore();
  }
}
function shadowAt(x, y, w) { ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x, y, w, 2.5, 0, 0, 7); ctx.fill(); }
function drawPlayer() {
  const frame = walkT ? Math.floor(walkT * 8) % 2 : 0;
  const img = HERO[P.dir === 'left' || P.dir === 'right' ? 'side' : P.dir][frame];
  const x = Math.round(P.x) + 2, y = Math.round(P.y) - (frame ? 1 : 0);
  shadowAt(P.x + 8, P.y + 16, 6);
  ctx.save();
  if (P.dir === 'left') { ctx.translate(x + 12, y); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0); } else ctx.drawImage(img, x, y);
  ctx.restore();
}
function drawEntity(e) {
  const x = e.x * TILE, y = e.y * TILE, bob = Math.round(Math.sin(game.t * 3 + e.x) * 1);
  if (e.kind === 'owl') { shadowAt(x + 8, y + 16, 6); ctx.drawImage(OWL, x + 1, y + bob); }
  else if (e.kind === 'frog') { shadowAt(x + 8, y + 15, 7); ctx.drawImage(FROG, x, y + 3 + (P.flags.kurbaga === 'affedildi' ? -Math.abs(Math.round(Math.sin(game.t * 5) * 3)) : 0)); }
  else if (e.kind === 'sign') ctx.drawImage(SIGN, x + 1, y + 5);
  else if (e.kind === 'save') {
    const a = .6 + Math.sin(game.t * 4) * .4;
    ctx.globalAlpha = .35 * a; ctx.fillStyle = '#ffc93c'; ctx.beginPath(); ctx.arc(x + 8, y + 9, 8, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    starPath(x + 8, y + 9 + bob, 5, '#ffe58a');
  }
}

/* ---------------- Savaş ---------------- */
const B = {};
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function startBattle(id) {
  const def = BATTLES[id];
  Object.assign(B, { id, def, hp: def.hp, mercy: 0, phase: 'intro', sel: 0, sub: 0, used: {}, deck: shuffle(def.questions), qi: 0,
    hard: false, msg: def.intro, shown: 0, shake: 0, flash: 0, dmgText: null, bullets: [], token: null, inv: 0, timer: 0, enemyHit: 0 });
  game.fadeTo = 1; game.after = () => { game.mode = 'battle'; game.fadeTo = 0; say(def.intro); };
}
const MENU = ['BİL', 'KONUŞ', 'ÇANTA', 'AFFET'];
function battleText(msg, next) { B.msg = msg; B.shown = 0; B.phase = 'text'; B.next = next; say(msg); }
function nextQuestion() {
  if (B.qi >= B.deck.length) { B.deck = shuffle(B.def.questions); B.qi = 0; }
  const row = B.deck[B.qi++];
  const opts = shuffle(row.slice(1));
  return { q: row[0], opts, right: opts.indexOf(row[1]) };
}
function askQuestion(purpose) {
  B.quiz = { ...nextQuestion(), purpose, sel: 0, left: 15, answered: null };
  B.phase = 'question';
  say('Soru: ' + B.quiz.q + ' Şıklar: ' + B.quiz.opts.map((o, i) => (i + 1) + ') ' + o).join(', '));
}
function answer(i) {
  const qz = B.quiz; if (qz.answered !== null) return;
  qz.answered = i;
  const ok = i === qz.right;
  setTimeout(() => {
    if (qz.purpose === 'attack') {
      if (ok) {
        const dmg = 7 + Math.round(qz.left / 3);
        B.hp = Math.max(0, B.hp - dmg); B.shake = .35; B.enemyHit = .5; B.dmgText = { v: dmg, t: 1 };
        B.hard = false;
        if (B.hp <= 0) return battleText(`Doğru! ${B.def.name} yere serildi.`, () => endBattle('yenildi'));
        battleText(`Doğru! ${dmg} hasar verdin. Bilgin kurbağanın saldırısını da zayıflattı.`, enemyTurn);
      } else {
        B.hard = true;
        battleText(`Yanlış… Doğrusu "${qz.opts[qz.right]}". ${B.def.name} cesaretlendi!`, enemyTurn);
      }
    } else {
      if (ok) { B.mercy = Math.min(100, B.mercy + 45); B.hard = false; battleText(`Birlikte doğru cevabı buldunuz: "${qz.opts[qz.right]}". Kurbağanın gözleri parladı.`, enemyTurn); }
      else { B.hard = true; battleText(`İkiniz de bilemediniz. Doğrusu "${qz.opts[qz.right]}". Kurbağa daha da sinirlendi.`, enemyTurn); }
    }
  }, i < 0 ? 0 : 650);
}
function enemyTurn() {
  // Kaçınma sırası: kutunun içinde yıldızı hareket ettirip soru işaretlerinden kaç.
  B.phase = 'dodge';
  const L = battleLayout(), bw = Math.min(120, VW - 30), bh = Math.min(76, L.boxH - 8);
  B.box = { x: Math.round((VW - bw) / 2), y: Math.round(L.boxTop + (L.boxH - bh) / 2), w: bw, h: bh };
  B.token = { x: B.box.x + bw / 2, y: B.box.y + bh / 2 };
  B.bullets = []; B.spawn = 0; B.inv = 0;
  B.timer = B.hard ? 6.5 : 4.5;
  say('Kaçın! Yön tuşlarıyla yıldızı hareket ettir.');
}
function endDodge() {
  B.bullets = [];
  if (P.hp <= 0) return battleText('Gözlerin karardı… Son kayıt noktasına dönüyorsun.', () => { P = load(); P.hp = P.maxHp; leaveBattle(); });
  const idle = B.mercy >= 100 ? B.def.calm : B.def.idle[Math.floor(Math.random() * B.def.idle.length)];
  battleText(idle, () => { B.phase = 'menu'; });
}
function endBattle(result) {
  P.flags.kurbaga = result;
  const r = result === 'affedildi' ? B.def.spare : B.def.win;
  P.gold += r.gold; P.xp += r.xp;
  if (r.xp && P.xp >= 20 && P.lv < 2) { P.lv = 2; P.maxHp += 4; }
  battleText(`Kazandın! ${r.xp} XP ve ${r.gold} altın kazandın.` + (P.lv === 2 && r.xp ? ' Seviye atladın!' : ''), leaveBattle);
}
function leaveBattle() { game.fadeTo = 1; game.after = () => { game.mode = 'world'; game.fadeTo = 0; }; }

function updateBattle(dt) {
  B.shake = Math.max(0, B.shake - dt); B.flash = Math.max(0, B.flash - dt * 3); B.enemyHit = Math.max(0, B.enemyHit - dt);
  if (B.dmgText) { B.dmgText.t -= dt; if (B.dmgText.t <= 0) B.dmgText = null; }
  if (B.phase === 'intro') { B.shown += dt * 45; if (hit('ok') || B.shown > B.msg.length + 30) { B.phase = 'menu'; } return; }
  if (B.phase === 'text') {
    B.shown = Math.min(B.msg.length, B.shown + dt * (REDUCED ? 999 : 45));
    if (hit('ok') || hit('back')) { if (B.shown < B.msg.length) B.shown = B.msg.length; else B.next?.(); }
    return;
  }
  if (B.phase === 'menu') {
    if (hit('left')) B.sel = (B.sel + 3) % 4; if (hit('right')) B.sel = (B.sel + 1) % 4;
    if (battleLayout().narrow && (hit('up') || hit('down'))) B.sel ^= 2;
    if (hit('ok')) chooseMenu(B.sel);
    return;
  }
  if (B.phase === 'sub') {
    const n = B.subList.length;
    if (hit('up')) B.sub = (B.sub + n - 1) % n; if (hit('down')) B.sub = (B.sub + 1) % n;
    if (hit('back')) B.phase = 'menu';
    if (hit('ok')) B.subList[B.sub].fn();
    return;
  }
  if (B.phase === 'question') {
    const qz = B.quiz;
    if (qz.answered === null) {
      qz.left -= dt;
      if (battleLayout().narrow) { if (hit('up') || hit('left')) qz.sel = (qz.sel + 3) % 4; if (hit('down') || hit('right')) qz.sel = (qz.sel + 1) % 4; }
      else { if (hit('left') || hit('right')) qz.sel ^= 1; if (hit('up') || hit('down')) qz.sel ^= 2; }
      if (hit('ok')) answer(qz.sel);
      if (qz.left <= 0) answer(-1);
    }
    return;
  }
  if (B.phase === 'dodge') updateDodge(dt);
}
function chooseMenu(i) {
  B.sel = i;
  if (i === 0) return askQuestion('attack');
  if (i === 1) {
    B.subList = B.def.acts.filter((a) => !(a.once && B.used[a.id])).map((a) => ({
      label: a.label + (a.needs && !P.flags[a.needs] ? ' (yok)' : ''),
      fn: () => {
        if (a.needs && !P.flags[a.needs]) return battleText('Verecek bir kitabın yok. Kütüphanedeki baykuşa uğramalıydın.', () => { B.phase = 'menu'; });
        B.used[a.id] = true;
        if (a.question) return battleText(a.text, () => askQuestion('mercy'));
        B.mercy = Math.min(100, B.mercy + a.mercy);
        battleText(a.text + (B.mercy >= 100 ? ' Artık affedebilirsin!' : ''), enemyTurn);
      },
    }));
    B.phase = 'sub'; B.sub = 0; return;
  }
  if (i === 2) {
    const items = P.items.filter((it) => it.count > 0);
    if (!items.length) return battleText('Çantan boş.', () => { B.phase = 'menu'; });
    B.subList = items.map((it) => ({ label: `${it.name} ×${it.count}`, fn: () => {
      it.count--; P.hp = Math.min(P.maxHp, P.hp + it.heal);
      battleText(`${it.name} afiyetle bitti. ${it.heal} can yeniledin.`, enemyTurn);
    } }));
    B.phase = 'sub'; B.sub = 0; return;
  }
  if (B.mercy >= 100) return battleText(`${B.def.name}'yı affettin. Mutlu mutlu zıplayarak kitaplarına döndü.`, () => endBattle('affedildi'));
  battleText(`${B.def.name} seni dinlemiyor. Önce onunla konuş.`, enemyTurn);
}
function updateDodge(dt) {
  const b = B.box, t = B.token, sp = 85;
  let dx = 0, dy = 0;
  if (held.has('left')) dx -= 1; if (held.has('right')) dx += 1; if (held.has('up')) dy -= 1; if (held.has('down')) dy += 1;
  t.x = Math.min(b.x + b.w - 5, Math.max(b.x + 5, t.x + dx * sp * dt));
  t.y = Math.min(b.y + b.h - 5, Math.max(b.y + 5, t.y + dy * sp * dt));
  B.timer -= dt; B.inv = Math.max(0, B.inv - dt);
  B.spawn -= dt;
  if (B.spawn <= 0 && B.timer > .6) {
    B.spawn = B.hard ? .32 : .5;
    if (Math.random() < (B.hard ? .5 : .75)) B.bullets.push({ kind: 'q', x: b.x + 6 + Math.random() * (b.w - 12), y: b.y - 6, vx: 0, vy: 45 + Math.random() * 35 });
    else { const fromLeft = Math.random() < .5; B.bullets.push({ kind: 'fly', x: fromLeft ? b.x - 6 : b.x + b.w + 6, y: b.y + 8 + Math.random() * (b.h - 16), vx: fromLeft ? 60 : -60, vy: 0, ph: Math.random() * 6 }); }
  }
  for (const bl of B.bullets) {
    bl.x += bl.vx * dt; bl.y += bl.vy * dt;
    if (bl.kind === 'fly') { bl.ph += dt * 6; bl.y += Math.sin(bl.ph) * 30 * dt; }
    if (!B.inv && Math.hypot(bl.x - t.x, bl.y - t.y) < 6) {
      const dmg = B.hard ? 4 : 3;
      P.hp = Math.max(0, P.hp - dmg); B.inv = .9; B.flash = 1; B.shake = .2; bl.dead = true;
      say(`${dmg} hasar aldın. Can ${P.hp}.`);
      if (P.hp <= 0) { B.timer = 0; }
    }
  }
  B.bullets = B.bullets.filter((bl) => !bl.dead && bl.y < b.y + b.h + 10 && bl.x > b.x - 12 && bl.x < b.x + b.w + 12);
  if (B.timer <= 0) endDodge();
}
// Savaş ekranı yerleşimi: geniş ekranda tek sıra menü, dar (telefon dikey) ekranda 2×2 menü ve küçük düşman.
function battleLayout() {
  // narrow: dikey telefon (2×2 menü, tek sütun şık). compact: kısa ya da dar ekran (küçük düşman, soru kutusu tam boy).
  const narrow = VW < 240, compact = narrow || VW < 300 || VH < 230, btnH = narrow ? 22 : 20, rows = narrow ? 2 : 1;
  const menuTop = VH - 6 - rows * btnH - (rows - 1) * 4;
  const statY = menuTop - 8;
  const k = compact ? (VH < 230 ? .75 : .8) : 1;
  const boxTop = Math.round(108 * k);
  return { narrow, compact, btnH, menuTop, statY, k, boxTop, boxH: statY - 14 - boxTop };
}
function drawBattle() {
  const L = battleLayout(), cx = VW / 2, k = L.k;
  ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0);
  R(ctx, '#000', 0, 0, VW, VH);
  // Arka plan: siyah sahne üstünde hafif bahçe rengi ızgara
  ctx.strokeStyle = '#1f3a2266'; ctx.lineWidth = 1;
  for (let x = (cx % 20); x < VW; x += 20) { ctx.beginPath(); ctx.moveTo(x + .5, 0); ctx.lineTo(x + .5, L.boxTop - 4); ctx.stroke(); }
  const sx = B.shake && !REDUCED ? (Math.random() - .5) * 6 : 0;
  // Düşman
  const ew = 64 * k, eh = 52 * k, ey = 26 * k + Math.sin(game.t * 2.5) * 2;
  ctx.globalAlpha = B.enemyHit ? (Math.floor(B.enemyHit * 20) % 2 ? .3 : 1) : 1;
  if (!(B.hp <= 0 && B.phase === 'text')) ctx.drawImage(FROG, cx - ew / 2 + sx, ey, ew, eh);
  ctx.globalAlpha = 1;
  text(B.def.name, cx, 16, 9, B.mercy >= 100 ? '#ffc93c' : '#fff', 'bold', null, 'center');
  // Can ve barış göstergeleri
  const by = Math.round(86 * k), bw = Math.min(100, VW - 80), bx = cx - bw / 2 + 10;
  bar(bx, by, bw, 5, B.hp / B.def.hp, '#58d26a', '#5a1a1a');
  bar(bx, by + 8, bw, 3, B.mercy / 100, '#ffc93c', '#332a10');
  text('CAN', bx - 6, by + 5, 6, '#aaa', 'bold', null, 'right'); text('BARIŞ', bx - 6, by + 12, 6, '#aaa', 'bold', null, 'right');
  if (B.dmgText) text(String(B.dmgText.v), cx + ew / 2 + 12, 40 * k - (1 - B.dmgText.t) * 14, 14, '#ff5b6e', 'bold', '#000');

  // Orta kutu
  const top = L.boxTop, bx2 = 8, bw2 = VW - 16;
  // Dar ekranda soru ve alt menü açıkken kutu aşağıya kadar uzar, düğmeler gizlenir: şıklar sığsın.
  const tall = L.compact && (B.phase === 'question' || B.phase === 'sub');
  if (tall) L.boxH = VH - 8 - top;
  if (B.phase === 'dodge') {
    const b = B.box; box(b.x, b.y, b.w, b.h);
    for (const bl of B.bullets) {
      if (bl.kind === 'q') text('?', bl.x, bl.y + 4, 11, '#fff', 'bold', null, 'center');
      else { R(ctx, '#c9e8a0', bl.x - 2, bl.y - 2, 4, 4); R(ctx, '#ffffffaa', bl.x - 4 + (Math.sin(bl.ph * 3) > 0 ? 0 : 1), bl.y - 4, 3, 2); }
    }
    if (!(B.inv && Math.floor(B.inv * 12) % 2)) starPath(B.token.x, B.token.y, 4, '#ffe58a');
    bar(b.x, b.y + b.h + 3, b.w, 2, Math.max(0, B.timer) / (B.hard ? 6.5 : 4.5), '#ffffff88', '#ffffff11');
  } else {
    box(bx2, top, bw2, L.boxH);
    if (B.phase === 'question') drawQuestion(L);
    else if (B.phase === 'sub') {
      B.subList.forEach((it, i) => {
        const y = top + 18 + i * 16;
        if (i === B.sub) starPath(bx2 + 16, y - 3, 3, '#ffe58a');
        text(it.label, bx2 + 26, y, 9, i === B.sub ? '#ffc93c' : '#fff', 'bold');
        zones.push({ x: bx2 + 6, y: y - 11, w: bw2 - 12, h: 15, fn: () => { B.sub = i; it.fn(); } });
      });
      text('X / B: geri', bx2 + bw2 - 8, top + L.boxH - 6, 7, '#888', '', null, 'right');
    } else {
      const msg = B.phase === 'menu' ? (B.mercy >= 100 ? B.def.calm : 'Ne yapacaksın?') : B.msg;
      wrap('• ' + msg.slice(0, B.phase === 'menu' ? 999 : Math.floor(B.shown)), bx2 + 12, top + 20, bw2 - 24, 9, '#fff', 12);
    }
  }
  if (tall) { if (B.flash && !REDUCED) { ctx.globalAlpha = B.flash * .35; R(ctx, '#ff3040', 0, 0, VW, VH); ctx.globalAlpha = 1; } ctx.restore(); return; }
  // Oyuncu satırı
  const sy = L.statY, hpW = L.narrow ? Math.max(30, VW - 168) : 60;
  text(L.narrow ? `SV ${P.lv}` : `${PLAYER.name}  SV ${P.lv}`, 12, sy, 8, '#fff', 'bold');
  const hx = L.narrow ? 70 : 130;
  text('CAN', hx - 4, sy, 7, '#fff', 'bold', null, 'right');
  bar(hx, sy - 7, hpW, 8, P.hp / P.maxHp, '#ffc93c', '#7a1a1a');
  text(`${P.hp}/${P.maxHp}`, hx + hpW + 6, sy, 8, '#fff', 'bold');
  // Menü düğmeleri
  const cols = L.narrow ? 2 : 4, gap = L.narrow ? 6 : 8, w = (VW - 16 - gap * (cols - 1)) / cols;
  MENU.forEach((m, i) => {
    const x = 8 + (i % cols) * (w + gap), y = L.menuTop + Math.floor(i / cols) * (L.btnH + 4), on = B.phase === 'menu' && B.sel === i;
    ctx.strokeStyle = on ? '#ffc93c' : '#e07b39'; ctx.lineWidth = 1.5; ctx.strokeRect(x + .5, y + .5, w - 1, L.btnH - 1);
    if (on) starPath(x + 10, y + L.btnH / 2, 3.5, '#ffe58a');
    text(m, x + w / 2 + 4, y + L.btnH / 2 + 3.5, 9, on ? '#ffc93c' : '#e07b39', 'bold', null, 'center');
    zones.push({ x, y, w, h: L.btnH, fn: () => { if (B.phase === 'menu') chooseMenu(i); } });
  });
  if (B.flash && !REDUCED) { ctx.globalAlpha = B.flash * .35; R(ctx, '#ff3040', 0, 0, VW, VH); ctx.globalAlpha = 1; }
  ctx.restore();
}
function drawQuestion(L) {
  const qz = B.quiz, x0 = 8, w0 = VW - 16, top = L.boxTop;
  bar(x0 + 4, top + 3, w0 - 8, 2, Math.max(0, qz.left) / 15, qz.left < 5 ? '#ff5b6e' : '#58d26a', '#ffffff11');
  const lines = wrap(qz.q, x0 + 10, top + 18, w0 - 20, 9, '#fff', 11);
  const oy = top + 18 + lines * 11 + 6;
  const two = !L.narrow, colW = two ? (w0 - 28) / 2 : w0 - 28;
  qz.opts.forEach((o, i) => {
    const x = x0 + 18 + (two ? (i % 2) * (colW + 4) : 0), y = oy + (two ? Math.floor(i / 2) * 18 : i * 15);
    let col = i === qz.sel ? '#ffc93c' : '#fff';
    if (qz.answered !== null) { if (i === qz.right) col = '#58d26a'; else if (i === qz.answered) col = '#ff5b6e'; }
    if (i === qz.sel && qz.answered === null) starPath(x - 7, y - 3, 3, '#ffe58a');
    wrap(o, x, y, colW - 6, 8.5, col, 10, 'bold');
    zones.push({ x: x - 12, y: y - 11, w: colW + 6, h: two ? 17 : 14, fn: () => { if (qz.answered === null) { qz.sel = i; answer(i); } } });
  });
}

/* ---------------- Çizim yardımcıları (sanal koordinat) ---------------- */
function box(x, y, w, h) { R(ctx, '#000', x, y, w, h); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2); }
function bar(x, y, w, h, k, fg, bg) { R(ctx, bg, x, y, w, h); R(ctx, fg, x, y, Math.max(0, Math.min(1, k)) * w, h); }
function text(str, x, y, size, color, weight = '', outline = null, align = 'left') {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  if (outline) { ctx.strokeStyle = outline; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.strokeText(str, x, y); }
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function wrap(str, x, y, maxW, size, color, lh, weight = 'bold') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const words = str.split(' '); let line = '', n = 0;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) { text(line, x, y + n * lh, size, color, weight); n++; line = w; } else line = test;
  }
  if (line) { text(line, x, y + n * lh, size, color, weight); n++; }
  return n;
}
function starPath(cx, cy, r, color) {
  ctx.fillStyle = color; ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
}
const star = (x, y) => starPath(x, y, 3, '#ffe58a');

/* ---------------- HUD (dünya) ---------------- */
function drawHud() {
  ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0);
  ctx.globalAlpha = .75; R(ctx, '#000', 4, 4, 112, 14); ctx.globalAlpha = 1;
  text(`SV ${P.lv}  CAN ${P.hp}/${P.maxHp}  ${P.gold} altın`, 8, 14, 7, '#fff', 'bold');
  ctx.restore();
}

/* ---------------- Döngü ---------------- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; game.t += dt;
  zones = [];
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (game.fade !== game.fadeTo) {
    game.fade += Math.sign(game.fadeTo - game.fade) * dt * (REDUCED ? 20 : 3.5);
    game.fade = Math.max(0, Math.min(1, game.fade));
    if (game.fade === 1 && game.fadeTo === 1 && game.after) { const a = game.after; game.after = null; a(); }
  }
  const busy = game.fade > 0 && game.fadeTo === 1;
  if (!busy) {
    if (game.mode === 'world') updateWorld(dt);
    else if (game.mode === 'dialog') updateDialog(dt);
    else if (game.mode === 'battle') updateBattle(dt);
  }
  if (game.mode === 'battle') drawBattle();
  else {
    drawWorld(); drawHud();
    if (game.mode === 'dialog') { ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0); drawDialog(P.y - camera().cy > VH * .6); ctx.restore(); }
  }
  if (game.fade > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = game.fade; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.globalAlpha = 1; }
  pressed.clear();
  requestAnimationFrame(frame);
}
document.getElementById('reset')?.addEventListener('click', () => { localStorage.removeItem(SAVE_KEY); P = fresh(); game.mode = 'world'; say('Kayıt silindi. Baştan başladın.'); });
// Testler ve hata ayıklama için küçük pencere: durum okunabilir, savaş doğrudan açılabilir.
window.__rpg = { get state() { return { mode: game.mode, x: P.x, y: P.y, hp: P.hp, flags: { ...P.flags }, battle: game.mode === 'battle' ? { phase: B.phase, hp: B.hp, mercy: B.mercy } : null }; }, battle: startBattle };
document.getElementById('loading')?.remove();
requestAnimationFrame(frame);
