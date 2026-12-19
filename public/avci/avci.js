// Gölge Avcısı: Albastı'nın Sisi — Oyunbilgi'nin 3D açık dünya RPG'si.
// Üçüncü şahıs kamera, kılıç dövüşü (kombo, takla, Alev İşareti), Sezgi ile iz sürme, görevler ve diyaloglar.
// Bilgi her yerde: Bilgi Vuruşu bir sorudur, köylüler bilgiyle ikna edilir, Albastı'nın mühürleri doğru cevapla kırılır.
import * as THREE from '../vendor/three-0.187.0.min.mjs';
import * as D from './avci-data.js';
import { buildWorld, heightAt, groundAt, collide, inWater, WATER, rayBlock } from './avci-world.js';
import { makeLook, animate } from './avci-models.js';

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const fwd = (y) => new THREE.Vector3(Math.sin(y), 0, Math.cos(y));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const live = $('#live');
const say = (m) => { live.textContent = m; };

/* ================= Grafik kalitesi ================= */
const QKEY = 'oyunbilgi.avci.kalite';
const coarse = matchMedia('(pointer:coarse)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PRESETS = {
  dusuk: { name: 'Düşük', ratio: 1, shadows: false, trees: 420, grass: 0, particles: 60, far: 170, aa: false },
  orta: { name: 'Orta', ratio: 1.5, shadows: false, trees: 700, grass: 1800, particles: 120, far: 210, aa: true },
  yuksek: { name: 'Yüksek', ratio: 2, shadows: true, trees: 950, grass: 4200, particles: 220, far: 240, aa: true },
};
const qPref = localStorage.getItem(QKEY) || 'oto';
const qName = qPref !== 'oto' && PRESETS[qPref] ? qPref : (coarse || Math.min(innerWidth, innerHeight) < 600 ? 'dusuk' : 'yuksek');
const Q = PRESETS[qName];

/* ================= Kayıt ================= */
const SAVE = 'oyunbilgi.avci.v1';
const LV_XP = [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200, 4000];
const fresh = () => ({ x: D.START.x, z: D.START.z, yaw: D.START.yaw, hp: 100, xp: 0, lv: 1, gold: 0, potions: 3, quests: {}, flags: {}, dead: [], stones: [], bonusHp: 0, bonusDmg: 0, lastFire: 'koy', kills: 0, started: false });
function load() { try { const d = JSON.parse(localStorage.getItem(SAVE)); if (d && typeof d.x === 'number') return { ...fresh(), ...d }; } catch { /* bozuk kayıt */ } return fresh(); }
let S = load();
const hadSave = !!localStorage.getItem(SAVE) && S.started;
function save() { S.x = P.pos.x; S.z = P.pos.z; S.yaw = P.yaw; S.hp = Math.round(P.hp); try { localStorage.setItem(SAVE, JSON.stringify(S)); } catch { /* gizli sekme */ } }
const maxHp = () => 100 + (S.lv - 1) * 10 + S.bonusHp;
const baseDmg = () => 14 + (S.lv - 1) * 2 + S.bonusDmg;

/* ================= Hesap: kahraman rengi ve XP ================= */
const token = () => localStorage.getItem('oyunbilgi.token');
const hero = { name: 'Avcı', cloak: null };
async function loadHero() {
  const t = token(); if (!t) return;
  try {
    const head = { Authorization: 'Bearer ' + t };
    const [me, sheet] = await Promise.all([fetch('/api/me', { headers: head }).then((r) => (r.ok ? r.json() : null)), fetch('/api/hero', { headers: head }).then((r) => (r.ok ? r.json() : null))]);
    const n = me?.username || me?.user?.username; if (n) hero.name = String(n).slice(0, 14);
    const cls = sheet?.classes?.find((c) => c.id === sheet.class); if (cls) hero.cloak = cls.color;
  } catch { /* çevrimdışı */ }
}
function reportXp(body) {
  const t = token(); if (!t) return;
  fetch('/api/xp/avci', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify(body) })
    .then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.xpGrant) window.OyunXP?.show(d.xpGrant); }).catch(() => {});
}

/* ================= Ses (Web Audio, dosyasız) ================= */
const SND = (() => {
  let ctx = null; let muted = localStorage.getItem('oyunbilgi.muted') === '1';
  const ac = () => { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); } if (ctx.state === 'suspended') ctx.resume(); return ctx; };
  function noise(dur, freq, vol, type = 'bandpass') {
    const c = ac(); if (!c || muted) return; const n = c.sampleRate * dur; const b = c.createBuffer(1, n, c.sampleRate); const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = c.createBufferSource(); s.buffer = b; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 1.2;
    const g = c.createGain(); g.gain.value = vol; s.connect(f).connect(g).connect(c.destination); s.start();
  }
  function tone(freq, dur, type = 'sine', vol = 0.1, at = 0, slide = 0) {
    const c = ac(); if (!c || muted) return; const t = c.currentTime + at; const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  return {
    get muted() { return muted; }, toggle() { muted = !muted; localStorage.setItem('oyunbilgi.muted', muted ? '1' : '0'); return muted; }, unlock: ac,
    swing: () => noise(0.16, 1800, 0.25), hit: () => { noise(0.12, 500, 0.5, 'lowpass'); tone(120, 0.12, 'square', 0.06, 0, -60); },
    hurt: () => tone(160, 0.25, 'sawtooth', 0.08, 0, -90), roll: () => noise(0.25, 600, 0.18, 'lowpass'),
    sign: () => { noise(0.5, 900, 0.4); tone(220, 0.4, 'sawtooth', 0.05, 0, 200); },
    ok: () => { tone(660, 0.12, 'triangle', 0.12); tone(880, 0.12, 'triangle', 0.12, 0.1); tone(1320, 0.25, 'triangle', 0.1, 0.2); },
    no: () => { tone(300, 0.2, 'square', 0.07); tone(200, 0.35, 'square', 0.07, 0.18); },
    quest: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.09, i * 0.12)); },
    crit: () => { noise(0.3, 300, 0.6, 'lowpass'); tone(90, 0.4, 'sawtooth', 0.1, 0, -40); },
    seal: () => { tone(440, 0.6, 'sine', 0.1, 0, -220); noise(0.6, 2500, 0.2); },
  };
})();

/* ================= Sahne ================= */
const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q.ratio));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
if (Q.shadows) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; }
const scene = new THREE.Scene();
const FOG_DAY = new THREE.Color('#cdb9a0'), FOG_NIGHT = new THREE.Color('#1c1926'), FOG_CLEAR = new THREE.Color('#bcd0dc');
scene.fog = new THREE.Fog(FOG_DAY.clone(), 30, Q.far);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1200);
const hemi = new THREE.HemisphereLight('#ffe8c8', '#4a5a3a', 1.25); scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffd9a8', 2.4); sun.position.set(60, 80, -70); scene.add(sun); scene.add(sun.target);
if (Q.shadows) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = -40; c.right = 40; c.top = 40; c.bottom = -40; c.near = 1; c.far = 260; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; }
const SUN_OFF = new THREE.Vector3(60, 80, -70);
const world = buildWorld(scene, Q);

function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 72 : 60; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

/* ================= Oyuncu ================= */
const P = {
  pos: new THREE.Vector3(S.x, 0, S.z), yaw: S.yaw, hp: clamp(S.hp, 1, maxHp()), sta: 100, focus: 0,
  attackT: -1, combo: 0, queued: false, hitDone: false, rollT: -1, rollDir: new THREE.Vector3(), hurtT: 0, castT: 0, signCd: 0,
  phase: 0, speed: 0, sezgi: false, model: null, sprint: false, vy: 0, dead: false,
};
P.pos.y = heightAt(P.pos.x, P.pos.z);
function buildPlayer() {
  if (P.model) scene.remove(P.model.root);
  P.model = makeLook('avci', hero.cloak); scene.add(P.model.root);
  P.model.root.position.copy(P.pos); P.model.root.rotation.y = P.yaw;
}
buildPlayer();

/* ================= Kişiler ================= */
const npcs = D.NPCS.map((n) => {
  const m = makeLook(n.look); m.root.position.set(n.x, heightAt(n.x, n.z), n.z); m.root.rotation.y = n.yaw; scene.add(m.root);
  const mark = makeMark(); m.root.add(mark); mark.position.y = 2.55 / (m.root.scale.x || 1);
  return { ...n, m, mark, pos: new THREE.Vector3(n.x, 0, n.z), home: new THREE.Vector3(n.x, 0, n.z), target: null, st: { speed: 0, phase: 0, attack: -1, roll: -1, hurt: 0, windup: 0, dead: 0, cast: 0, idleT: Math.random() * 9, kneel: n.look === 'esir' } };
});
function makeMark() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 96; const g = c.getContext('2d');
  g.font = 'bold 84px Georgia, serif'; g.textAlign = 'center'; g.lineWidth = 8; g.strokeStyle = '#2a1a00'; g.strokeText('!', 32, 80); g.fillStyle = '#ffd257'; g.fillText('!', 32, 80);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true })); s.scale.set(0.45, 0.68, 1); s.renderOrder = 10; s.visible = false;
  return s;
}

/* ================= Düşmanlar ================= */
const enemies = [];
const respawnAt = {};
function spawn(sp) {
  const def = D.ENEMY_TYPES[sp.type]; const m = makeLook(def.look);
  const e = { sp, id: sp.id, def, type: sp.type, m, pos: new THREE.Vector3(sp.x, 0, sp.z), home: new THREE.Vector3(sp.x, 0, sp.z), yaw: Math.random() * 6, hp: def.hp, max: def.hp, state: 'idle', t: 0, cd: 1 + Math.random(),
    st: { speed: 0, phase: 0, attack: -1, roll: -1, hurt: 0, windup: 0, dead: 0, cast: 0, idleT: Math.random() * 9 }, wander: null, rage: 0, burn: 0, flash: 0, alerted: false,
    sealed: false, sealsBroken: 0, sealNeed: 0, orbCd: 4, poise: 0, dashT: 0 };
  e.pos.y = heightAt(e.pos.x, e.pos.z); m.root.position.copy(e.pos); scene.add(m.root);
  m.root.traverse((o) => { if (o.isMesh && o.material && !o.material.isMeshBasicMaterial) { o.material = o.material.clone(); } });
  enemies.push(e); return e;
}
function despawn(e) { scene.remove(e.m.root); enemies.splice(enemies.indexOf(e), 1); }
function syncSpawns() {
  for (const sp of D.SPAWNS) {
    const want = (!sp.unique || !S.dead.includes(sp.id)) && (!sp.when || sp.when(S));
    const have = enemies.find((e) => e.id === sp.id);
    if (want && !have && !(respawnAt[sp.id] > clock.t)) spawn(sp);
    if (!want && have && have.state !== 'dead' && !have.alerted) despawn(have);
  }
}

/* ================= Parçacıklar ================= */
const bursts = [];
function sparks(pos, color = '#ffd38a', n = 14, spd = 5, size = 0.12, life = 0.5, up = 2) {
  const g = new THREE.BufferGeometry(); const arr = new Float32Array(n * 3); const vel = [];
  for (let i = 0; i < n; i++) { arr.set([pos.x, pos.y, pos.z], i * 3); vel.push(new THREE.Vector3((Math.random() - 0.5) * spd, Math.random() * up + 0.5, (Math.random() - 0.5) * spd)); }
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color, size, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(pts); bursts.push({ pts, vel, life, max: life });
}
function tickBursts(dt) {
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i]; b.life -= dt; const a = b.pts.geometry.attributes.position;
    for (let k = 0; k < b.vel.length; k++) { b.vel[k].y -= 6 * dt; a.setXYZ(k, a.getX(k) + b.vel[k].x * dt, a.getY(k) + b.vel[k].y * dt, a.getZ(k) + b.vel[k].z * dt); }
    a.needsUpdate = true; b.pts.material.opacity = clamp(b.life / b.max, 0, 1);
    if (b.life <= 0) { scene.remove(b.pts); b.pts.geometry.dispose(); bursts.splice(i, 1); }
  }
}
const signLight = new THREE.PointLight('#ff8a3c', 0, 16, 1.5); scene.add(signLight);

/* Albastı'nın sis küreleri */
const orbs = [];
const orbMat = new THREE.MeshBasicMaterial({ color: '#c070ff' });
function throwOrb(from) {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), orbMat); m.position.copy(from).add(new THREE.Vector3(0, 2.6, 0)); scene.add(m);
  const l = new THREE.PointLight('#c070ff', 1.5, 6); m.add(l);
  orbs.push({ m, life: 4.5 });
}

/* Mühür kalkanı */
const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 2), new THREE.MeshBasicMaterial({ color: '#9a6bff', wireframe: true, transparent: true, opacity: 0.6 }));
shield.visible = false; scene.add(shield);

/* ================= Giriş (klavye, fare, dokunmatik) ================= */
const keys = new Set();
const cam = { yaw: S.yaw + Math.PI, pitch: 0.32, dist: 6.2, shake: 0 };
cam.yaw = S.yaw; // kamera oyuncunun arkasından bakar
const joy = { x: 0, y: 0, on: false };
const game = { running: false, paused: false, overlay: null, hitstop: 0, msgT: 0, target: null, ctxStone: null, ctxFire: null, endPending: false, bossIntro: false, saveT: 0, nearFire: null };
const clock = { t: 0, last: performance.now() };

addEventListener('keydown', (e) => {
  if (game.overlay === 'quiz') { const n = '1234'.indexOf(e.key); if (n >= 0) quizPick(n); return; }
  if (game.overlay === 'dialog') { if (['e', 'E', 'Enter', ' '].includes(e.key)) { e.preventDefault(); dialogNext(); } const n = '1234'.indexOf(e.key); if (n >= 0) dialogPick(n); return; }
  if (e.key === 'Escape') { if (game.overlay === 'journal') closeOverlay(); else if (!game.overlay && game.running) openMenu(); return; }
  if (game.overlay === 'journal' && (e.key === 'j' || e.key === 'J' || e.key === 'Tab')) { e.preventDefault(); closeOverlay(); return; }
  if (game.overlay) return;
  if (e.key === 'Tab') e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  switch (e.code) {
    case 'Space': e.preventDefault(); dodge(); break;
    case 'KeyQ': sign(); break;
    case 'KeyF': knowledgeStrike(); break;
    case 'KeyE': interact(); break;
    case 'KeyR': toggleSezgi(); break;
    case 'KeyH': potion(); break;
    case 'KeyJ': case 'Tab': openJournal(); break;
    case 'KeyK': attack(); break;
    default: break;
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

let lastX = 0, lastY = 0;
// Fare: ilk tıklama imleci kilitler (kamera fareyle döner), sonra sol tık kılıç, sağ tık işaret.
function mouseDown(e) {
  if (game.overlay || !game.running) return;
  SND.unlock();
  if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
  if (e.button === 0) attack(); else if (e.button === 2) sign();
}
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas) { cam.yaw -= e.movementX * 0.0032; cam.pitch = clamp(cam.pitch + e.movementY * 0.0026, -0.25, 1.1); }
});
addEventListener('wheel', (e) => { cam.dist = clamp(cam.dist + Math.sign(e.deltaY) * 0.6, 3.5, 11); }, { passive: true });

// Dokunmatik: sol yarıda joystick, sağ yarıda kamera
const stick = $('#stick'), knob = stick.querySelector('i');
let stickId = null, camId = null, stickO = { x: 0, y: 0 };
const zone = $('#touchZone');
zone.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') return mouseDown(e);
  if (game.overlay) return;
  SND.unlock();
  if (e.clientX < innerWidth * 0.42 && stickId === null) {
    stickId = e.pointerId; stickO = { x: e.clientX, y: e.clientY }; stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; stick.classList.add('on'); joy.on = true;
  } else if (camId === null) { camId = e.pointerId; lastX = e.clientX; lastY = e.clientY; }
  zone.setPointerCapture(e.pointerId);
});
zone.addEventListener('pointermove', (e) => {
  if (e.pointerId === stickId) {
    let dx = e.clientX - stickO.x, dy = e.clientY - stickO.y; const d = Math.hypot(dx, dy), R = 52; if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px,${dy}px)`; joy.x = dx / R; joy.y = dy / R;
  } else if (e.pointerId === camId) {
    cam.yaw -= (e.clientX - lastX) * 0.006; cam.pitch = clamp(cam.pitch + (e.clientY - lastY) * 0.004, -0.25, 1.1); lastX = e.clientX; lastY = e.clientY;
  }
});
const endTouch = (e) => {
  if (e.pointerId === stickId) { stickId = null; joy.x = joy.y = 0; joy.on = false; knob.style.transform = ''; stick.classList.remove('on'); }
  if (e.pointerId === camId) camId = null;
};
zone.addEventListener('pointerup', endTouch); zone.addEventListener('pointercancel', endTouch);
for (const b of document.querySelectorAll('[data-act]')) {
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation(); SND.unlock(); b.classList.add('on');
    const a = b.dataset.act;
    if (a === 'attack') attack(); else if (a === 'dodge') dodge(); else if (a === 'sign') sign(); else if (a === 'strike') knowledgeStrike();
    else if (a === 'use') interact(); else if (a === 'sezgi') toggleSezgi(); else if (a === 'potion') potion(); else if (a === 'journal') openJournal(); else if (a === 'menu') openMenu();
    else if (a === 'sprint') P.sprint = !P.sprint;
  });
  b.addEventListener('pointerup', () => b.classList.remove('on')); b.addEventListener('pointerleave', () => b.classList.remove('on'));
}

/* ================= Savaş eylemleri ================= */
const busy = () => P.dead || P.rollT >= 0 || game.overlay;
function nearestEnemy(range, cone = Math.PI) {
  let best = null, bd = Infinity;
  for (const e of enemies) {
    if (e.state === 'dead') continue; const d = e.pos.distanceTo(P.pos); if (d > range) continue;
    const a = Math.abs(angDiff(P.yaw, Math.atan2(e.pos.x - P.pos.x, e.pos.z - P.pos.z)));
    if (a > cone) continue; const score = d + a * 2; if (score < bd) { bd = score; best = e; }
  }
  return best;
}
function attack() {
  if (busy()) return;
  if (P.attackT >= 0) { if (P.attackT > 0.35) P.queued = true; return; }
  startSwing(0);
}
function startSwing(c) {
  P.combo = c; P.attackT = 0; P.hitDone = false; P.queued = false; SND.swing();
  const t = nearestEnemy(6, Math.PI * 0.75); if (t) { P.yaw = Math.atan2(t.pos.x - P.pos.x, t.pos.z - P.pos.z); game.target = t; }
}
function dodge() {
  if (P.dead || game.overlay || P.rollT >= 0 || P.sta < 20) return;
  P.sta -= 20; P.attackT = -1; P.rollT = 0; SND.roll();
  const mv = moveInput(); P.rollDir.copy(mv.lengthSq() > 0.01 ? mv.normalize() : fwd(P.yaw)); P.yaw = Math.atan2(P.rollDir.x, P.rollDir.z);
}
function sign() {
  if (busy() || P.signCd > 0) return;
  if (P.sta < 30) { flash('Yeterli dayanıklılık yok'); return; }
  P.sta -= 30; P.signCd = 6; P.castT = 0.5; SND.sign();
  const t = nearestEnemy(9, Math.PI * 0.75); if (t) P.yaw = Math.atan2(t.pos.x - P.pos.x, t.pos.z - P.pos.z);
  const f = fwd(P.yaw); const o = P.pos.clone().add(new THREE.Vector3(0, 1.3, 0)).addScaledVector(f, 0.8);
  for (let i = 0; i < 4; i++) sparks(o.clone().addScaledVector(f, i * 1.4), i % 2 ? '#ffb347' : '#ff6a2a', 20, 3 + i, 0.3, 0.6, 1.5);
  signLight.position.copy(o).addScaledVector(f, 2.5); signLight.intensity = 8;
  for (const e of enemies) {
    if (e.state === 'dead') continue; const d = e.pos.distanceTo(P.pos); if (d > 7) continue;
    const a = Math.abs(angDiff(P.yaw, Math.atan2(e.pos.x - P.pos.x, e.pos.z - P.pos.z))); if (a > 0.7) continue;
    damageEnemy(e, 16 + S.lv * 2, { knock: 7, burn: 3, stagger: true, label: 'Alev' });
  }
}
function potion() {
  if (P.dead || game.overlay) return;
  if (S.potions <= 0) { flash('İksir kalmadı. Kamp ateşinde dinlen.'); return; }
  if (P.hp >= maxHp()) { flash('Canın zaten dolu'); return; }
  S.potions--; P.hp = Math.min(maxHp(), P.hp + 55); sparks(P.pos.clone().add(new THREE.Vector3(0, 1, 0)), '#7dff9a', 24, 2, 0.15, 0.9, 2.5); SND.ok(); flash('Şifalı çay içtin: +55 can');
}
function toggleSezgi() {
  if (game.overlay || P.dead) return; P.sezgi = !P.sezgi; document.body.classList.toggle('sezgi', P.sezgi);
  for (const s of world.sezgi) s.mesh.visible = P.sezgi;
  say(P.sezgi ? 'Sezgi açık: izler parlıyor' : 'Sezgi kapandı');
}
function damageEnemy(e, dmg, o = {}) {
  if (e.state === 'dead') return;
  if (e.sealed) { floater(e.pos, 'Mühürlü!', 'seal'); SND.seal(); return; }
  dmg = Math.round(dmg * (0.9 + Math.random() * 0.2)); e.hp -= dmg; e.flash = 0.12; e.alerted = true; game.target = e;
  floater(e.pos, String(dmg), o.crit ? 'crit' : o.label ? 'fire' : '');
  if (o.burn) e.burn = o.burn;
  const away = e.pos.clone().sub(P.pos).setY(0).normalize();
  const heavy = e.def.boss ? 0.2 : 1;
  if (o.knock) { e.pos.addScaledVector(away, (o.knock * heavy) * 0.25); }
  e.poise += 1;
  if ((o.stagger || !e.def.boss || e.poise >= 4) && e.state !== 'dead') { if (e.state === 'windup' && e.def.boss && e.poise < 4) { /* boss vuruşu kesilmez */ } else { e.state = 'hurt'; e.t = e.def.boss ? 0.3 : 0.35; e.st.windup = 0; e.st.hurt = 1; e.poise = 0; } }
  sparks(e.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), o.label ? '#ff8a3c' : '#ffe2a8', o.crit ? 40 : 12, o.crit ? 9 : 5);
  if (e.def.boss && !e.sealed && e.sealNeed === 0) {
    const r = e.hp / e.max;
    if ((r < 0.66 && e.sealsBroken === 0) || (r < 0.33 && e.sealsBroken === 1)) { e.hp = Math.max(e.hp, 1); sealBoss(e); }
  }
  if (e.hp <= 0) killEnemy(e);
}
function killEnemy(e) {
  e.state = 'dead'; e.t = 0; e.st.windup = 0; e.st.attack = -1;
  S.kills++; if (e.sp.unique) S.dead.push(e.id); else respawnAt[e.id] = clock.t + 150;
  const gold = e.def.boss ? 120 : e.def.elite ? 30 : 4 + Math.floor(Math.random() * 6);
  S.gold += gold; gainXp(e.def.xp); floater(e.pos, `+${gold} altın`, 'gold', 1.0);
  if (game.target === e) game.target = null;
  if (e.def.boss) { S.flags.sis = 'kalkti'; shield.visible = false; banner('ALBASTI YENİLDİ', 'Sis dağılıyor...'); SND.quest(); }
  fire('kill:' + e.type);
  save();
}
function hurtPlayer(dmg, from) {
  if (P.dead || (P.rollT > 0.04 && P.rollT < 0.42)) { if (P.rollT >= 0) floater(P.pos, 'Kaçtın!', 'miss'); return; }
  P.hp -= dmg; P.hurtT = 0.35; cam.shake = 0.35; SND.hurt(); floater(P.pos, '-' + dmg, 'hurt');
  if (from) { const away = P.pos.clone().sub(from).setY(0).normalize(); P.pos.addScaledVector(away, 0.6); }
  document.body.classList.add('hit'); setTimeout(() => document.body.classList.remove('hit'), 160);
  if (P.attackT >= 0 && P.attackT < 0.3) P.attackT = -1;
  if (P.hp <= 0) die();
}
function gainXp(n) {
  S.xp += n; let up = false;
  while (S.lv < LV_XP.length && S.xp >= LV_XP[S.lv]) { S.lv++; up = true; }
  if (up) { P.hp = maxHp(); banner(`SEVİYE ${S.lv}`, 'Can ve kılıç hasarı arttı'); SND.quest(); }
}

/* Bilgi Vuruşu: odak dolunca soru; doğru cevap ağır darbe */
async function knowledgeStrike() {
  if (P.dead || game.overlay) return;
  const boss = enemies.find((e) => e.def.boss && e.sealed && e.pos.distanceTo(P.pos) < 9);
  if (boss) return breakSeal(boss);
  if (P.focus < 100) { flash('Odak dolmadı: düşmana vurarak doldur'); return; }
  const t = nearestEnemy(7, Math.PI);
  if (!t) { flash('Yakında düşman yok'); return; }
  P.yaw = Math.atan2(t.pos.x - P.pos.x, t.pos.z - P.pos.z);
  const r = await quiz(t.def.boss ? 'boss' : 'savas', `Bilgi Vuruşu: ${t.def.name}`);
  P.focus = 0;
  if (t.state === 'dead') return;
  if (r.correct) {
    startSwing(2); game.hitstop = 0.12; cam.shake = 0.5; SND.crit();
    const dmg = (t.def.boss ? 90 : 75) + Math.round(r.speed * 45) + S.lv * 3;
    damageEnemy(t, dmg, { crit: true, knock: 6, stagger: true });
    banner('BİLGİ VURUŞU!', r.speed > 0.6 ? 'Hızlı cevap: ek hasar' : '', 1.1);
  } else {
    t.rage = 6; floater(t.pos, 'Öfkelendi!', 'hurt'); flash(`${t.def.name} öfkelendi: daha hızlı ve sert vuruyor`);
  }
}

/* Albastı mühürleri */
function sealBoss(e) {
  e.sealed = true; e.sealNeed = 2; e.state = 'sealed'; e.t = 0; e.st.windup = 0; shield.visible = true; SND.seal();
  banner('MÜHÜR!', 'Albastı mühürle korunuyor. Yaklaş ve E / Bilgi ile soruyu cevapla', 2.4);
}
async function breakSeal(e) {
  const r = await quiz('boss', `Mühür (${3 - e.sealNeed}/2)`);
  if (!e.sealed) return;
  if (r.correct) {
    e.sealNeed--; sparks(e.pos.clone().add(new THREE.Vector3(0, 2, 0)), '#c9a2ff', 40, 8, 0.2, 0.8); SND.seal();
    if (e.sealNeed <= 0) { e.sealed = false; e.sealsBroken++; shield.visible = false; e.state = 'hurt'; e.t = 1.5; e.st.hurt = 1; banner('MÜHÜR KIRILDI', 'Albastı savunmasız: saldır!'); P.focus = 100; }
    else flash('Mühür çatladı! Bir soru daha.');
  } else {
    e.hp = Math.min(e.max, e.hp + e.max * 0.04); hurtPlayer(10, e.pos); flash('Yanlış! Albastı güç topladı.');
  }
}

/* Ölüm ve yeniden doğuş */
function die() {
  P.dead = true; P.hp = 0; save();
  setTimeout(() => { showOverlay('dead'); }, 1300);
}
function respawn() {
  const f = D.FIRES.find((x) => x.id === S.lastFire) || D.FIRES[0];
  P.pos.set(f.x + 2, 0, f.z + 2); P.dead = false; P.hp = maxHp(); P.sta = 100; P.focus = 0; P.rollT = -1; P.attackT = -1;
  for (const e of [...enemies]) { if (e.def.boss) { e.hp = e.max; e.sealed = false; e.sealNeed = 0; e.sealsBroken = 0; shield.visible = false; } e.alerted = false; e.state = 'idle'; e.pos.copy(e.home); }
  save(); closeOverlay();
}

/* ================= Görevler ================= */
function startQuest(id) {
  if (S.quests[id]) return; S.quests[id] = { step: 0, count: 0 };
  const q = D.QUESTS[id]; banner('YENİ GÖREV', q.title); SND.quest(); syncSpawns(); save();
}
function fire(ev) {
  if (ev === 'yusuf:ikna') { S.flags.yusuf = 'ikna'; flash('Haydutlar kampı terk ediyor. Hasan\'ı çöz.'); }
  if (ev === 'yusuf:savas') { S.flags.yusuf = 'savas'; syncSpawns(); for (const e of enemies) if (['h1', 'h2', 'reis'].includes(e.id)) { e.alerted = true; e.state = 'chase'; } }
  if (ev === 'free:hasan') S.flags.hasan = 'kurtuldu';
  if (ev === 'bonus:kurtlar') S.flags.bonus_kurtlar = true;
  if (ev === 'stone' && game.ctxStone) { const id = game.ctxStone; if (!S.stones.includes(id)) { S.stones.push(id); S.bonusHp += 10; S.bonusDmg += 2; P.hp = maxHp(); reportXp({ event: 'stone', id }); const w = world.stones[id]; if (w) { w.rune.material.color.set('#ffd257'); w.light.color.set('#ffd257'); } } }
  if (ev === 'rest') { P.hp = maxHp(); S.potions = 3; S.lastFire = game.ctxFire || S.lastFire; save(); }
  for (const [id, q] of Object.entries(S.quests)) {
    if (q.done) continue; const def = D.QUESTS[id]; const step = def.steps[q.step];
    if (!step || step.on !== ev) continue;
    q.count++;
    if (step.count && q.count < step.count) { flash(`${def.title}: ${q.count}/${step.count}`); continue; }
    q.step++; q.count = 0;
    if (q.step >= def.steps.length) completeQuest(id); else { flash(`Görev güncellendi: ${def.steps[q.step].text}`); SND.ok(); }
  }
  syncSpawns(); save();
}
function completeQuest(id) {
  const q = S.quests[id]; const def = D.QUESTS[id]; q.done = true;
  const gold = def.reward.gold + (id === 'kurtlar' && S.flags.bonus_kurtlar ? 20 : 0);
  S.gold += gold; gainXp(def.reward.xp);
  banner('GÖREV TAMAMLANDI', `${def.title} · +${gold} altın · +${def.reward.xp} deneyim`, 2.6); SND.quest();
  reportXp({ event: 'quest', id });
  if (id === 'albasti') game.endPending = true;
}
function activeQuest() { const e = Object.entries(S.quests).find(([, q]) => !q.done); return e ? { id: e[0], q: e[1], def: D.QUESTS[e[0]] } : null; }
function lead() {
  const k = (id) => D.questStep(S, id);
  if (k('kurtlar') === -1) return { text: 'Kırkpınar\'da Muhtar Rıza ile konuş', at: 'muhtar' };
  if (k('kurtlar') === -2 && k('degirmenci') === -1) return { text: 'Değirmenci Ayşe ile konuş', at: 'ayse' };
  if (k('degirmenci') === -2 && k('bataklik') === -1) return { text: 'Muhtar Rıza ile konuş', at: 'muhtar' };
  if (k('bataklik') === -2 && k('albasti') === -1) return { text: 'Muhtar Rıza ile konuş', at: 'muhtar' };
  return null;
}
function objective() {
  const a = activeQuest();
  if (a) { const st = a.def.steps[a.q.step]; return { title: a.def.title, text: st.text + (st.count ? ` (${a.q.count}/${st.count})` : ''), at: st.at }; }
  const l = lead(); if (l) return { title: 'Sıradaki', ...l };
  const left = D.STONES.length - S.stones.length;
  return { title: 'Serbest keşif', text: left ? `Bilgi Taşlarını bul (${S.stones.length}/${D.STONES.length})` : 'Tüm görevler tamam. Dünya senin!', at: left ? D.STONES.find((s) => !S.stones.includes(s.id)).id : null };
}
function atPos(at) {
  if (!at) return null;
  if (D.PLACES[at]) return { x: D.PLACES[at].x, z: D.PLACES[at].z };
  const n = npcs.find((x) => x.id === at || (at === 'hasan' && x.id === 'hasan')); if (n) return { x: n.pos.x, z: n.pos.z };
  const s = D.STONES.find((x) => x.id === at); if (s) return s;
  return null;
}

/* ================= Etkileşim ================= */
function interactable() {
  let best = null, bd = 3.2;
  for (const n of npcs) { if (n.hideIf?.(S)) continue; const d = n.pos.distanceTo(P.pos); if (d < bd && D.dialogFor(n.id, S)) { bd = d; best = { kind: 'npc', n, label: `${n.name} ile konuş` }; } }
  for (const s of world.sezgi) { if (!s.clue) continue; const q = activeQuest(); const want = q && q.def.steps[q.q.step]?.on === s.clue.event; if (!want) continue; const d = Math.hypot(s.clue.x - P.pos.x, s.clue.z - P.pos.z); if (d < 3.4 && d < bd + 0.4) { bd = d; best = P.sezgi ? { kind: 'clue', c: s.clue, label: 'İzi incele' } : { kind: 'hint', label: 'Burada bir şey var: Sezgi\'yi aç (R)' }; } }
  for (const s of D.STONES) { if (S.stones.includes(s.id)) continue; const d = Math.hypot(s.x - P.pos.x, s.z - P.pos.z); if (d < 3) { best = { kind: 'stone', s, label: 'Bilgi Taşı\'na dokun' }; } }
  for (const f of D.FIRES) { const d = Math.hypot(f.x - P.pos.x, f.z - P.pos.z); if (d < 3.2) best = { kind: 'fire', f, label: 'Kamp ateşinde dinlen' }; }
  const boss = enemies.find((e) => e.def.boss && e.sealed && e.pos.distanceTo(P.pos) < 9);
  if (boss) best = { kind: 'seal', e: boss, label: 'Mührü çöz (soru)' };
  return best;
}
function interact() {
  if (game.overlay || P.dead) return;
  const it = interactable(); if (!it) return;
  if (it.kind === 'npc') { const n = it.n; n.m.root.rotation.y = Math.atan2(P.pos.x - n.pos.x, P.pos.z - n.pos.z); P.yaw = Math.atan2(n.pos.x - P.pos.x, n.pos.z - P.pos.z); openDialog(D.dialogFor(n.id, S)); }
  else if (it.kind === 'clue') { openDialogNodes([{ who: 'Sezgi', text: it.c.text, event: it.c.event }]); sparks(new THREE.Vector3(it.c.x, heightAt(it.c.x, it.c.z) + 1, it.c.z), '#ff6a4a', 20, 3); }
  else if (it.kind === 'stone') { game.ctxStone = it.s.id; openDialog('tas', { theme: it.s.theme }); }
  else if (it.kind === 'fire') { game.ctxFire = it.f.id; openDialog('ates'); }
  else if (it.kind === 'seal') breakSeal(it.e);
}

/* ================= Arayüz: diyalog ================= */
const dlg = { nodes: [], i: 0, typing: null, full: '', theme: null };
function openDialog(id, o = {}) { if (!id || !D.DIALOG[id]) return; dlg.theme = o.theme || null; openDialogNodes(D.DIALOG[id]); }
function openDialogNodes(nodes) { dlg.nodes = nodes; dlg.i = 0; showOverlay('dialog'); renderNode(); }
function renderNode() {
  const n = dlg.nodes[dlg.i]; if (!n) return closeOverlay();
  $('#dlgWho').textContent = n.who; const box = $('#dlgText'); dlg.full = n.text; box.textContent = '';
  if (n.event) fire(n.event);
  if (n.start) startQuest(n.start);
  clearInterval(dlg.typing); let k = 0;
  if (reduced) box.textContent = n.text; else dlg.typing = setInterval(() => { k += 2; box.textContent = n.text.slice(0, k); if (k >= n.text.length) { clearInterval(dlg.typing); dlg.typing = null; } }, 16);
  const opts = $('#dlgOpts'); opts.replaceChildren();
  (n.options || []).forEach((o, i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<kbd>${i + 1}</kbd>`; b.append(o.text); b.onclick = () => dialogPick(i); opts.append(b); });
  $('#dlgNext').hidden = !!(n.options && n.options.length);
  say(`${n.who}: ${n.text}`);
}
function dialogNext() {
  if (dlg.typing) { clearInterval(dlg.typing); dlg.typing = null; $('#dlgText').textContent = dlg.full; return; }
  const n = dlg.nodes[dlg.i]; if (n?.options?.length) return;
  dlg.i++; if (dlg.i >= dlg.nodes.length) closeOverlay(); else renderNode();
}
async function dialogPick(i) {
  const n = dlg.nodes[dlg.i]; const o = n?.options?.[i]; if (!o) return;
  if (o.start) startQuest(o.start);
  if (o.ask) {
    const r = await quiz(dlg.theme || o.ask.theme, n.who);
    return openDialog(r.correct ? o.ask.ok : o.ask.fail);
  }
  if (o.next) return openDialog(o.next);
  closeOverlay();
}
$('#dlgNext').addEventListener('click', dialogNext);
$('#dialog').addEventListener('click', (e) => { if (e.target.id === 'dialog' || e.target.id === 'dlgText') dialogNext(); });

/* ================= Arayüz: soru ================= */
const qz = { resolve: null, data: null, t0: 0, timer: null, locked: false, local: null };
let fallbackI = Math.floor(Math.random() * D.FALLBACK_QUESTIONS.length);
async function fetchQuestion(theme) {
  try {
    const r = await fetch('/api/avci/soru?tema=' + encodeURIComponent(theme)); if (!r.ok) throw Error();
    const d = await r.json(); if (!d?.id || !Array.isArray(d.options)) throw Error(); return d;
  } catch {
    const row = D.FALLBACK_QUESTIONS[fallbackI++ % D.FALLBACK_QUESTIONS.length]; const opts = row.slice(1).sort(() => Math.random() - 0.5);
    return { id: null, local: opts.indexOf(row[1]), category: 'Çevrimdışı soru', text: row[0], options: opts, seconds: 20 };
  }
}
function quiz(theme, title) {
  return new Promise(async (resolve) => {
    const prev = game.overlay; const prevNodes = prev === 'dialog';
    showOverlay('quiz'); $('#qzTitle').textContent = title || 'Bilgi'; $('#qzText').textContent = 'Soru geliyor…'; $('#qzOpts').replaceChildren(); $('#qzCat').textContent = '';
    const d = await fetchQuestion(theme); qz.data = d; qz.locked = false; qz.t0 = performance.now();
    $('#qzCat').textContent = d.category; $('#qzText').textContent = d.text;
    d.options.forEach((o, i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<kbd>${i + 1}</kbd>`; b.append(o); b.onclick = () => quizPick(i); $('#qzOpts').append(b); });
    say('Soru: ' + d.text + ' Şıklar: ' + d.options.map((o, i) => `${i + 1}) ${o}`).join(', '));
    const total = (d.seconds || 20) * 1000; const bar = $('#qzBar');
    clearInterval(qz.timer);
    qz.timer = setInterval(() => { const left = 1 - (performance.now() - qz.t0) / total; bar.style.transform = `scaleX(${Math.max(0, left)})`; bar.classList.toggle('low', left < 0.3); if (left <= 0) quizPick(-1); }, 50);
    qz.resolve = (r) => { resolve(r); if (prevNodes) { /* diyalog sonra yeniden açılır */ } };
  });
}
async function quizPick(i) {
  if (qz.locked || !qz.data) return; qz.locked = true; clearInterval(qz.timer);
  const d = qz.data; const elapsed = (performance.now() - qz.t0) / 1000; const speed = clamp(1 - elapsed / (d.seconds || 20), 0, 1);
  let res = { correct: false, answer: -1 };
  if (d.id) {
    try {
      const h = { 'Content-Type': 'application/json' }; const t = token(); if (t) h.Authorization = 'Bearer ' + t;
      const r = await fetch('/api/avci/cevap', { method: 'POST', headers: h, body: JSON.stringify({ id: d.id, choice: i }) });
      res = await r.json(); if (res.xpGrant) window.OyunXP?.show(res.xpGrant);
    } catch { res = { correct: false, answer: -1 }; }
  } else res = { correct: i === d.local, answer: d.local };
  const btns = [...$('#qzOpts').children];
  btns.forEach((b, k) => { b.disabled = true; if (k === res.answer) b.classList.add('ok'); else if (k === i) b.classList.add('no'); });
  $('#qzText').insertAdjacentHTML('beforeend', `<span class="qz-verdict ${res.correct ? 'ok' : 'no'}">${res.correct ? ' ✓ Doğru!' : i < 0 ? ' ⌛ Süre doldu' : ' ✗ Yanlış'}</span>`);
  if (res.correct) { SND.ok(); gainXp(5); } else SND.no();
  say(res.correct ? 'Doğru cevap!' : 'Yanlış cevap. Doğrusu: ' + (d.options[res.answer] || ''));
  setTimeout(() => { qz.data = null; closeOverlay(); qz.resolve?.({ correct: !!res.correct, speed }); }, res.correct ? 900 : 1700);
}

/* ================= Arayüz: genel ================= */
function showOverlay(name) {
  game.overlay = name; for (const el of document.querySelectorAll('.ov')) el.hidden = el.id !== name;
  if (name !== 'quiz' && name !== 'dialog' && document.pointerLockElement) document.exitPointerLock?.();
  if (name === 'dialog' || name === 'quiz') document.body.classList.add('cine'); else document.body.classList.remove('cine');
  keys.clear(); joy.x = joy.y = 0;
}
function closeOverlay() {
  game.overlay = null; for (const el of document.querySelectorAll('.ov')) el.hidden = true; document.body.classList.remove('cine');
  if (game.endPending && !activeQuest() && D.questStep(S, 'albasti') === -2) { game.endPending = false; setTimeout(showEnd, 500); }
}
let flashT = null;
function flash(t) { const m = $('#msg'); m.textContent = t; m.classList.add('on'); clearTimeout(flashT); flashT = setTimeout(() => m.classList.remove('on'), 2600); say(t); }
let banT = null;
function banner(big, small = '', dur = 2) { const b = $('#banner'); b.querySelector('b').textContent = big; b.querySelector('small').textContent = small; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(banT); banT = setTimeout(() => b.classList.remove('on'), dur * 1000); say(big + ' ' + small); }
const floats = [];
function floater(pos, text, cls = '', h = 2.1) {
  const el = document.createElement('div'); el.className = 'fl ' + cls; el.textContent = text; $('#floaters').append(el);
  floats.push({ el, p: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, h, 0)), t: 0 });
}
const v3 = new THREE.Vector3();
function tickFloaters(dt) {
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.t += dt; f.p.y += dt * 1.1; v3.copy(f.p).project(camera);
    if (v3.z > 1 || f.t > 1.1) { f.el.remove(); floats.splice(i, 1); continue; }
    f.el.style.transform = `translate(${(v3.x * 0.5 + 0.5) * innerWidth}px,${(-v3.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-50%)`; f.el.style.opacity = String(1 - Math.max(0, f.t - 0.6) / 0.5);
  }
}

function openJournal() {
  if (game.overlay) return;
  const list = $('#jrList'); list.replaceChildren();
  const entries = Object.entries(S.quests);
  if (!entries.length) list.innerHTML = '<p class="muted">Henüz görev yok. Kırkpınar\'ın muhtarıyla konuş.</p>';
  for (const [id, q] of entries.reverse()) {
    const def = D.QUESTS[id]; const art = document.createElement('article'); art.className = q.done ? 'done' : '';
    art.innerHTML = `<h3>${def.title}${q.done ? ' <span>✓ Tamamlandı</span>' : ''}</h3>`;
    const ol = document.createElement('ol');
    def.steps.forEach((s, i) => { if (!q.done && i > q.step) return; const li = document.createElement('li'); li.textContent = s.text + (!q.done && i === q.step && s.count ? ` (${q.count}/${s.count})` : ''); if (q.done || i < q.step) li.className = 'ok'; ol.append(li); });
    art.append(ol); list.append(art);
  }
  $('#jrStats').innerHTML = `<span>Seviye <b>${S.lv}</b></span><span>Altın <b>${S.gold}</b></span><span>Avlanan <b>${S.kills}</b></span><span>Bilgi Taşı <b>${S.stones.length}/${D.STONES.length}</b></span><span>Can <b>${maxHp()}</b></span><span>Kılıç <b>${baseDmg()}</b></span>`;
  showOverlay('journal');
}
function openMenu() { $('#mnContinue').textContent = 'Devam et'; $('#mnNew').hidden = false; showOverlay('menu'); }
function showEnd() {
  $('#endStats').innerHTML = `<span>Seviye <b>${S.lv}</b></span><span>Altın <b>${S.gold}</b></span><span>Avlanan canavar <b>${S.kills}</b></span><span>Bilgi Taşı <b>${S.stones.length}/${D.STONES.length}</b></span>`;
  showOverlay('end');
}

$('#mnContinue').addEventListener('click', () => startGame());
$('#mnNew').addEventListener('click', () => { if (S.started && !confirmNew()) return; localStorage.removeItem(SAVE); S = fresh(); P.pos.set(S.x, 0, S.z); P.yaw = S.yaw; cam.yaw = S.yaw; P.hp = maxHp(); for (const e of [...enemies]) despawn(e); startGame(true); });
function confirmNew() { const b = $('#mnNew'); if (b.dataset.sure) return true; b.dataset.sure = '1'; b.textContent = 'Emin misin? Kayıt silinir'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Yeni oyun'; }, 3000); return false; }
$('#mnSound').addEventListener('click', (e) => { const m = SND.toggle(); e.currentTarget.textContent = 'Ses: ' + (m ? 'Kapalı' : 'Açık'); });
$('#mnSound').textContent = 'Ses: ' + (SND.muted ? 'Kapalı' : 'Açık');
const qSel = $('#mnQuality'); qSel.value = qPref; qSel.addEventListener('change', () => { localStorage.setItem(QKEY, qSel.value); save(); location.reload(); });
$('#qualityNow').textContent = Q.name;
$('#deadBtn').addEventListener('click', respawn);
$('#endBtn').addEventListener('click', () => closeOverlay());
$('#jrClose').addEventListener('click', () => closeOverlay());

function startGame(isNew = false) {
  SND.unlock(); S.started = true; closeOverlay();
  if (!game.running) { game.running = true; }
  if (isNew || !hadSave && !S.introSeen) {
    S.introSeen = true;
    openDialogNodes([
      { who: 'Anlatıcı', text: 'Kuzeyin sisli vadilerinde, canavar avlayarak geçimini sağlayan avcılar dolaşır. Sen onlardan birisin.' },
      { who: 'Anlatıcı', text: 'Kırkpınar köyünden haber geldi: geceleri sis çöküyor, köylüler kayboluyor. Muhtar bir avcı arıyor.' },
      { who: 'İpucu', text: coarse ? 'Sol taraftan yürü, sağ tarafı kaydırarak kamerayı çevir. Kılıç, takla, Alev İşareti ve Bilgi Vuruşu sağdaki düğmelerde.' : 'WASD ile yürü, fareyle bak. Sol tık: kılıç · Boşluk: takla · Q: Alev İşareti · F: Bilgi Vuruşu · E: konuş · R: Sezgi · H: iksir · J: görevler' },
    ]);
  }
  save();
}

/* ================= Hareket ================= */
function moveInput() {
  let x = 0, z = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) z += 1; if (keys.has('KeyS') || keys.has('ArrowDown')) z -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (joy.on) { x += joy.x; z -= joy.y; }
  const f = fwd(cam.yaw), r = new THREE.Vector3(-Math.cos(cam.yaw), 0, Math.sin(cam.yaw));
  const v = new THREE.Vector3().addScaledVector(f, z).addScaledVector(r, x);
  if (v.length() > 1) v.normalize();
  return v;
}
function tryMove(obj, dx, dz, rad) {
  const nx = obj.x + dx, nz = obj.z + dz;
  const deep = (x, z) => inWater(x, z) && groundAt(x, z) < WATER - 1.05;
  if (!deep(nx, nz)) { obj.x = nx; obj.z = nz; } else if (!deep(nx, obj.z)) obj.x = nx; else if (!deep(obj.x, nz)) obj.z = nz;
  collide(obj, rad);
}

function updatePlayer(dt) {
  const m = P.model; const st = { speed: 0, phase: P.phase, attack: -1, combo: P.combo, roll: -1, hurt: Math.max(0, P.hurtT / 0.35), windup: 0, dead: P.dead ? 1 : 0, cast: P.castT > 0 ? 1 - P.castT / 0.5 : 0, idleT: clock.t };
  P.hurtT = Math.max(0, P.hurtT - dt); P.castT = Math.max(0, P.castT - dt); P.signCd = Math.max(0, P.signCd - dt);
  if (P.dead) { P.deadT = (P.deadT || 0) + dt; st.dead = P.deadT; animate(m, st, dt); m.root.position.copy(P.pos); return; }
  P.deadT = 0;
  const mv = game.overlay ? new THREE.Vector3() : moveInput();
  const shallow = inWater(P.pos.x, P.pos.z);
  if (P.rollT >= 0) {
    P.rollT += dt / 0.55; const sp = 9 * (1 - P.rollT * 0.6);
    tryMove(P.pos, P.rollDir.x * sp * dt, P.rollDir.z * sp * dt, 0.45); st.roll = Math.min(P.rollT, 1);
    if (P.rollT >= 1) P.rollT = -1;
  } else if (P.attackT >= 0) {
    const dur = P.combo === 2 ? 0.62 : 0.48; P.attackT += dt / dur; st.attack = Math.min(1, P.attackT);
    tryMove(P.pos, Math.sin(P.yaw) * dt * (P.attackT < 0.5 ? 2.2 : 0), Math.cos(P.yaw) * dt * (P.attackT < 0.5 ? 2.2 : 0), 0.45);
    if (!P.hitDone && P.attackT > 0.42) {
      P.hitDone = true; const range = P.combo === 2 ? 3.2 : 2.8; const cone = P.combo === 1 ? 1.3 : 0.95; let hit = false;
      for (const e of enemies) {
        if (e.state === 'dead') continue; const d = e.pos.distanceTo(P.pos); if (d > range + e.def.radius) continue;
        const a = Math.abs(angDiff(P.yaw, Math.atan2(e.pos.x - P.pos.x, e.pos.z - P.pos.z))); if (a > cone) continue;
        damageEnemy(e, baseDmg() * (P.combo === 2 ? 1.7 : 1), { knock: P.combo === 2 ? 5 : 2 }); hit = true;
        if (!e.sealed) P.focus = Math.min(100, P.focus + (P.combo === 2 ? 20 : 12));
      }
      if (hit) { SND.hit(); game.hitstop = 0.05; cam.shake = Math.max(cam.shake, 0.12); }
    }
    if (P.attackT >= 1) { if (P.queued && P.sta >= 0) startSwing((P.combo + 1) % 3); else P.attackT = -1; }
  } else if (mv.lengthSq() > 0.001) {
    const sprint = (keys.has('ShiftLeft') || keys.has('ShiftRight') || P.sprint) && P.sta > 1;
    const speed = (sprint ? 8.2 : 5.0) * (shallow ? 0.55 : 1) * Math.min(1, mv.length() * 1.2);
    if (sprint) P.sta = Math.max(0, P.sta - 14 * dt);
    tryMove(P.pos, mv.x * speed * dt, mv.z * speed * dt, 0.45);
    const want = Math.atan2(mv.x, mv.z); P.yaw += angDiff(P.yaw, want) * Math.min(1, dt * 12);
    P.phase += dt * speed * 1.55; st.speed = Math.min(1, speed / 5); st.phase = P.phase;
    if (sprint && !keys.has('ShiftLeft') && !keys.has('ShiftRight') && P.sta <= 1) P.sprint = false;
  }
  if (!(keys.has('ShiftLeft') || keys.has('ShiftRight') || P.sprint) || mv.lengthSq() < 0.01) P.sta = Math.min(100, P.sta + 22 * dt);
  P.pos.y = heightAt(P.pos.x, P.pos.z) - (shallow ? 0.15 : 0);
  m.root.position.copy(P.pos); m.root.rotation.y = P.yaw;
  if (P.sezgi) P.focus = P.focus; // Sezgi kozmetik + iz gösterir
  animate(m, st, dt);
}

/* ================= Düşman yapay zekâsı ================= */
function updateEnemy(e, dt) {
  const def = e.def; const toP = P.pos.clone().sub(e.pos).setY(0); const dist = toP.length();
  e.st.idleT += dt; e.st.speed = 0; e.st.hurt = Math.max(0, e.st.hurt - dt * 3); e.flash = Math.max(0, e.flash - dt); e.rage = Math.max(0, e.rage - dt); e.cd -= dt;
  const rageK = e.rage > 0 ? 1.3 : 1;
  if (e.burn > 0 && e.state !== 'dead') { e.burn -= dt; e.burnTick = (e.burnTick || 0) + dt; if (e.burnTick > 0.6) { e.burnTick = 0; e.hp -= 3; floater(e.pos, '3', 'fire'); sparks(e.pos.clone().add(new THREE.Vector3(0, 1, 0)), '#ff7a2a', 5, 1, 0.18, 0.4, 2); if (e.hp <= 0) killEnemy(e); } }
  const face = (k = 8) => { const want = Math.atan2(toP.x, toP.z); e.yaw += angDiff(e.yaw, want) * Math.min(1, dt * k); };
  const step = (dir, sp) => { tryMove(e.pos, dir.x * sp * dt, dir.z * sp * dt, def.radius); e.st.speed = Math.min(1, sp / 5); e.st.phase += dt * sp * (e.type === 'kurt' ? 2.4 : 1.6); };
  const inArena = Math.hypot(P.pos.x - D.PLACES.harabe.x, P.pos.z - D.PLACES.harabe.z) < 26;
  const homeD = e.pos.distanceTo(e.home);
  switch (e.state) {
    case 'dead': {
      e.t += dt; e.st.dead = e.t;
      if (e.t > 3) { e.m.root.position.y -= dt * 0.6; if (e.t > 5) { despawn(e); return; } }
      break;
    }
    case 'idle': {
      e.st.windup = 0;
      if (!P.dead && (def.boss ? inArena : dist < def.aggro)) { e.state = 'chase'; e.alerted = true; if (def.boss && !game.bossIntro) { game.bossIntro = true; banner('ALBASTI', 'Sisten doğan kadın', 2.4); SND.seal(); } break; }
      if (!e.wander || e.pos.distanceTo(e.wander) < 0.8) { e.wanderT = (e.wanderT || 0) - dt; if (e.wanderT <= 0) { e.wander = e.home.clone().add(new THREE.Vector3((Math.random() - 0.5) * 12, 0, (Math.random() - 0.5) * 12)); e.wanderT = 2 + Math.random() * 3; } }
      else { const d = e.wander.clone().sub(e.pos).setY(0).normalize(); step(d, 1.4); e.yaw += angDiff(e.yaw, Math.atan2(d.x, d.z)) * Math.min(1, dt * 4); }
      break;
    }
    case 'chase': {
      if (P.dead || homeD > (def.boss ? 30 : 48) || (def.boss && !inArena)) { e.state = 'return'; break; }
      face(); const reach = def.range * 0.85 + 0.3;
      if (def.boss && dist > 9 && e.cd <= 0 && Math.random() < 0.02) { e.state = 'windup'; e.t = 0.8; e.dash = true; break; }
      if (def.boss) { e.orbCd -= dt; if (e.orbCd <= 0 && dist > 4) { e.orbCd = 4 + Math.random() * 2; throwOrb(e.pos); } }
      if (dist > reach) step(toP.normalize(), def.speed * rageK);
      else if (e.cd <= 0) { e.state = 'windup'; e.t = def.windup / rageK; e.dash = false; }
      // diğer düşmanlarla iç içe geçme
      for (const o of enemies) { if (o === e || o.state === 'dead') continue; const dd = e.pos.distanceTo(o.pos); const mm = def.radius + o.def.radius; if (dd < mm && dd > 0.001) e.pos.add(e.pos.clone().sub(o.pos).setY(0).normalize().multiplyScalar((mm - dd) * 0.5)); }
      break;
    }
    case 'windup': {
      e.t -= dt; face(e.dash ? 6 : 3); e.st.windup = Math.min(1, e.st.windup + dt * 3);
      if (e.t <= 0) { e.state = 'attack'; e.t = e.dash ? 0.5 : e.type === 'kurt' ? 0.32 : 0.28; e.hitDone = false; e.st.windup = 0; e.atkDir = fwd(e.yaw); }
      break;
    }
    case 'attack': {
      e.t -= dt; const total = e.dash ? 0.5 : e.type === 'kurt' ? 0.32 : 0.28; e.st.attack = 1 - e.t / total;
      if (e.dash) step(e.atkDir, 22); else if (e.type === 'kurt') step(e.atkDir, 9);
      if (!e.hitDone && (e.dash ? dist < 2.2 : e.st.attack > 0.45)) {
        const a = Math.abs(angDiff(e.yaw, Math.atan2(toP.x, toP.z)));
        if (dist < def.range + 0.6 && (a < 1.1 || e.dash)) { e.hitDone = true; hurtPlayer(Math.round(def.dmg * (e.rage > 0 ? 1.25 : 1)), e.pos); }
        else if (!e.dash) e.hitDone = true;
      }
      if (e.t <= 0) { e.state = 'recover'; e.t = def.recover; e.st.attack = -1; e.cd = def.recover * 0.6 + Math.random() * 0.6; }
      break;
    }
    case 'recover': { e.t -= dt; e.st.attack = -1; if (e.t <= 0) e.state = 'chase'; if (dist > def.range) face(3); break; }
    case 'hurt': { e.t -= dt; if (e.t <= 0) e.state = 'chase'; break; }
    case 'return': {
      const d = e.home.clone().sub(e.pos).setY(0); if (d.length() < 1.5) { e.state = 'idle'; e.hp = e.max; e.alerted = false; if (e.def.boss) { e.sealed = false; e.sealNeed = 0; e.sealsBroken = 0; shield.visible = false; game.bossIntro = false; } break; }
      step(d.normalize(), def.speed * 1.2); e.yaw += angDiff(e.yaw, Math.atan2(d.x, d.z)) * Math.min(1, dt * 6); e.hp = Math.min(e.max, e.hp + e.max * 0.2 * dt);
      if (!P.dead && dist < def.aggro * 0.6 && homeD < 30 && !def.boss) e.state = 'chase';
      break;
    }
    case 'sealed': {
      // Mühürlü Albastı sunağın üstünde süzülür ve sis küreleri fırlatır
      const altar = new THREE.Vector3(D.PLACES.harabe.x, 0, D.PLACES.harabe.z - 4);
      const d = altar.clone().sub(e.pos).setY(0); if (d.length() > 0.5) step(d.normalize(), 6);
      face(4); e.orbCd -= dt; if (e.orbCd <= 0) { e.orbCd = 2.3; throwOrb(e.pos); }
      if (!inArena) e.state = 'return';
      break;
    }
    default: break;
  }
  const fly = def.boss ? 0.5 + Math.sin(e.st.idleT * 2) * 0.25 + (e.sealed ? 1.5 : 0) : 0;
  if (e.state !== 'dead' || e.t <= 3) e.pos.y = heightAt(e.pos.x, e.pos.z) + fly;
  e.m.root.position.copy(e.pos); e.m.root.rotation.y = e.yaw;
  if (e.sealed) { shield.position.copy(e.pos).add(new THREE.Vector3(0, 2.4, 0)); shield.rotation.y += dt; shield.rotation.x += dt * 0.4; }
  // vurulunca beyaz parlama, öfkede kırmızı
  const em = e.flash > 0 ? 0.9 : e.rage > 0 ? 0.35 : e.st.windup > 0 ? 0.25 * e.st.windup : 0;
  if (em !== e.lastEm) { e.lastEm = em; e.m.root.traverse((o) => { if (o.isMesh && o.material.emissive) o.material.emissive.setRGB(em, e.flash > 0 ? em : em * 0.25, e.flash > 0 ? em : em * 0.1); }); }
  animate(e.m, e.st, dt);
}

function updateOrbs(dt) {
  for (let i = orbs.length - 1; i >= 0; i--) {
    const o = orbs[i]; o.life -= dt; const target = P.pos.clone().add(new THREE.Vector3(0, 1.1, 0));
    const dir = target.sub(o.m.position); const d = dir.length(); dir.normalize();
    o.m.position.addScaledVector(dir, Math.min(d, 7.5 * dt)); o.m.rotation.y += dt * 4;
    if (d < 0.9) { hurtPlayer(11, o.m.position); o.life = 0; sparks(o.m.position, '#c070ff', 16, 4); }
    if (o.life <= 0) { scene.remove(o.m); orbs.splice(i, 1); }
  }
}

function updateNpcs(dt) {
  const lead1 = objective().at;
  for (const n of npcs) {
    const hidden = !!n.hideIf?.(S); n.m.root.visible = !hidden; if (hidden) continue;
    n.st.idleT += dt; n.st.speed = 0;
    if (n.wander && !game.overlay) {
      if (!n.target || n.pos.distanceTo(n.target) < 0.6) { n.wt = (n.wt || 0) - dt; if (n.wt <= 0) { n.target = n.home.clone().add(new THREE.Vector3((Math.random() - 0.5) * n.wander * 2, 0, (Math.random() - 0.5) * n.wander * 2)); n.wt = 3 + Math.random() * 4; } }
      else if (n.pos.distanceTo(P.pos) > 2.5) { const d = n.target.clone().sub(n.pos).setY(0).normalize(); tryMove(n.pos, d.x * 1.3 * dt, d.z * 1.3 * dt, 0.4); n.m.root.rotation.y += angDiff(n.m.root.rotation.y, Math.atan2(d.x, d.z)) * Math.min(1, dt * 5); n.st.speed = 0.3; n.st.phase += dt * 3; }
    }
    n.pos.y = heightAt(n.pos.x, n.pos.z); n.m.root.position.copy(n.pos);
    n.mark.visible = lead1 === n.id; n.mark.position.y = (2.55 + Math.sin(clock.t * 3) * 0.08) / (n.m.root.scale.x || 1);
    animate(n.m, n.st, dt);
  }
}

/* ================= Kamera ================= */
function updateCamera(dt) {
  const target = P.pos.clone().add(new THREE.Vector3(0, 1.55, 0));
  // Savaşta kamera biraz uzaklaşır
  const fighting = enemies.some((e) => e.alerted && e.state !== 'dead' && e.pos.distanceTo(P.pos) < 14);
  const boss = enemies.some((e) => e.def.boss && e.alerted && e.state !== 'dead');
  const want = cam.dist + (boss ? 3 : fighting ? 1.2 : 0);
  cam.cur = lerp(cam.cur || want, want, Math.min(1, dt * 3));
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const dir = new THREE.Vector3(-Math.sin(cam.yaw) * cp, sp, -Math.cos(cam.yaw) * cp);
  // Ağaç, ev, sütun araya girerse kamera oyuncuya yaklaşır
  const full = target.clone().addScaledVector(dir, cam.cur);
  const hit = rayBlock(target.x, target.z, full.x, full.z);
  cam.blk = Math.min(hit, lerp(cam.blk ?? 1, hit, Math.min(1, dt * 4)));
  const pos = target.clone().addScaledVector(dir, Math.max(1.6, cam.cur * cam.blk));
  const g = heightAt(pos.x, pos.z) + 0.6; if (pos.y < g) pos.y = g;
  camera.position.lerp(pos, Math.min(1, dt * 14));
  if (cam.shake > 0 && !reduced) { cam.shake -= dt; camera.position.x += (Math.random() - 0.5) * cam.shake * 0.4; camera.position.y += (Math.random() - 0.5) * cam.shake * 0.4; }
  camera.lookAt(target);
}

/* ================= Atmosfer: harabede gece, Albastı yenilince sis kalkar ================= */
function updateAtmosphere(dt) {
  const dR = Math.hypot(P.pos.x - D.PLACES.harabe.x, P.pos.z - D.PLACES.harabe.z);
  const cleared = S.flags.sis === 'kalkti';
  const night = cleared ? 0 : 1 - smooth(28, 75, dR);
  const dS = Math.hypot(P.pos.x - D.PLACES.bataklik.x, P.pos.z - D.PLACES.bataklik.z);
  const swamp = 1 - smooth(25, 60, dS);
  world.dark = lerp(world.dark || 0, night, Math.min(1, dt * 1.5));
  const k = world.dark;
  world.skyMat.uniforms.dark.value = k * 0.85;
  const base = cleared ? FOG_CLEAR : FOG_DAY;
  scene.fog.color.copy(base).lerp(FOG_NIGHT, k).lerp(new THREE.Color('#8b9a7a'), swamp * 0.5 * (1 - k));
  scene.fog.near = lerp(cleared ? 50 : 30, 12, Math.max(k, swamp * 0.6)); scene.fog.far = lerp(cleared ? Q.far + 40 : Q.far, 70, Math.max(k, swamp * 0.55));
  scene.background = null;
  sun.intensity = lerp(2.4, 0.35, k); hemi.intensity = lerp(1.25, 0.85, k);
  hemi.color.set(k > 0.5 ? '#8a80b0' : '#ffe8c8');
  if (world.ruinLight) world.ruinLight.intensity = 4 * k;
  sun.position.copy(P.pos).add(SUN_OFF); sun.target.position.copy(P.pos);
  world.sky.position.copy(camera.position);
  signLight.intensity = Math.max(0, signLight.intensity - dt * 25);
}

/* ================= HUD ================= */
const hpBar = $('#hp i'), staBar = $('#sta i'), focBar = $('#foc i');
const mapC = $('#map'), mg = mapC.getContext('2d');
function updateHud() {
  hpBar.style.transform = `scaleX(${clamp(P.hp / maxHp(), 0, 1)})`;
  staBar.style.transform = `scaleX(${P.sta / 100})`;
  focBar.style.transform = `scaleX(${P.focus / 100})`;
  $('#foc').classList.toggle('full', P.focus >= 100);
  $('#hpTxt').textContent = `${Math.ceil(Math.max(0, P.hp))}/${maxHp()}`;
  $('#lv').textContent = S.lv; $('#nm').textContent = hero.name; $('#gold').textContent = S.gold; $('#pot').textContent = S.potions;
  const strikeReady = P.focus >= 100 || enemies.some((e) => e.def.boss && e.sealed && e.pos.distanceTo(P.pos) < 9);
  document.body.classList.toggle('strike-ready', strikeReady);
  const sb = $('[data-act=sign]'); sb.style.setProperty('--cd', String(P.signCd / 6)); sb.classList.toggle('cool', P.signCd > 0);
  const o = objective(); $('#trTitle').textContent = o.title; $('#trText').textContent = o.text;
  const it = game.overlay ? null : interactable(); const pr = $('#prompt');
  if (it) { pr.hidden = false; $('#promptTxt').textContent = it.label; } else pr.hidden = true;
  $('[data-act=use]').classList.toggle('show', !!it && it.kind !== 'hint');
  // hedef can çubuğu
  const t = game.target && game.target.state !== 'dead' && game.target.pos.distanceTo(P.pos) < 30 ? game.target : enemies.find((e) => e.def.boss && e.alerted && e.state !== 'dead');
  const eb = $('#enemyBar');
  if (t) { eb.hidden = false; eb.classList.toggle('boss', !!t.def.boss); $('#ebName').textContent = t.def.name + (t.sealed ? ` · MÜHÜRLÜ (${t.sealNeed} soru)` : t.rage > 0 ? ' · ÖFKELİ' : ''); $('#ebFill').style.transform = `scaleX(${clamp(t.hp / t.max, 0, 1)})`; eb.classList.toggle('sealed', t.sealed); }
  else eb.hidden = true;
  drawMap(o);
}
function drawMap(o) {
  const W = mapC.width, R = W / 2, sc = 1.3; mg.clearRect(0, 0, W, W);
  mg.save(); mg.beginPath(); mg.arc(R, R, R - 2, 0, Math.PI * 2); mg.clip();
  mg.fillStyle = '#c9b48a'; mg.fillRect(0, 0, W, W);
  mg.translate(R, R); mg.rotate(cam.yaw + Math.PI); // kameranın baktığı yön yukarı
  const tx = (x) => (x - P.pos.x) * -sc, tz = (z) => (z - P.pos.z) * sc;
  const pt = (x, z) => [tx(x), tz(z)];
  mg.lineCap = 'round';
  mg.strokeStyle = '#5a86a0'; mg.lineWidth = 7; mg.beginPath(); D.RIVER.forEach(([x, z], i) => { const [a, b] = pt(x, z); i ? mg.lineTo(a, b) : mg.moveTo(a, b); }); mg.stroke();
  mg.strokeStyle = '#8a6a44'; mg.lineWidth = 2.5; for (const r of D.ROADS) { mg.beginPath(); r.forEach(([x, z], i) => { const [a, b] = pt(x, z); i ? mg.lineTo(a, b) : mg.moveTo(a, b); }); mg.stroke(); }
  mg.fillStyle = '#6b4a2e'; for (const [x, z] of D.HOUSES) { const [a, b] = pt(x, z); mg.fillRect(a - 3, b - 3, 6, 6); }
  mg.fillStyle = 'rgba(60,90,50,.35)'; { const [a, b] = pt(D.PLACES.orman.x, D.PLACES.orman.z); mg.beginPath(); mg.arc(a, b, 40 * sc, 0, Math.PI * 2); mg.fill(); }
  mg.fillStyle = 'rgba(70,80,50,.45)'; { const [a, b] = pt(D.PLACES.bataklik.x, D.PLACES.bataklik.z); mg.beginPath(); mg.arc(a, b, 28 * sc, 0, Math.PI * 2); mg.fill(); }
  for (const s of D.STONES) { if (S.stones.includes(s.id)) continue; const [a, b] = pt(s.x, s.z); mg.fillStyle = '#3aa9e0'; mg.fillRect(a - 2.5, b - 2.5, 5, 5); }
  for (const f of D.FIRES) { const [a, b] = pt(f.x, f.z); mg.fillStyle = '#ff8a2a'; mg.beginPath(); mg.arc(a, b, 3, 0, Math.PI * 2); mg.fill(); }
  for (const n of npcs) { if (n.hideIf?.(S)) continue; const [a, b] = pt(n.pos.x, n.pos.z); mg.fillStyle = '#f5e7b0'; mg.beginPath(); mg.arc(a, b, 2.5, 0, Math.PI * 2); mg.fill(); }
  for (const e of enemies) { if (e.state === 'dead') continue; const [a, b] = pt(e.pos.x, e.pos.z); mg.fillStyle = e.def.boss ? '#c040ff' : '#c0302a'; mg.beginPath(); mg.arc(a, b, e.def.boss ? 4.5 : 2.6, 0, Math.PI * 2); mg.fill(); }
  const tp = atPos(o.at);
  if (tp) {
    let [a, b] = pt(tp.x, tp.z); const d = Math.hypot(a, b); if (d > R - 10) { a *= (R - 10) / d; b *= (R - 10) / d; }
    mg.save(); mg.translate(a, b); mg.rotate(-(cam.yaw + Math.PI)); mg.fillStyle = '#ffd257'; mg.strokeStyle = '#3a2400'; mg.lineWidth = 2;
    mg.beginPath(); mg.moveTo(0, -7); mg.lineTo(6, 0); mg.lineTo(0, 7); mg.lineTo(-6, 0); mg.closePath(); mg.fill(); mg.stroke(); mg.restore();
  }
  mg.restore();
  // oyuncu oku (ekranda sabit, bakış yönüne döner)
  mg.save(); mg.translate(R, R); mg.rotate(-angDiff(cam.yaw, P.yaw)); mg.fillStyle = '#fff'; mg.strokeStyle = '#000'; mg.lineWidth = 1.5;
  mg.beginPath(); mg.moveTo(0, -8); mg.lineTo(5.5, 6); mg.lineTo(0, 3); mg.lineTo(-5.5, 6); mg.closePath(); mg.fill(); mg.stroke(); mg.restore();
  // pusula: K harfi kuzeyi (-z) gösterir
  const nA = -(cam.yaw + Math.PI) + Math.PI; mg.fillStyle = '#3a2400'; mg.font = 'bold 12px Georgia'; mg.textAlign = 'center'; mg.textBaseline = 'middle';
  mg.fillText('K', R + Math.sin(nA) * (R - 9), R - Math.cos(nA) * (R - 9));
}

/* ================= Ana döngü ================= */
let lastEnter = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - clock.last) / 1000); clock.last = now;
  if (document.hidden) return;
  const playing = game.running && !game.overlay;
  if (game.hitstop > 0) { game.hitstop -= dt; dt *= 0.15; }
  if (playing) {
    clock.t += dt;
    updatePlayer(dt);
    for (const e of [...enemies]) updateEnemy(e, dt);
    updateOrbs(dt);
    // görev tetikleri
    if (now - lastEnter > 500) {
      lastEnter = now;
      if (D.questStep(S, 'albasti') === 0 && Math.hypot(P.pos.x - D.PLACES.harabe.x, P.pos.z - D.PLACES.harabe.z) < 24) fire('enter:harabe');
      syncSpawns();
    }
    game.saveT += dt; if (game.saveT > 15) { game.saveT = 0; save(); }
  } else {
    P.model.root.position.copy(P.pos); P.model.root.rotation.y = P.yaw;
  }
  if (!game.running) {
    // Menüde kamera köyün etrafında yavaşça döner
    cam.yaw += dt * 0.05;
  }
  updateNpcs(playing ? dt : 0);
  world.update(clock.t, playing ? dt : dt * 0.2);
  for (const f of world.fires) f.tick(now / 1000);
  for (const s of Object.values(world.stones)) s.rune.rotation.z += dt;
  for (const s of world.sezgi) if (s.mesh.visible) { s.mesh.rotation.y += dt * 2; s.mesh.material.opacity = 0.55 + Math.sin(now / 200) * 0.3; }
  tickBursts(dt); updateAtmosphere(dt); updateCamera(dt); tickFloaters(dt);
  if (game.running) updateHud();
  renderer.render(scene, camera);
}

/* ================= Başlat ================= */
(async () => {
  await loadHero(); buildPlayer();
  syncSpawns();
  $('#loading').hidden = true;
  $('#mnContinue').textContent = hadSave ? 'Devam et' : 'Oyna';
  $('#mnNew').hidden = !hadSave;
  showOverlay('menu');
  camera.position.set(P.pos.x + 8, P.pos.y + 4, P.pos.z + 8);
  requestAnimationFrame((t) => { clock.last = t; frame(t); });
  window.__avci = { S, P, enemies, game, fire, startQuest, quiz, renderer }; // tarayıcı testleri için
})();
