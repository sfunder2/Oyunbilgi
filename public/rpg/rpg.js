// Gezilebilir 2D RPG: dört bölge, NPC'ler, soru savaşları, kaçınma desenleri, boss ve üç farklı son.
// Bağımlılık yok: Canvas 2D. Sanal ekran ekranın şekline göre değişir, piksel çizimler tam sayı katıyla büyür,
// yazılar gerçek çözünürlükte çizilir. Klavye, sanal joystick, dokunup yürüme ve sürükleyerek kaçma desteklenir.
// Sorular yerel, ödüller sunucuya yazılmaz (sunucu otoriter savaş planın sonraki adımı).
import { MAPS, SOLID, LIGHTS, START, DIALOG, ENDING, BATTLES, ITEMS, PLAYER, LEVELS, STONES } from './rpg-data.js';
import { TILE, heroFrames, NPC, ENEMY, tileImage, drawWater } from './rpg-art.js';

let VW = 320, VH = 240, S = 3;
const SAVE_KEY = 'oyunbilgi-rpg-v2';
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TOUCH = matchMedia('(pointer: coarse)').matches;
const canvas = document.getElementById('rpg');
const ctx = canvas.getContext('2d');
const live = document.getElementById('live');
const FONT = '"Courier New", ui-monospace, monospace';
const light = document.createElement('canvas'), lctx = light.getContext('2d');

/* ================= Ekran boyutu ================= */
function resize() {
  const el = canvas.parentElement, cs = getComputedStyle(el);
  const w = Math.max(160, el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
  const h = Math.max(160, el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom));
  // Küçük ekranda yakınlaştır: kısa kenarda ~190 sanal piksel. Büyük ekranda 320×240'ı sığdır.
  const unit = Math.min(w, h) < 640 ? Math.min(w, h) / 190 : Math.min(w / 320, h / 240);
  VW = Math.min(w / unit, 480); VH = Math.min(h / unit, 360);
  const dpr = Math.min(devicePixelRatio || 1, 3);
  S = Math.max(1, Math.round(unit * dpr));
  canvas.width = Math.round(VW * S); canvas.height = Math.round(VH * S);
  light.width = canvas.width; light.height = canvas.height;
  canvas.style.width = Math.round(VW * unit) + 'px';
  canvas.style.height = Math.round(VH * unit) + 'px';
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 200));
if (window.ResizeObserver) new ResizeObserver(() => resize()).observe(canvas.parentElement);
resize();

/* ================= Girdi ================= */
// held: basılı tutulan yönler/düğmeler · pressed: bu karede yeni basılanlar · stick: analog joystick (-1..1)
const held = new Set(), pressed = new Set();
const stick = { x: 0, y: 0, dir: null, rep: 0 };
const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', KeyZ: 'ok', Enter: 'ok', Space: 'ok', KeyX: 'back', Escape: 'back', ShiftLeft: 'back', ShiftRight: 'back' };
addEventListener('keydown', (e) => { const k = KEYMAP[e.code]; if (!k) return; e.preventDefault(); if (!held.has(k)) pressed.add(k); held.add(k); route = null; });
addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) held.delete(k); });
addEventListener('blur', () => { held.clear(); setStick(0, 0); });
for (const btn of document.querySelectorAll('[data-key]')) {
  const k = btn.dataset.key;
  const down = (e) => { e.preventDefault(); btn.setPointerCapture?.(e.pointerId); if (!held.has(k)) pressed.add(k); held.add(k); btn.classList.add('on'); };
  const up = () => { held.delete(k); btn.classList.remove('on'); };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('lostpointercapture', up);
}
function setStick(x, y) {
  const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
  stick.x = x; stick.y = y;
  // Menülerde joystick tek tek basış üretir: yön değişince ya da basılı tutunca 0,3 sn'de bir.
  const d = Math.hypot(x, y) < .5 ? null : Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : (y < 0 ? 'up' : 'down');
  if (d && d !== stick.dir) { pressed.add(d); stick.rep = .38; }
  stick.dir = d;
}
// DOM joystick (telefonda ekranın altında)
const stickEl = document.querySelector('[data-stick]');
if (stickEl) {
  const knob = stickEl.querySelector('i');
  let id = null;
  const move = (e) => {
    const r = stickEl.getBoundingClientRect(), Rr = r.width / 2;
    const dx = (e.clientX - r.left - Rr) / Rr, dy = (e.clientY - r.top - Rr) / Rr;
    setStick(dx * 1.25, dy * 1.25);
    knob.style.transform = `translate(${stick.x * Rr * .55}px, ${stick.y * Rr * .55}px)`;
  };
  stickEl.addEventListener('pointerdown', (e) => { e.preventDefault(); id = e.pointerId; stickEl.setPointerCapture(id); stickEl.classList.add('on'); route = null; move(e); });
  stickEl.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  const end = () => { id = null; setStick(0, 0); knob.style.transform = ''; stickEl.classList.remove('on'); };
  stickEl.addEventListener('pointerup', end); stickEl.addEventListener('pointercancel', end); stickEl.addEventListener('lostpointercapture', end);
}
const hit = (k) => pressed.has(k);
function axis() {
  let x = stick.x, y = stick.y;
  if (held.has('left')) x -= 1; if (held.has('right')) x += 1; if (held.has('up')) y -= 1; if (held.has('down')) y += 1;
  const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
  return { x, y, m: Math.min(1, m) };
}

// Tuvale dokunma: kısa dokunuş = seç / yürü / konuş · sürükleme = yürü (dünyada) ya da yıldızı taşı (kaçınmada)
let zones = [];
const ptr = { id: null, sx: 0, sy: 0, lx: 0, ly: 0, drag: false };
function toVirtual(e) { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * VW / r.width, y: (e.clientY - r.top) * VH / r.height }; }
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault(); canvas.setPointerCapture?.(e.pointerId);
  const v = toVirtual(e);
  Object.assign(ptr, { id: e.pointerId, sx: v.x, sy: v.y, lx: v.x, ly: v.y, drag: false });
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== ptr.id) return;
  const v = toVirtual(e);
  if (!ptr.drag && Math.hypot(v.x - ptr.sx, v.y - ptr.sy) > 8) { ptr.drag = true; route = null; }
  if (ptr.drag) {
    if (game.mode === 'battle' && B.phase === 'dodge') { B.token.x += v.x - ptr.lx; B.token.y += v.y - ptr.ly; }
    else if (game.mode === 'world') setStick((v.x - ptr.sx) / 24, (v.y - ptr.sy) / 24);
  }
  ptr.lx = v.x; ptr.ly = v.y;
});
const ptrEnd = (e) => {
  if (e.pointerId !== ptr.id) return;
  ptr.id = null;
  if (ptr.drag) { if (game.mode === 'world') setStick(0, 0); return; }
  const { sx: x, sy: y } = ptr;
  for (const z of zones) if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) { z.fn(); return; }
  if (game.mode === 'world') tapWorld(x, y);
  else if (game.mode !== 'battle' || !['dodge', 'menu', 'question', 'sub'].includes(B.phase)) pressed.add('ok');
};
canvas.addEventListener('pointerup', ptrEnd);
canvas.addEventListener('pointercancel', () => { ptr.id = null; if (game.mode === 'world') setStick(0, 0); });

/* ================= Oyun durumu ================= */
const fresh = () => ({
  map: START.map, x: START.x * TILE, y: START.y * TILE - 6, dir: START.dir, hp: PLAYER.hp, maxHp: PLAYER.hp, lv: PLAYER.lv, xp: 0, gold: 0,
  flags: {}, items: ITEMS.map((i) => ({ ...i })),
});
function load() {
  try { const d = JSON.parse(localStorage.getItem(SAVE_KEY)); if (d && typeof d.x === 'number' && MAPS[d.map]) return { ...fresh(), ...d }; } catch { /* bozuk kayıt */ }
  return fresh();
}
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(P)); } catch { /* gizli sekme */ } }

let P = load();
const hero = { name: PLAYER.name, scarf: '#d94f4f', bonus: 1, cls: null };
let HERO = heroFrames(hero.scarf);
const game = { mode: 'world', t: 0, fade: 1, fadeTo: 0, after: null, banner: { text: '', t: 0 }, credits: 0, enc: 0 };
const say = (msg) => { live.textContent = msg; };
const M = () => MAPS[P.map];

// Giriş yapmış oyuncunun kahramanı: sınıf rengi atkıya, sınıf hasar bonusu savaşa gelir.
(async () => {
  const token = localStorage.getItem('oyunbilgi.token'); if (!token) return;
  try {
    const head = { Authorization: 'Bearer ' + token };
    const [me, sheet] = await Promise.all([fetch('/api/me', { headers: head }).then((r) => r.ok ? r.json() : null), fetch('/api/hero', { headers: head }).then((r) => r.ok ? r.json() : null)]);
    const name = me?.username || me?.user?.username; if (name) hero.name = String(name).slice(0, 12);
    const cls = sheet?.classes?.find((c) => c.id === sheet.class);
    if (cls) { hero.cls = cls.name; hero.scarf = cls.color; hero.bonus = 1.2; HERO = heroFrames(cls.color); }
  } catch { /* çevrimdışı: varsayılan kahraman */ }
})();

// Hikâye eylemleri hesabın XP'sine yazılır. Miktarı ve sınırları sunucu belirler; giriş yoksa sessizce geçer.
function reportXp(body) {
  const token = localStorage.getItem('oyunbilgi.token'); if (!token) return;
  fetch('/api/xp/rpg', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body) })
    .then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.xpGrant) window.OyunXP?.show(d.xpGrant); }).catch(() => {});
}

/* ================= Harita, çarpışma, kapılar ================= */
const tileAt = (tx, ty, m = M()) => (tx < 0 || ty < 0 || tx >= m.rows[0].length || ty >= m.rows.length ? '#' : m.rows[ty][tx]);
const entities = (m = M()) => m.entities.filter((e) => !(e.hideIf && e.hideIf(P.flags)));
const entW = (e) => e.w || 1;
function entityAtTile(tx, ty) { return entities().find((e) => ty === e.y && tx >= e.x && tx < e.x + entW(e)); }
function blocked(px, py) {
  const box = { x: px + 2, y: py + 9, w: 12, h: 6 };
  for (const [cx, cy] of [[box.x, box.y], [box.x + box.w - 1, box.y], [box.x, box.y + box.h - 1], [box.x + box.w - 1, box.y + box.h - 1]]) {
    if (SOLID.has(tileAt(Math.floor(cx / TILE), Math.floor(cy / TILE)))) return true;
  }
  for (const e of entities()) {
    const ex = e.x * TILE + 1, ey = e.y * TILE + 3, ew = entW(e) * TILE - 2;
    if (box.x < ex + ew && box.x + box.w > ex && box.y < ey + 12 && box.y + box.h > ey) return true;
  }
  return false;
}
const feetTile = () => ({ tx: Math.floor((P.x + 8) / TILE), ty: Math.floor((P.y + 12) / TILE) });
function facingEntity() {
  const cx = P.x + 8 + ({ left: -12, right: 12 }[P.dir] || 0), cy = P.y + 12 + ({ up: -13, down: 11 }[P.dir] || 0);
  return entities().find((e) => cx >= e.x * TILE - 2 && cx < (e.x + entW(e)) * TILE + 2 && cy >= e.y * TILE - 2 && cy < e.y * TILE + 18);
}
const doorAt = (tx, ty, m = M()) => m.doors.find((d) => tx >= d.x && tx < d.x + (d.w || 1) && ty >= d.y && ty < d.y + (d.h || 1));
let doorLock = null;
function checkDoors() {
  const { tx, ty } = feetTile();
  const d = doorAt(tx, ty);
  if (!d) { doorLock = null; return; }
  if (doorLock === d) return;
  doorLock = d;
  if (d.need && !P.flags[d.need]) {
    route = null; setStick(0, 0);
    const back = { left: [10, 0], right: [-10, 0], up: [0, 10], down: [0, -10] }[d.dir] || [0, 0];
    P.x += back[0]; P.y += back[1]; doorLock = null;
    openDialog([{ who: '', text: d.msg }]);
    return;
  }
  travel(d.to, d.tx, d.ty, d.dir);
}
function travel(map, tx, ty, dir) {
  route = null; setStick(0, 0);
  game.fadeTo = 1;
  game.after = () => {
    P.map = map; P.x = tx * TILE; P.y = ty * TILE - 6; P.dir = dir || P.dir; doorLock = doorAt(tx, ty) || null;
    game.fadeTo = 0; game.banner = { text: M().name, t: 2.6 }; say(M().name);
    if (map !== START.map) reportXp({ event: 'region', id: map });
    resetParticles();
  };
}

/* ================= Dokunup yürüme (en kısa yol) ================= */
let route = null; // { path:[{tx,ty}], target: entity|null, stuck }
function walkable(tx, ty) { return !SOLID.has(tileAt(tx, ty)) && !entityAtTile(tx, ty); }
function findPath(from, goals) {
  const m = M(), W = m.rows[0].length, H = m.rows.length;
  const key = (x, y) => y * W + x, prev = new Map([[key(from.tx, from.ty), null]]);
  const q = [[from.tx, from.ty]], goalSet = new Set(goals.map((g) => key(g.tx, g.ty)));
  while (q.length) {
    const [x, y] = q.shift();
    if (goalSet.has(key(x, y))) {
      const path = []; let k = key(x, y);
      while (k !== null) { path.unshift({ tx: k % W, ty: Math.floor(k / W) }); k = prev.get(k); }
      return path.slice(1);
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, nk = key(nx, ny);
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || prev.has(nk) || !walkable(nx, ny)) continue;
      prev.set(nk, key(x, y)); q.push([nx, ny]);
    }
  }
  return null;
}
function tapWorld(vx, vy) {
  const { cx, cy } = camera();
  const tx = Math.floor((vx + cx) / TILE), ty = Math.floor((vy + cy) / TILE);
  const from = feetTile();
  // Bir kişiye dokunduysan: yanına yürü, sonra konuş. Zaten yanındaysan hemen konuş.
  const ent = entities().find((e) => tx >= e.x && tx < e.x + entW(e) && (ty === e.y || ty === e.y - 1));
  if (ent) {
    const goals = [];
    for (let i = 0; i < entW(ent); i++) for (const [dx, dy] of [[0, 1], [0, -1], [-1, 0], [1, 0]]) { const gx = ent.x + i + dx, gy = ent.y + dy; if (walkable(gx, gy)) goals.push({ tx: gx, ty: gy }); }
    if (goals.some((g) => g.tx === from.tx && g.ty === from.ty)) { faceTo(ent); talkTo(ent); return; }
    const path = findPath(from, goals);
    if (path) route = { path, target: ent, stuck: 0 };
    return;
  }
  if (!walkable(tx, ty)) return;
  const path = findPath(from, [{ tx, ty }]);
  if (path) route = { path, target: null, stuck: 0 };
}
function faceTo(e) {
  const ex = (e.x + entW(e) / 2) * TILE, ey = e.y * TILE + 8, dx = ex - (P.x + 8), dy = ey - (P.y + 12);
  P.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
}

/* ================= Diyalog ================= */
const dlg = { pages: [], i: 0, shown: 0, choice: 0, then: null };
function openDialog(pages, then) {
  Object.assign(dlg, { pages, i: 0, shown: 0, choice: 0, then });
  game.mode = 'dialog'; announce();
}
function announce() { const p = dlg.pages[dlg.i]; if (p) say((p.who ? p.who + ': ' : '') + p.text + (p.choices ? ' Seçenekler: ' + p.choices.join(', ') : '')); }
function applyPage(p) {
  if (p.set) Object.assign(P.flags, p.set);
  if (p.give) {
    if (p.give.gold) P.gold += p.give.gold;
    if (p.give.item) { const it = P.items.find((i) => i.id === p.give.item); if (it) it.count++; else { const def = ITEMS.find((i) => i.id === p.give.item); if (def) P.items.push({ ...def, count: 1 }); } }
  }
  if (p.save) { P.hp = P.maxHp; save(); }
}
function pageDone() {
  const p = dlg.pages[dlg.i];
  applyPage(p);
  if (p.choices) {
    const src = DIALOG[p.pick];
    const follow = typeof src === 'function' ? src(P, dlg.choice) : src?.[dlg.choice];
    if (follow) dlg.pages = [...dlg.pages.slice(0, dlg.i + 1), ...follow];
  }
  dlg.i++; dlg.shown = 0; dlg.choice = 0;
  if (dlg.i >= dlg.pages.length) { game.mode = 'world'; const t = dlg.then; dlg.then = null; t?.(); } else announce();
}
function updateDialog(dt) {
  const p = dlg.pages[dlg.i];
  dlg.shown = Math.min(p.text.length, dlg.shown + dt * (REDUCED ? 999 : 48));
  if (p.choices && dlg.shown >= p.text.length) {
    if (hit('left') || hit('up')) dlg.choice = Math.max(0, dlg.choice - 1);
    if (hit('right') || hit('down')) dlg.choice = Math.min(p.choices.length - 1, dlg.choice + 1);
  }
  if (hit('ok') || (hit('back') && !p.choices)) { if (dlg.shown < p.text.length) dlg.shown = p.text.length; else pageDone(); }
}
function talkTo(e) {
  const talk = DIALOG[e.talk]; const pages = typeof talk === 'function' ? talk(P) : talk;
  const fight = e.battle && !P.flags[BATTLES[e.battle].flag];
  openDialog(pages, fight ? () => startBattle(e.battle) : null);
}
function portraitOf(who) {
  return { 'Baykuş Bilge': NPC.owl, 'Muhtar Pikselbey': NPC.elder, Nergis: NPC.shop, Ece: NPC.kid, 'Hafız Kurbağa': ENEMY.frog, 'Kartuş Böceği': ENEMY.beetle, 'Pikselli Yarasa': ENEMY.bat[0] }[who] || null;
}
function drawDialog(top) {
  const p = dlg.pages[dlg.i]; if (!p) return;
  const h = VW < 260 ? 84 : 70, y = top ? 8 : VH - h - 8, x = 8, w = VW - 16;
  box(x, y, w, h);
  let tx = x + 10;
  const port = portraitOf(p.who);
  if (port) { R(ctx, '#15121f', x + 6, y + 8, 28, 28); const s = Math.min(24 / port.width, 24 / port.height); ctx.drawImage(port, x + 20 - port.width * s / 2, y + 22 - port.height * s / 2, port.width * s, port.height * s); tx = x + 40; }
  else if (p.who === 'Unutuş Gölgesi') { R(ctx, '#15121f', x + 6, y + 8, 28, 28); drawShadow(x + 20, y + 23, 10, game.t, 0); tx = x + 40; }
  let ty = y + 15;
  if (p.who) { text(p.who, tx, ty, 8, '#ffc93c', 'bold'); ty += 12; }
  wrap(p.text.slice(0, Math.floor(dlg.shown)), tx, ty, x + w - tx - 10, 9, '#fff', 11);
  if (p.choices && dlg.shown >= p.text.length) {
    const cw = (w - 20) / p.choices.length;
    p.choices.forEach((c, i) => {
      const cx = x + 10 + i * cw, cy = y + h - 20;
      R(ctx, i === dlg.choice ? '#3a2c10' : '#15121f', cx, cy, cw - 6, 15);
      ctx.strokeStyle = i === dlg.choice ? '#ffc93c' : '#555'; ctx.lineWidth = 1; ctx.strokeRect(cx + .5, cy + .5, cw - 7, 14);
      text(c, cx + (cw - 6) / 2, cy + 11, 9, i === dlg.choice ? '#ffc93c' : '#fff', 'bold', null, 'center');
      zones.push({ x: cx, y: cy - 4, w: cw - 6, h: 23, fn: () => { dlg.choice = i; pageDone(); } });
    });
  } else if (dlg.shown >= p.text.length && Math.floor(game.t * 2) % 2) text('▼', x + w - 14, y + h - 7, 8, '#fff');
}

/* ================= Dünya ================= */
let walkT = 0;
function updateWorld(dt) {
  if (stick.dir) { stick.rep -= dt; if (stick.rep <= 0) { pressed.add(stick.dir); stick.rep = .3; } }
  let { x: dx, y: dy, m } = axis();
  if (route && !m) {
    const next = route.path[0];
    if (!next) {
      const t = route.target; route = null;
      if (t) { faceTo(t); talkTo(t); return; }
    } else {
      const gx = next.tx * TILE, gy = next.ty * TILE - 6, ddx = gx - P.x, ddy = gy - P.y, dist = Math.hypot(ddx, ddy);
      if (dist < 1.5) { P.x = gx; P.y = gy; route.path.shift(); checkDoors(); }
      else { dx = ddx / dist; dy = ddy / dist; m = 1; }
    }
  }
  const speed = (held.has('back') ? 105 : 72) * Math.max(m, .45);
  if (m > .15) {
    P.dir = Math.abs(dy) > Math.abs(dx) ? (dy < 0 ? 'up' : 'down') : (dx < 0 ? 'left' : 'right');
    const ox = P.x, oy = P.y, nx = P.x + dx * speed * dt, ny = P.y + dy * speed * dt;
    if (!blocked(nx, P.y)) P.x = nx;
    if (!blocked(P.x, ny)) P.y = ny;
    if (route && Math.hypot(P.x - ox, P.y - oy) < .05) { route.stuck += dt; if (route.stuck > .4) route = null; }
    walkT += dt * Math.max(.6, m);
    if (game.mode === 'world') checkDoors();
  } else walkT = 0;
  if (game.mode === 'world' && hit('ok')) { const e = facingEntity(); if (e) talkTo(e); }
}
function camera() {
  const m = M(), W = m.rows[0].length * TILE, H = m.rows.length * TILE;
  const fit = (p, view, size) => (view >= size ? (size - view) / 2 : Math.min(Math.max(p - view / 2, 0), size - view));
  return { cx: Math.round(fit(P.x + 8, VW, W)), cy: Math.round(fit(P.y + 8, VH, H)) };
}
function drawWorld() {
  const m = M(), { cx, cy } = camera();
  ctx.save(); ctx.setTransform(S, 0, 0, S, -cx * S, -cy * S); ctx.imageSmoothingEnabled = false;
  const x0 = Math.floor(cx / TILE), y0 = Math.floor(cy / TILE);
  for (let ty = y0 - 1; ty <= y0 + VH / TILE + 1; ty++) for (let tx = x0 - 1; tx <= x0 + VW / TILE + 1; tx++) {
    const ch = tileAt(tx, ty);
    if (ch === '~') drawWater(ctx, tx * TILE, ty * TILE, game.t);
    else { const img = tileImage(ch === '#' && m.dark ? 'W' : ch, tx, ty); if (img) ctx.drawImage(img, tx * TILE, ty * TILE); }
  }
  // Dokunup yürürken hedef işareti
  if (route?.path.length) { const g = route.path[route.path.length - 1]; ctx.globalAlpha = .5 + Math.sin(game.t * 8) * .25; ctx.strokeStyle = '#ffe58a'; ctx.lineWidth = 1; ctx.strokeRect(g.tx * TILE + 3.5, g.ty * TILE + 3.5, 9, 9); ctx.globalAlpha = 1; }
  const list = entities().map((e) => ({ y: e.y * TILE + 16, draw: () => drawEntity(e) }));
  list.push({ y: P.y + 16, draw: drawPlayer });
  list.sort((a, b) => a.y - b.y).forEach((o) => o.draw());
  ctx.restore();
  drawAtmosphere(m, cx, cy);
  if (game.mode === 'world' && !route) {
    const e = facingEntity();
    if (e) { ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0); bubble((e.x + entW(e) / 2) * TILE - cx, e.y * TILE - cy - 8, TOUCH ? 'A' : 'Z'); ctx.restore(); }
  }
}
function bubble(x, y, label) {
  const b = Math.sin(game.t * 5) * 1.5;
  R(ctx, '#fff', x - 6, y - 10 + b, 12, 10); R(ctx, '#fff', x - 2, y + b, 4, 2);
  text(label, x, y - 2 + b, 8, '#1a1423', 'bold', null, 'center');
}
function shadowAt(x, y, w) { ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, y, w, 2.5, 0, 0, 7); ctx.fill(); }
function drawPlayer() {
  const frame = walkT ? Math.floor(walkT * 9) % 4 : 0;
  const img = HERO[P.dir === 'left' || P.dir === 'right' ? 'side' : P.dir][frame];
  const x = Math.round(P.x), y = Math.round(P.y) - 4 - (frame % 2 ? 1 : 0);
  shadowAt(P.x + 8, P.y + 16, 6);
  ctx.save();
  if (P.dir === 'left') { ctx.translate(x + 16, y); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0); } else ctx.drawImage(img, x, y);
  ctx.restore();
}
function drawEntity(e) {
  const x = e.x * TILE, y = e.y * TILE, t = game.t, bob = Math.round(Math.sin(t * 3 + e.x) * 1);
  const at = (img, dy = 0) => { shadowAt(x + 8, y + 16, Math.min(7, img.width / 2.2)); ctx.drawImage(img, Math.round(x + 8 - img.width / 2), Math.round(y + 16 - img.height + dy)); };
  switch (e.kind) {
    case 'owl': at(NPC.owl, bob); break;
    case 'elder': at(NPC.elder); break;
    case 'shop': at(NPC.shop); break;
    case 'kid': at(NPC.kid, -Math.abs(Math.round(Math.sin(t * 4) * 2))); break;
    case 'cat': at(NPC.cat); break;
    case 'sign': ctx.drawImage(NPC.sign, x + 1, y + 5); break;
    case 'frog': at(ENEMY.frog, P.flags.kurbaga === 'affedildi' ? -Math.abs(Math.round(Math.sin(t * 5) * 3)) : 0); break;
    case 'beetle': at(ENEMY.beetle, Math.round(Math.sin(t * 12) * .6)); break;
    case 'bat': { const img = ENEMY.bat[Math.floor(t * 6) % 2]; shadowAt(x + 8, y + 16, 5); ctx.drawImage(img, Math.round(x + 8 - img.width / 2), Math.round(y - 2 + Math.sin(t * 3) * 3)); break; }
    case 'shadow': drawShadow(x + 16, y + 4, 14, t, 0); break;
    case 'save': {
      const a = .6 + Math.sin(t * 4) * .4;
      ctx.globalAlpha = .35 * a; ctx.fillStyle = '#ffc93c'; ctx.beginPath(); ctx.arc(x + 8, y + 9, 8, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      starPath(x + 8, y + 9 + bob, 5, '#ffe58a'); break;
    }
  }
}
// Unutuş Gölgesi: kodla çizilen, dalgalanan karanlık; tek göz; etrafında dönen soru işaretleri
function drawShadow(cx, cy, r, t, mercy) {
  ctx.save();
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + t * .7, rr = r * (.55 + .2 * Math.sin(t * 2 + i));
    ctx.fillStyle = i % 2 ? '#1b1026' : '#26173a';
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r * .35, cy + Math.sin(a) * r * .3, rr, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#120a1c'; ctx.beginPath(); ctx.arc(cx, cy, r * .72, 0, 7); ctx.fill();
  ctx.fillStyle = '#3a2258';
  for (let i = 0; i < 5; i++) { const p = (t * .6 + i / 5) % 1; ctx.globalAlpha = 1 - p; ctx.fillRect(cx - r * .6 + i * r * .3, cy - r * .5 - p * r * 1.2, Math.max(1, r * .12), Math.max(1, r * .12)); }
  ctx.globalAlpha = 1;
  const open = Math.sin(t * .9) > -.95 ? 1 : .2;
  ctx.fillStyle = mercy >= 100 ? '#ffe58a' : '#efe6ff'; ctx.beginPath(); ctx.ellipse(cx, cy - r * .08, r * .3, r * .2 * open, 0, 0, 7); ctx.fill();
  ctx.fillStyle = mercy >= 100 ? '#c58b52' : '#8b4dff'; ctx.beginPath(); ctx.arc(cx + Math.sin(t) * r * .08, cy - r * .08, r * .11 * open, 0, 7); ctx.fill();
  for (let i = 0; i < 3; i++) { const a = t * 1.3 + i * 2.1; text('?', cx + Math.cos(a) * r * 1.15, cy + Math.sin(a) * r * .55 + 3, Math.max(6, r * .45), '#a46bf0', 'bold', null, 'center'); }
  ctx.restore();
}

/* ================= Atmosfer: renk tonu, karanlık ve ışık, parçacıklar ================= */
let parts = [];
function resetParticles() {
  const kind = M().particles; parts = [];
  const n = REDUCED ? 8 : kind === 'dust' ? 26 : kind === 'fireflies' ? 22 : 30;
  for (let i = 0; i < n; i++) parts.push({ x: Math.random(), y: Math.random(), ph: Math.random() * 7, s: .4 + Math.random() * .6 });
}
resetParticles();
function drawAtmosphere(m, cx, cy) {
  ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0);
  if (m.tint) { ctx.fillStyle = m.tint; ctx.fillRect(0, 0, VW, VH); }
  ctx.restore();
  if (m.dark) {
    // Karanlık: ekranı kapla, ışık kaynaklarında delik aç (destination-out), sonra renkli parıltı ekle.
    lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, light.width, light.height);
    lctx.fillStyle = `rgba(6,3,14,${m.dark})`; lctx.fillRect(0, 0, light.width, light.height);
    lctx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r) => { const g = lctx.createRadialGradient(x * S, y * S, 0, x * S, y * S, r * S); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.55, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); lctx.fillStyle = g; lctx.fillRect((x - r) * S, (y - r) * S, r * 2 * S, r * 2 * S); };
    hole(P.x + 8 - cx, P.y + 8 - cy, 62 + Math.sin(game.t * 3) * 2);
    const glows = [];
    const x0 = Math.floor(cx / TILE) - 3, y0 = Math.floor(cy / TILE) - 3;
    for (let ty = y0; ty < y0 + VH / TILE + 6; ty++) for (let tx = x0; tx < x0 + VW / TILE + 6; tx++) {
      const Lt = LIGHTS[tileAt(tx, ty)]; if (!Lt) continue;
      const r = Lt.r * (1 + Math.sin(game.t * 7 + tx * 3) * .05);
      const lx = tx * TILE + 8 - cx, ly = ty * TILE + 8 - cy;
      hole(lx, ly, r); glows.push([lx, ly, r * .7, Lt.color]);
    }
    for (const e of entities()) if (e.kind === 'save' || e.kind === 'shadow') { const lx = (e.x + entW(e) / 2) * TILE - cx, ly = e.y * TILE + 8 - cy; hole(lx, ly, e.kind === 'save' ? 30 : 40); glows.push([lx, ly, 20, e.kind === 'save' ? 'rgba(255,220,120,' : 'rgba(160,90,255,']); }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(light, 0, 0);
    ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0); ctx.globalCompositeOperation = 'lighter';
    for (const [x, y, r, col] of glows) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col + '.22)'); g.addColorStop(1, col + '0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
    ctx.restore();
  }
  // Parçacıklar ekran uzayında; kamera kayınca hafifçe paralaks yaparlar.
  ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0);
  const kind = m.particles, t = game.t, W = VW + 40, H = VH + 40;
  for (const p of parts) {
    let x = ((p.x * W - cx * .15 * p.s) % W + W) % W - 20;
    let y = ((p.y * H - cy * .15 * p.s) % H + H) % H - 20;
    if (kind === 'dust') { p.y -= .00007 * p.s; x += Math.sin(t * .5 + p.ph) * 4; ctx.fillStyle = `rgba(255,236,190,${.18 + .12 * Math.sin(t + p.ph)})`; ctx.fillRect(x, y, 1, 1); }
    else if (kind === 'fireflies') { x += Math.sin(t * .7 + p.ph) * 10; y += Math.cos(t * .5 + p.ph * 2) * 8; const a = Math.max(0, Math.sin(t * 2 + p.ph)); ctx.fillStyle = `rgba(220,255,120,${a * .8})`; ctx.fillRect(x, y, 1.5, 1.5); ctx.fillStyle = `rgba(220,255,120,${a * .15})`; ctx.fillRect(x - 2, y - 2, 5.5, 5.5); }
    else if (kind === 'sparks') { p.y -= .0003 * p.s; ctx.fillStyle = p.ph > 3.5 ? `rgba(160,110,255,${.5 * p.s})` : `rgba(110,210,255,${.5 * p.s})`; ctx.fillRect(x + Math.sin(t + p.ph) * 3, y, 1, 1); }
  }
  ctx.restore();
}

/* ================= Savaş ================= */
const B = {};
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function startBattle(id) {
  const def = BATTLES[id];
  Object.assign(B, { id, def, hp: def.hp, mercy: 0, phase: 'intro', sel: 0, sub: 0, used: {}, deck: shuffle(def.questions), qi: 0, quiz: null,
    hard: false, msg: def.intro, shown: 0, shake: 0, flash: 0, dmgText: null, bullets: [], token: { x: 0, y: 0 }, inv: 0, timer: 0, enemyHit: 0, fx: [], turn: 0 });
  // Karşılaşma geçişi: ekran yanıp söner, şeritler kapanır, savaş açılır
  game.mode = 'encounter'; game.enc = 0;
  route = null; setStick(0, 0);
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
function burst(x, y, color, n = 14) { if (REDUCED) n = 4; for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 30 + Math.random() * 70; B.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: .6 + Math.random() * .3, color }); } }
function answer(i) {
  const qz = B.quiz; if (qz.answered !== null) return;
  qz.answered = i;
  const ok = i === qz.right, L = battleLayout();
  if (ok) reportXp({ event: 'answer' });
  setTimeout(() => {
    if (qz.purpose === 'attack') {
      if (ok) {
        const dmg = Math.round((7 + qz.left / 3) * hero.bonus);
        B.hp = Math.max(0, B.hp - dmg); B.shake = .35; B.enemyHit = .5; B.dmgText = { v: dmg, t: 1 }; B.hard = false;
        burst(VW / 2, L.enemyY, '#ffe58a', 18);
        if (B.hp <= 0) return battleText(`Doğru! ${B.def.name} yere serildi.`, () => endBattle('yenildi'));
        battleText(`Doğru! ${dmg} hasar verdin.${hero.bonus > 1 ? ` (${hero.cls} bonusu)` : ''} Bilgin saldırısını da zayıflattı.`, enemyTurn);
      } else { B.hard = true; battleText(`Yanlış… Doğrusu "${qz.opts[qz.right]}". ${B.def.name} cesaretlendi!`, enemyTurn); }
    } else if (ok) {
      const act = B.def.acts.find((a) => a.question);
      B.mercy = Math.min(100, B.mercy + (act?.mercy || 40)); B.hard = false; burst(VW / 2, L.enemyY, '#ffc93c', 10);
      battleText(`Birlikte doğru cevabı buldunuz: "${qz.opts[qz.right]}".` + (B.mercy >= 100 ? ' Artık affedebilirsin!' : ''), enemyTurn);
    } else { B.hard = true; battleText(`İkiniz de bilemediniz. Doğrusu "${qz.opts[qz.right]}".`, enemyTurn); }
  }, i < 0 ? 0 : 650);
}
function enemyTurn() {
  const L = battleLayout(), bw = Math.min(B.def.boss ? 150 : 128, VW - 24), bh = Math.min(84, L.boxH - 8);
  B.phase = 'dodge'; B.turn++;
  B.box = { x: Math.round((VW - bw) / 2), y: Math.round(L.boxTop + (L.boxH - bh) / 2), w: bw, h: bh };
  B.token = { x: B.box.x + bw / 2, y: B.box.y + bh / 2 };
  const pats = B.def.patterns;
  B.pats = [pats[(B.turn - 1) % pats.length]];
  if (B.def.boss && B.hp < B.def.hp / 2) B.pats.push(pats[(B.turn + 1) % pats.length]);
  B.bullets = []; B.acc = {}; B.inv = 0; B.timer = B.dur = (B.hard ? 7 : 5) + (B.def.boss ? 1 : 0);
  say('Kaçın! Yıldızı hareket ettir' + (TOUCH ? ': ekranda parmağını sürükle ya da joystick kullan.' : ': yön tuşları.'));
}
function endDodge() {
  B.bullets = [];
  if (P.hp <= 0) return battleText('Gözlerin karardı… Son kayıt noktasına dönüyorsun.', () => { P = load(); P.hp = P.maxHp; leaveBattle(); });
  const idle = B.mercy >= 100 ? B.def.calm : B.def.idle[Math.floor(Math.random() * B.def.idle.length)];
  battleText(idle, () => { B.phase = 'menu'; });
}
function endBattle(result) {
  P.flags[B.def.flag] = result;
  reportXp({ event: 'battle', id: B.id, result });
  const r = result === 'affedildi' ? B.def.spare : B.def.win;
  P.gold += r.gold; P.xp += r.xp;
  let up = false;
  while (P.lv < LEVELS.length && P.xp >= LEVELS[P.lv]) { P.lv++; P.maxHp += 4; P.hp = P.maxHp; up = true; }
  const boss = B.def.boss;
  const stone = boss ? '' : ` Bilgi Taşı kazandın (${STONES(P.flags)}/3).`;
  battleText(`Kazandın! ${r.xp} XP ve ${r.gold} altın.${stone}${up ? ` Seviye ${P.lv}!` : ''}`, () => leaveBattle(boss ? playEnding : null));
}
function leaveBattle(then) { game.fadeTo = 1; game.after = () => { game.mode = 'world'; game.fadeTo = 0; save(); then?.(); }; }
function playEnding() { reportXp({ event: 'ending' }); openDialog(ENDING(P), () => { game.mode = 'credits'; game.credits = 0; save(); }); }

// Savaş ekranı yerleşimi: geniş ekranda tek sıra menü, dar ekranda 2×2 menü; kısa ekranda küçük düşman.
function battleLayout() {
  const narrow = VW < 240, compact = narrow || VW < 300 || VH < 230, btnH = narrow ? (TOUCH ? 26 : 22) : (TOUCH ? 24 : 20), rows = narrow ? 2 : 1;
  const menuTop = VH - 6 - rows * btnH - (rows - 1) * 4;
  const statY = menuTop - 8;
  const k = compact ? (VH < 230 ? .75 : .8) : 1;
  const boxTop = Math.round(108 * k);
  return { narrow, compact, btnH, menuTop, statY, k, boxTop, boxH: statY - 14 - boxTop, enemyY: Math.round(50 * k) };
}
function updateBattle(dt) {
  B.shake = Math.max(0, B.shake - dt); B.flash = Math.max(0, B.flash - dt * 3); B.enemyHit = Math.max(0, B.enemyHit - dt);
  if (B.dmgText) { B.dmgText.t -= dt; if (B.dmgText.t <= 0) B.dmgText = null; }
  for (const f of B.fx) { f.life -= dt; f.vy += 160 * dt; f.x += f.vx * dt; f.y += f.vy * dt; }
  B.fx = B.fx.filter((f) => f.life > 0);
  if (stick.dir && B.phase !== 'dodge') { stick.rep -= dt; if (stick.rep <= 0) { pressed.add(stick.dir); stick.rep = .3; } }
  const L = battleLayout();
  if (B.phase === 'intro') { B.shown += dt * 45; if (hit('ok') || B.shown > B.msg.length + 30) B.phase = 'menu'; return; }
  if (B.phase === 'text') {
    B.shown = Math.min(B.msg.length, B.shown + dt * (REDUCED ? 999 : 48));
    if (hit('ok') || hit('back')) { if (B.shown < B.msg.length) B.shown = B.msg.length; else B.next?.(); }
    return;
  }
  if (B.phase === 'menu') {
    if (hit('left')) B.sel = (B.sel + 3) % 4; if (hit('right')) B.sel = (B.sel + 1) % 4;
    if (L.narrow && (hit('up') || hit('down'))) B.sel ^= 2;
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
      if (L.narrow) { if (hit('up') || hit('left')) qz.sel = (qz.sel + 3) % 4; if (hit('down') || hit('right')) qz.sel = (qz.sel + 1) % 4; }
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
    const allSpared = ['kurbaga', 'bocek', 'yarasa'].every((k) => P.flags[k] === 'affedildi');
    B.subList = B.def.acts.filter((a) => !(a.once && B.used[a.id]) && !(a.needsAllSpared && !allSpared)).map((a) => ({
      label: a.label + (a.needs && !P.flags[a.needs] ? ' (yok)' : ''),
      fn: () => {
        if (a.needs && !P.flags[a.needs]) return battleText('Verecek bir kitabın yok. Kütüphanedeki baykuşa uğramalıydın.', () => { B.phase = 'menu'; });
        B.used[a.id] = true;
        if (a.question) return battleText(a.text, () => askQuestion('mercy'));
        B.mercy = Math.max(0, Math.min(100, B.mercy + a.mercy));
        battleText(a.text + (B.mercy >= 100 ? ' Artık affedebilirsin!' : ''), enemyTurn);
      },
    }));
    B.phase = 'sub'; B.sub = 0; return;
  }
  if (i === 2) {
    const items = P.items.filter((it) => it.count > 0);
    if (!items.length) return battleText('Çantan boş. Retro Köyü\'nde Nergis\'ten alışveriş yapabilirsin.', () => { B.phase = 'menu'; });
    B.subList = items.map((it) => ({ label: `${it.name} ×${it.count}`, fn: () => {
      it.count--; P.hp = Math.min(P.maxHp, P.hp + it.heal);
      battleText(`${it.name} afiyetle bitti. ${it.heal} can yeniledin.`, enemyTurn);
    } }));
    B.phase = 'sub'; B.sub = 0; return;
  }
  if (B.mercy >= 100) return battleText(`${B.def.name} affedildi. Sana minnetle bakıyor.`, () => endBattle('affedildi'));
  battleText(`${B.def.name} seni dinlemiyor. Önce onunla KONUŞ.`, enemyTurn);
}

/* ---- Kaçınma desenleri ---- */
function tick(name, dt, every) { B.acc[name] = (B.acc[name] ?? every * .5) - dt; if (B.acc[name] <= 0) { B.acc[name] += every; return true; } return false; }
const PATTERNS = {
  rain(b, dt, k) { if (tick('rain', dt, .5 / k)) B.bullets.push({ kind: 'q', x: b.x + 6 + Math.random() * (b.w - 12), y: b.y - 6, vx: 0, vy: 42 + Math.random() * 35 * k }); },
  fly(b, dt, k) { if (tick('fly', dt, .7 / k)) { const l = Math.random() < .5; B.bullets.push({ kind: 'fly', x: l ? b.x - 6 : b.x + b.w + 6, y: b.y + 8 + Math.random() * (b.h - 16), vx: (l ? 1 : -1) * (55 + 15 * k), vy: 0, ph: Math.random() * 6 }); } },
  ring(b, dt, k) { if (tick('ring', dt, 1.5 / k)) B.bullets.push({ kind: 'warn', x: b.x + 14 + Math.random() * (b.w - 28), y: b.y + 12 + Math.random() * (b.h - 24), life: .7, max: .7, then: 'ring' }); },
  bounce(b, dt, k) { if (B.bullets.filter((x) => x.kind === 'cart').length < 1 + Math.round(k) && tick('bounce', dt, .9)) { const a = Math.random() * 7; B.bullets.push({ kind: 'cart', x: b.x + 8, y: b.y + 8, vx: Math.cos(a) * 50 * k, vy: Math.sin(a) * 50 * k }); } },
  laser(b, dt, k) {
    if (tick('laser', dt, 1.2 / k)) {
      const v = Math.random() < .5;
      const at = v ? Math.min(b.x + b.w - 6, Math.max(b.x + 6, B.token.x + (Math.random() - .5) * 30)) : Math.min(b.y + b.h - 6, Math.max(b.y + 6, B.token.y + (Math.random() - .5) * 20));
      B.bullets.push({ kind: 'laser', v, at, life: 1.05, warn: .7 });
    }
  },
  spiral(b, dt, k) {
    B.acc.spA = (B.acc.spA || 0) + dt * 2.4;
    if (tick('spiral', dt, .16 / k)) { const cx = b.x + b.w / 2, cy = b.y + 4; for (const off of [0, Math.PI]) { const a = B.acc.spA + off; B.bullets.push({ kind: 'dot', x: cx, y: cy, vx: Math.cos(a) * 44, vy: Math.abs(Math.sin(a)) * 44 + 8 }); } }
  },
};
function updateDodge(dt) {
  const b = B.box, t = B.token, a = axis(), sp = 88;
  t.x = Math.min(b.x + b.w - 5, Math.max(b.x + 5, t.x + a.x * sp * dt));
  t.y = Math.min(b.y + b.h - 5, Math.max(b.y + 5, t.y + a.y * sp * dt));
  B.timer -= dt; B.inv = Math.max(0, B.inv - dt);
  const k = (B.hard ? 1.45 : 1) * (B.def.boss ? 1.15 : 1);
  if (B.timer > .7) for (const p of B.pats) PATTERNS[p](b, dt, k);
  const add = [];
  for (const bl of B.bullets) {
    if (bl.life !== undefined) {
      bl.life -= dt;
      if (bl.life <= 0) {
        bl.dead = true;
        if (bl.then === 'ring') { const n = 10, gap = Math.floor(Math.random() * n); for (let i = 0; i < n; i++) if (i !== gap && i !== (gap + 1) % n) { const a2 = i / n * Math.PI * 2; add.push({ kind: 'dot', x: bl.x, y: bl.y, vx: Math.cos(a2) * 46, vy: Math.sin(a2) * 46 }); } }
        continue;
      }
    }
    if (bl.kind === 'laser') { if (bl.life <= 1.05 - bl.warn && !B.inv && (bl.v ? Math.abs(t.x - bl.at) < 4 : Math.abs(t.y - bl.at) < 4)) hurt(B.hard ? 4 : 3); continue; }
    if (bl.kind === 'warn') continue;
    bl.x += bl.vx * dt; bl.y += bl.vy * dt;
    if (bl.kind === 'fly') { bl.ph += dt * 6; bl.y += Math.sin(bl.ph) * 30 * dt; }
    if (bl.kind === 'cart') {
      if (bl.x < b.x + 6 || bl.x > b.x + b.w - 6) bl.vx *= -1; if (bl.y < b.y + 6 || bl.y > b.y + b.h - 6) bl.vy *= -1;
      bl.x = Math.min(b.x + b.w - 6, Math.max(b.x + 6, bl.x)); bl.y = Math.min(b.y + b.h - 6, Math.max(b.y + 6, bl.y));
    }
    const r = bl.kind === 'cart' ? 7 : 5;
    if (!B.inv && Math.hypot(bl.x - t.x, bl.y - t.y) < r) { hurt(B.hard ? 4 : 3); if (bl.kind !== 'cart') bl.dead = true; }
  }
  B.bullets = B.bullets.concat(add).filter((bl) => !bl.dead && (bl.kind === 'laser' || bl.kind === 'warn' || (bl.y < b.y + b.h + 12 && bl.y > b.y - 14 && bl.x > b.x - 14 && bl.x < b.x + b.w + 14)));
  if (B.timer <= 0) endDodge();
}
function hurt(dmg) {
  P.hp = Math.max(0, P.hp - dmg); B.inv = .9; B.flash = 1; B.shake = .2;
  navigator.vibrate?.(40);
  say(`${dmg} hasar aldın. Can ${P.hp}.`);
  if (P.hp <= 0) B.timer = 0;
}

/* ---- Savaş çizimi ---- */
function drawBattleBg(kind, L) {
  const top = L.boxTop - 4, t = game.t;
  const grad = (stops) => { const g = ctx.createLinearGradient(0, 0, 0, top); stops.forEach(([o, c]) => g.addColorStop(o, c)); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, top); };
  if (kind === 'garden') {
    grad([[0, '#0d1b2a'], [1, '#1d3a2a']]);
    for (let i = 0; i < 18; i++) R(ctx, '#ffffff55', (i * 53 + 7) % VW, (i * 29) % (top * .5), 1, 1);
    ctx.fillStyle = '#16301f'; ctx.beginPath(); ctx.moveTo(0, top); for (let x = 0; x <= VW; x += 8) ctx.lineTo(x, top - 18 - Math.sin(x * .03) * 8); ctx.lineTo(VW, top); ctx.fill();
    for (let x = 0; x < VW; x += 3) R(ctx, '#1f4a2a', x, top - 6 - (x * 7 % 5), 1, 6 + (x * 7 % 5));
  } else if (kind === 'village') {
    grad([[0, '#2a1640'], [.6, '#a0453a'], [1, '#e08a3a']]);
    ctx.fillStyle = '#1b1222';
    for (let x = -10; x < VW; x += 46) {
      const h = 22 + Math.abs(x * 13 % 12);
      R(ctx, '#1b1222', x, top - h, 34, h); ctx.fillStyle = '#1b1222';
      ctx.beginPath(); ctx.moveTo(x - 4, top - h); ctx.lineTo(x + 17, top - h - 14); ctx.lineTo(x + 38, top - h); ctx.fill();
      R(ctx, Math.sin(t * 2 + x) > -.6 ? '#ffd76a' : '#6a4a20', x + 12, top - h + 8, 6, 6);
    }
  } else if (kind === 'cave') {
    grad([[0, '#07060c'], [1, '#1a1426']]);
    ctx.fillStyle = '#0c0a12'; for (let x = 0; x < VW; x += 14) { const h = 10 + (x * 17 % 22); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 7, h); ctx.lineTo(x + 14, 0); ctx.fill(); }
    for (let i = 0; i < 6; i++) { const x = (i * 71 + 20) % VW, y = top - 6, a = .5 + Math.sin(t * 2 + i) * .3; ctx.fillStyle = `rgba(110,210,255,${a})`; ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.lineTo(x + 4, y); ctx.lineTo(x - 4, y); ctx.fill(); }
  } else {
    grad([[0, '#0a0612'], [1, '#2a1640']]);
    for (let x = 12; x < VW; x += 56) { R(ctx, '#1a1226', x, 10, 14, top - 10); R(ctx, '#251a36', x + 2, 10, 3, top - 10); }
    for (let i = 0; i < 12; i++) { const p = (t * .15 + i / 12) % 1; text('?', (i * 37) % VW, top - p * top, 7, `rgba(164,107,240,${.5 * (1 - p)})`, 'bold'); }
  }
}
function drawEnemy(cx, cy, k) {
  const d = B.def, t = game.t, breathe = 1 + Math.sin(t * 2.5) * .03;
  if (d.sprite === 'shadow') { drawShadow(cx, cy, 34 * k, t, B.mercy); return; }
  const img = d.sprite === 'bat' ? ENEMY.bat[Math.floor(t * 6) % 2] : ENEMY[d.sprite];
  const sc = (d.sprite === 'bat' ? 3.2 : 4) * k, w = img.width * sc, h = img.height * sc * breathe;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(cx, cy + img.height * sc / 2 + 2, w * .4, 3, 0, 0, 7); ctx.fill();
  ctx.drawImage(img, cx - w / 2, cy + (d.sprite === 'bat' ? Math.sin(t * 3) * 4 : 0) - h / 2 + (img.height * sc - h) / 2, w, h);
}
function drawBattle() {
  const L = battleLayout(), cx = VW / 2, k = L.k;
  ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0);
  R(ctx, '#000', 0, 0, VW, VH);
  drawBattleBg(B.def.bg, L);
  const sx = B.shake && !REDUCED ? (Math.random() - .5) * 6 : 0;
  ctx.globalAlpha = B.enemyHit ? (Math.floor(B.enemyHit * 20) % 2 ? .3 : 1) : 1;
  if (!(B.hp <= 0 && B.phase === 'text')) drawEnemy(cx + sx, L.enemyY, k);
  ctx.globalAlpha = 1;
  for (const f of B.fx) { ctx.globalAlpha = Math.min(1, f.life * 2); R(ctx, f.color, f.x - 1, f.y - 1, 2.5, 2.5); }
  ctx.globalAlpha = 1;
  text(B.def.name, cx, 14, 9, B.mercy >= 100 ? '#ffc93c' : '#fff', 'bold', '#000', 'center');
  const by = Math.round(86 * k), bw = Math.min(110, VW - 80), bx = cx - bw / 2 + 10;
  ctx.globalAlpha = .6; R(ctx, '#000', bx - 34, by - 3, bw + 40, 17); ctx.globalAlpha = 1;
  bar(bx, by, bw, 5, B.hp / B.def.hp, B.hp / B.def.hp < .3 ? '#ff5b6e' : '#58d26a', '#5a1a1a');
  bar(bx, by + 8, bw, 3, B.mercy / 100, '#ffc93c', '#332a10');
  text('CAN', bx - 6, by + 5, 6, '#ddd', 'bold', null, 'right'); text('BARIŞ', bx - 6, by + 12, 6, '#ddd', 'bold', null, 'right');
  if (B.dmgText) text(String(B.dmgText.v), cx + 40 * k, 40 * k - (1 - B.dmgText.t) * 14, 14, '#ff5b6e', 'bold', '#000');

  const top = L.boxTop, bx2 = 8, bw2 = VW - 16;
  const tall = L.compact && (B.phase === 'question' || B.phase === 'sub');
  if (tall) L.boxH = VH - 8 - top;
  if (B.phase === 'dodge') {
    const b = B.box; box(b.x, b.y, b.w, b.h);
    ctx.save(); ctx.beginPath(); ctx.rect(b.x + 2, b.y + 2, b.w - 4, b.h - 4); ctx.clip();
    for (const bl of B.bullets) {
      if (bl.kind === 'q') text('?', bl.x, bl.y + 4, 11, '#fff', 'bold', null, 'center');
      else if (bl.kind === 'fly') { R(ctx, '#c9e8a0', bl.x - 2, bl.y - 2, 4, 4); R(ctx, '#ffffffaa', bl.x - 4 + (Math.sin(bl.ph * 3) > 0 ? 0 : 1), bl.y - 4, 3, 2); }
      else if (bl.kind === 'dot') { ctx.fillStyle = B.def.bg === 'throne' ? '#b98bff' : '#9fe3ff'; ctx.beginPath(); ctx.arc(bl.x, bl.y, 2.5, 0, 7); ctx.fill(); }
      else if (bl.kind === 'cart') { R(ctx, '#8d8a9a', bl.x - 6, bl.y - 5, 12, 10); R(ctx, '#d94f4f', bl.x - 4, bl.y - 3, 8, 5); R(ctx, '#e9b44c', bl.x - 5, bl.y + 4, 10, 1); }
      else if (bl.kind === 'warn') { ctx.strokeStyle = `rgba(255,90,110,${.4 + Math.sin(game.t * 30) * .3})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(bl.x, bl.y, 6 + (1 - bl.life / bl.max) * 4, 0, 7); ctx.stroke(); }
      else if (bl.kind === 'laser') {
        const active = bl.life <= 1.05 - bl.warn;
        ctx.fillStyle = active ? '#fff' : `rgba(255,90,110,${.35 + Math.sin(game.t * 30) * .25})`;
        const th = active ? 6 : 1;
        if (bl.v) ctx.fillRect(bl.at - th / 2, b.y, th, b.h); else ctx.fillRect(b.x, bl.at - th / 2, b.w, th);
        if (active) { ctx.fillStyle = '#ff5b6e66'; if (bl.v) ctx.fillRect(bl.at - 5, b.y, 10, b.h); else ctx.fillRect(b.x, bl.at - 5, b.w, 10); }
      }
    }
    ctx.restore();
    if (!(B.inv && Math.floor(B.inv * 12) % 2)) starPath(B.token.x, B.token.y, 4, '#ffe58a');
    bar(b.x, b.y + b.h + 3, b.w, 2, Math.max(0, B.timer) / B.dur, '#ffffff88', '#ffffff11');
    if (TOUCH && B.turn === 1 && B.timer > B.dur - 1.8) text('Parmağını sürükle', VW / 2, b.y - 5, 8, '#ffe58a', 'bold', '#000', 'center');
  } else {
    box(bx2, top, bw2, L.boxH);
    if (B.phase === 'question') drawQuestion(L);
    else if (B.phase === 'sub') {
      const rowH = TOUCH ? 22 : 16;
      B.subList.forEach((it, i) => {
        const y = top + 20 + i * rowH;
        if (TOUCH) R(ctx, i === B.sub ? '#3a2c10' : '#15121f', bx2 + 8, y - 13, bw2 - 16, rowH - 4);
        if (i === B.sub) starPath(bx2 + 18, y - 3, 3, '#ffe58a');
        text(it.label, bx2 + 28, y, 9, i === B.sub ? '#ffc93c' : '#fff', 'bold');
        zones.push({ x: bx2 + 6, y: y - 14, w: bw2 - 12, h: rowH, fn: () => { B.sub = i; it.fn(); } });
      });
      const gy = top + L.boxH - 20;
      R(ctx, '#15121f', bx2 + bw2 - 62, gy, 54, 14); text('‹ Geri', bx2 + bw2 - 35, gy + 10, 8, '#bbb', 'bold', null, 'center');
      zones.push({ x: bx2 + bw2 - 66, y: gy - 4, w: 62, h: 22, fn: () => { B.phase = 'menu'; } });
    } else {
      const msg = B.phase === 'menu' ? (B.mercy >= 100 ? B.def.calm : 'Ne yapacaksın?') : B.msg;
      wrap('• ' + msg.slice(0, B.phase === 'menu' ? 999 : Math.floor(B.shown)), bx2 + 12, top + 20, bw2 - 24, 9, '#fff', 12);
      if (B.phase === 'text' && B.shown >= B.msg.length && Math.floor(game.t * 2) % 2) text('▼', bx2 + bw2 - 12, top + L.boxH - 6, 8, '#fff');
    }
  }
  if (!tall) {
    const sy = L.statY, hpW = L.narrow ? Math.max(30, VW - 168) : 60;
    text(L.narrow ? `SV ${P.lv}` : `${hero.name}  SV ${P.lv}`, 12, sy, 8, '#fff', 'bold');
    const hx = L.narrow ? 70 : 150;
    text('CAN', hx - 4, sy, 7, '#fff', 'bold', null, 'right');
    bar(hx, sy - 7, hpW, 8, P.hp / P.maxHp, '#ffc93c', '#7a1a1a');
    text(`${P.hp}/${P.maxHp}`, hx + hpW + 6, sy, 8, '#fff', 'bold');
    const cols = L.narrow ? 2 : 4, gap = L.narrow ? 6 : 8, w = (VW - 16 - gap * (cols - 1)) / cols;
    MENU.forEach((m, i) => {
      const x = 8 + (i % cols) * (w + gap), y = L.menuTop + Math.floor(i / cols) * (L.btnH + 4), on = B.phase === 'menu' && B.sel === i;
      const dim = B.phase !== 'menu', ready = i === 3 && B.mercy >= 100;
      R(ctx, on ? '#2a1d08' : '#000', x, y, w, L.btnH);
      ctx.strokeStyle = on || ready ? '#ffc93c' : dim ? '#6b3a1c' : '#e07b39'; ctx.lineWidth = 1.5; ctx.strokeRect(x + .5, y + .5, w - 1, L.btnH - 1);
      if (on) starPath(x + 10, y + L.btnH / 2, 3.5, '#ffe58a');
      text(m, x + w / 2 + 4, y + L.btnH / 2 + 3.5, 9, on || ready ? '#ffc93c' : dim ? '#6b3a1c' : '#e07b39', 'bold', null, 'center');
      zones.push({ x, y, w, h: L.btnH, fn: () => { if (B.phase === 'menu') chooseMenu(i); } });
    });
  }
  if (B.flash && !REDUCED) { ctx.globalAlpha = B.flash * .35; R(ctx, '#ff3040', 0, 0, VW, VH); ctx.globalAlpha = 1; }
  ctx.restore();
}
function drawQuestion(L) {
  const qz = B.quiz, x0 = 8, w0 = VW - 16, top = L.boxTop;
  bar(x0 + 4, top + 3, w0 - 8, 2, Math.max(0, qz.left) / 15, qz.left < 5 ? '#ff5b6e' : '#58d26a', '#ffffff11');
  const lines = wrap(qz.q, x0 + 10, top + 18, w0 - 20, 9, '#fff', 11);
  const oy = top + 18 + lines * 11 + 6;
  const two = !L.narrow, colW = two ? (w0 - 28) / 2 : w0 - 28;
  const rowH = two ? (TOUCH ? 20 : 18) : (TOUCH ? 19 : 15);
  qz.opts.forEach((o, i) => {
    const x = x0 + 18 + (two ? (i % 2) * (colW + 4) : 0), y = oy + (two ? Math.floor(i / 2) * rowH : i * rowH);
    let col = i === qz.sel ? '#ffc93c' : '#fff';
    if (qz.answered !== null) { if (i === qz.right) col = '#58d26a'; else if (i === qz.answered) col = '#ff5b6e'; }
    if (TOUCH) R(ctx, i === qz.sel && qz.answered === null ? '#3a2c10' : '#15121f', x - 12, y - 11, colW + 2, rowH - 3);
    if (i === qz.sel && qz.answered === null) starPath(x - 7, y - 3, 3, '#ffe58a');
    wrap(o, x, y, colW - 6, 8.5, col, 10, 'bold');
    zones.push({ x: x - 12, y: y - 12, w: colW + 6, h: rowH, fn: () => { if (qz.answered === null) { qz.sel = i; answer(i); } } });
  });
}

/* ================= Çizim yardımcıları ================= */
function R(g, col, x, y, w, h) { g.fillStyle = col; g.fillRect(x, y, w, h); }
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

/* ================= HUD, karşılaşma geçişi, jenerik ================= */
function drawHud() {
  ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0);
  ctx.globalAlpha = .72; R(ctx, '#000', 4, 4, 122, 15); ctx.globalAlpha = 1;
  text(`SV${P.lv}`, 8, 14.5, 7, '#ffc93c', 'bold');
  bar(28, 8, 34, 6, P.hp / P.maxHp, '#ffc93c', '#7a1a1a');
  R(ctx, '#e9b44c', 67, 9, 3, 4); text(`${P.gold}`, 72, 14.5, 7, '#fff', 'bold');
  ['kurbaga', 'bocek', 'yarasa'].forEach((k, i) => {
    const x = 99 + i * 9, y = 11.5;
    ctx.fillStyle = P.flags[k] ? ['#58d26a', '#e9b44c', '#6fd4ff'][i] : '#333';
    ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + 3, y); ctx.lineTo(x, y + 4); ctx.lineTo(x - 3, y); ctx.fill();
  });
  if (game.banner.t > 0) {
    const a = Math.max(0, Math.min(1, game.banner.t, (2.6 - game.banner.t) * 3));
    ctx.globalAlpha = a; const bw = Math.min(VW - 20, game.banner.text.length * 6.2 + 24);
    ctx.globalAlpha = a * .8; R(ctx, '#000', VW / 2 - bw / 2, 26, bw, 18); ctx.globalAlpha = a;
    ctx.strokeStyle = '#ffc93c'; ctx.lineWidth = 1; ctx.strokeRect(VW / 2 - bw / 2 + .5, 26.5, bw - 1, 17);
    text(game.banner.text, VW / 2, 38.5, 9, '#ffe58a', 'bold', null, 'center'); ctx.globalAlpha = 1;
  }
  ctx.restore();
}
function drawEncounter() {
  drawWorld();
  ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0);
  const { cx, cy } = camera();
  if (game.enc < .6) {
    text('!', P.x + 8 - cx, P.y - 8 - cy, 14, '#ff5b6e', 'bold', '#000', 'center');
    if (Math.floor(game.enc * 10) % 2 === 0) { ctx.globalAlpha = .7; R(ctx, '#fff', 0, 0, VW, VH); ctx.globalAlpha = 1; }
  } else {
    const p = Math.min(1, (game.enc - .6) / .4);
    for (let y = 0; y < VH; y += 12) { R(ctx, '#000', 0, y, VW * p, 6); R(ctx, '#000', VW * (1 - p), y + 6, VW * p, 6); }
  }
  ctx.restore();
}
function drawCredits() {
  ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0);
  R(ctx, '#000', 0, 0, VW, VH);
  const son = P.flags.son === 'baris' ? 'BARIŞ SONU' : P.flags.son === 'denge' ? 'DENGE SONU' : 'SESSİZ SON';
  const lines = ['OYUNBİLGİ', 'Unutuş Gölgesi', '', son, '', `Seviye ${P.lv} · ${P.gold} altın`, '', 'Kütüphane seni bekliyor.', '', TOUCH ? 'Devam etmek için dokun' : 'Devam etmek için Z'];
  const y0 = VH + 10 - Math.min(game.credits * 28, VH / 2 + lines.length * 7 + 10);
  lines.forEach((l, i) => text(l, VW / 2, y0 + i * 14, i === 0 ? 14 : 9, i === 3 ? '#ffc93c' : '#fff', 'bold', null, 'center'));
  for (let i = 0; i < 30; i++) { const p = (game.t * .05 + i / 30) % 1; R(ctx, i % 3 ? '#6fd4ff55' : '#ffc93c55', (i * 47) % VW, VH - p * VH, 1, 1); }
  ctx.restore();
}

/* ================= Döngü ================= */
let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; game.t += dt;
  game.banner.t = Math.max(0, game.banner.t - dt);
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
    else if (game.mode === 'encounter') { game.enc += dt * (REDUCED ? 3 : 1); if (game.enc >= 1) { game.mode = 'battle'; say(B.def.intro); } }
    else if (game.mode === 'credits') {
      game.credits += dt;
      if (game.credits > 3 && (hit('ok') || hit('back'))) { P.map = 'bahce'; P.x = 7 * TILE; P.y = 6 * TILE - 6; P.dir = 'up'; P.hp = P.maxHp; save(); game.mode = 'world'; game.banner = { text: MAPS.bahce.name, t: 2.6 }; resetParticles(); }
    }
  }
  if (game.mode === 'battle') drawBattle();
  else if (game.mode === 'encounter') drawEncounter();
  else if (game.mode === 'credits') drawCredits();
  else {
    drawWorld(); drawHud();
    if (game.mode === 'dialog') { ctx.save(); ctx.setTransform(S, 0, 0, S, 0, 0); drawDialog(P.y - camera().cy > VH * .55); ctx.restore(); }
  }
  if (game.fade > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = game.fade; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.globalAlpha = 1; }
  pressed.clear();
  requestAnimationFrame(frame);
}
document.getElementById('reset')?.addEventListener('click', () => { localStorage.removeItem(SAVE_KEY); P = fresh(); game.mode = 'world'; route = null; resetParticles(); game.banner = { text: M().name, t: 2.6 }; say('Kayıt silindi. Baştan başladın.'); });
// Testler ve hata ayıklama için: durum okunur, savaş açılır, haritalar arası geçilir.
window.__rpg = {
  get state() { return { mode: game.mode, map: P.map, x: P.x, y: P.y, tile: feetTile(), hp: P.hp, gold: P.gold, lv: P.lv, flags: { ...P.flags }, route: route ? route.path.length : 0, battle: game.mode === 'battle' ? { phase: B.phase, hp: B.hp, mercy: B.mercy, sel: B.sel, right: B.quiz?.right ?? null } : null }; },
  heal(n) { P.maxHp = Math.max(P.maxHp, n); P.hp = n; },
  battle: startBattle,
  warp(map, tx, ty) { P.map = map; P.x = tx * TILE; P.y = ty * TILE - 6; resetParticles(); game.mode = 'world'; },
  flags(f) { Object.assign(P.flags, f); },
  tapTile(tx, ty) { const { cx, cy } = camera(); tapWorld(tx * TILE + 8 - cx, ty * TILE + 8 - cy); },
};
game.banner = { text: M().name, t: 2.6 };
document.getElementById('loading')?.remove();
requestAnimationFrame(frame);
