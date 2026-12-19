// Gölge Avcısı dünyası: arazi, nehir, orman, köy, değirmen, kamp, bataklık, harabe, gökyüzü.
// Tüm model ve dokular koddan üretilir; dışarıdan dosya yüklenmez.
import * as THREE from '../vendor/three-0.187.0.min.mjs';
import { PLACES, ROADS, RIVER, BRIDGE, HOUSES, STONES, FIRES, CLUES, TRACKS } from './avci-data.js';

export const SIZE = 360;
export const LIMIT = 168;
export const WATER = 0.6;

/* ---------- gürültü ---------- */
function hash(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, o = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f); f *= 2.03; a *= 0.5; } return s; }
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az; const l = dx * dx + dz * dz;
  let t = l ? ((px - ax) * dx + (pz - az) * dz) / l : 0; t = Math.max(0, Math.min(1, t));
  const x = ax + dx * t - px, z = az + dz * t - pz; return Math.sqrt(x * x + z * z);
}
export function lineDist(px, pz, line) { let d = Infinity; for (let i = 0; i < line.length - 1; i++) d = Math.min(d, segDist(px, pz, line[i][0], line[i][1], line[i + 1][0], line[i + 1][1])); return d; }
export const roadDist = (x, z) => Math.min(...ROADS.map((r) => lineDist(x, z, r)));
export const riverDist = (x, z) => lineDist(x, z, RIVER);

const FLAT = [
  { ...PLACES.koy, r: 32, h: null }, { ...PLACES.degirmen, r: 10, h: null }, { ...PLACES.kamp, r: 18, h: null },
  { ...PLACES.harabe, r: 24, h: null }, { x: BRIDGE.x, z: BRIDGE.z, r: 6, h: null, bridge: true },
];
function rawHeight(x, z) {
  const r = Math.hypot(x, z);
  let h = 3 + fbm(x * 0.011 + 10, z * 0.011 - 4) * 16 - 8 + fbm(x * 0.05, z * 0.05, 3) * 2.5;
  h += smooth(132, 178, r) * 46 * (0.7 + 0.5 * fbm(x * 0.03, z * 0.03, 2));
  return h;
}
for (const f of FLAT) f.h = Math.max(WATER + 1.4, rawHeight(f.x, f.z));
const SWAMP = PLACES.bataklik;

function baseHeight(x, z) {
  let h = rawHeight(x, z);
  for (const f of FLAT) { const d = Math.hypot(x - f.x, z - f.z); const k = 1 - smooth(f.r * 0.6, f.r * 1.3, d); h = h + (f.h - h) * k; }
  const ds = Math.hypot(x - SWAMP.x, z - SWAMP.z);
  const ks = 1 - smooth(SWAMP.r * 0.5, SWAMP.r * 1.2, ds);
  h = h + (WATER + 0.1 + fbm(x * 0.15, z * 0.15, 2) * 1.2 - h) * ks;
  const rd = roadDist(x, z); h -= (1 - smooth(1.5, 4, rd)) * 0.25;
  const dr = riverDist(x, z);
  const bank = 1 - smooth(3.5, 10, dr);
  h = h + (WATER - 1.8 - h) * bank;
  return h;
}

/* ---------- arazi ızgarası: yürüme yüksekliği ızgaradan okunur, böylece ayak tam yere basar ---------- */
const N = 150; const STEP = SIZE / N;
const H = new Float32Array((N + 1) * (N + 1));
for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = baseHeight(-SIZE / 2 + i * STEP, -SIZE / 2 + j * STEP);

export const BRIDGE_Y = FLAT[4].h + 0.35;
function onBridge(x, z) {
  // Köprü doğu-batı yönünde, nehri dik keser
  return Math.abs(z - BRIDGE.z) < BRIDGE.w / 2 && Math.abs(x - BRIDGE.x) < BRIDGE.len / 2;
}
export function groundAt(x, z) {
  const fx = (x + SIZE / 2) / STEP, fz = (z + SIZE / 2) / STEP;
  const i = Math.max(0, Math.min(N - 1, Math.floor(fx))), j = Math.max(0, Math.min(N - 1, Math.floor(fz)));
  const u = Math.min(1, Math.max(0, fx - i)), v = Math.min(1, Math.max(0, fz - j));
  const a = H[j * (N + 1) + i], b = H[j * (N + 1) + i + 1], c = H[(j + 1) * (N + 1) + i], d = H[(j + 1) * (N + 1) + i + 1];
  // PlaneGeometry üçgenleri: (a, c, b) ve (c, d, b)
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
export function heightAt(x, z) {
  const g = groundAt(x, z);
  return onBridge(x, z) ? Math.max(g, BRIDGE_Y) : g;
}
export const inWater = (x, z) => !onBridge(x, z) && groundAt(x, z) < WATER - 0.55;

/* ---------- çarpışma: dairesel engeller, ızgarada ---------- */
const CELL = 12; const grid = new Map();
const camGrid = new Map(); // kamera için: ağaç taçları gövdeden geniş
function gridAdd(g, c) { const k = `${Math.floor(c.x / CELL)},${Math.floor(c.z / CELL)}`; if (!g.has(k)) g.set(k, []); g.get(k).push(c); }
export function addCollider(x, z, r, camR = r) {
  gridAdd(grid, { x, z, r }); gridAdd(camGrid, { x, z, r: camR });
}
export function collide(p, rad) {
  const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const list = grid.get(`${cx + a},${cz + b}`); if (!list) continue;
    for (const c of list) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + rad;
      if (d < m && d > 1e-4) { p.x = c.x + (dx / d) * m; p.z = c.z + (dz / d) * m; }
    }
  }
  const r = Math.hypot(p.x, p.z); if (r > LIMIT) { p.x *= LIMIT / r; p.z *= LIMIT / r; }
}

/** Kamera için: a'dan b'ye giden doğruda ilk engelin oranı (0..1). Engel yoksa 1. */
export function rayBlock(ax, az, bx, bz, pad = 0.35) {
  const len = Math.hypot(bx - ax, bz - az); if (len < 0.01) return 1;
  const seen = new Set(); let best = 1;
  for (let t = 0; t <= 1.0001; t += 1.5 / len) {
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t; const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const k = `${cx + a},${cz + b}`;
    if (seen.has(k)) continue; seen.add(k); const list = camGrid.get(k); if (!list) continue;
    for (const c of list) {
      // doğru-çember kesişimi
      const dx = bx - ax, dz = bz - az, fx = ax - c.x, fz = az - c.z, r = c.r + pad;
      const A = dx * dx + dz * dz, B = 2 * (fx * dx + fz * dz), C = fx * fx + fz * fz - r * r; const disc = B * B - 4 * A * C;
      if (disc < 0 || C < 0) continue; const h = (-B - Math.sqrt(disc)) / (2 * A); if (h > 0.05 && h < best) best = h;
    }
    }
  }
  return best;
}

/* ---------- malzemeler ---------- */
const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...o });

function placedOk(x, z, minRoad = 4) {
  if (Math.hypot(x, z) > LIMIT - 2) return false;
  for (const p of Object.values(PLACES)) if (p !== PLACES.orman && p !== PLACES.bataklik && Math.hypot(x - p.x, z - p.z) < p.r + 4) return false;
  if (roadDist(x, z) < minRoad || riverDist(x, z) < 8) return false;
  for (const s of [...STONES, ...FIRES]) if (Math.hypot(x - s.x, z - s.z) < 5) return false;
  return true;
}

export function buildWorld(scene, Q) {
  const rand = rng(1907);
  const updates = [];
  const world = { updates, sezgi: [], fires: [], stones: {}, lights: [] };

  /* gökyüzü kubbesi */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#5f86b8') }, mid: { value: new THREE.Color('#f2c38f') }, bot: { value: new THREE.Color('#c9a07a') }, sunDir: { value: new THREE.Vector3(0.5, 0.35, -0.6).normalize() }, dark: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform vec3 sunDir; uniform float dark; varying vec3 vP;
      void main(){ float y = vP.y; vec3 c = y > 0.0 ? mix(mid, top, pow(clamp(y*1.6,0.0,1.0),0.7)) : mix(mid, bot, clamp(-y*4.0,0.0,1.0));
      float s = max(dot(normalize(vP), sunDir), 0.0); c += vec3(1.0,0.8,0.5) * (pow(s, 280.0) * 2.5 + pow(s, 12.0) * 0.28) * (1.0 - dark);
      c = mix(c, vec3(0.13,0.12,0.2) * (0.6 + 0.4*y), dark); gl_FragColor = vec4(c,1.0); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), skyMat);
  sky.frustumCulled = false; scene.add(sky); world.sky = sky; world.skyMat = skyMat;

  /* arazi */
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, N, N); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position; const col = new Float32Array(pos.count * 3);
  const cGrass = new THREE.Color('#6f8f3e'), cGrass2 = new THREE.Color('#8c9c48'), cDark = new THREE.Color('#4b6a2e'), cDirt = new THREE.Color('#8a6c48'),
    cRock = new THREE.Color('#7d7a72'), cSand = new THREE.Color('#a89470'), cSwamp = new THREE.Color('#4a5236'), cSnow = new THREE.Color('#d9dde0'), tmp = new THREE.Color();
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), z = pos.getZ(k); const i = k % (N + 1), j = Math.floor(k / (N + 1)); const h = H[j * (N + 1) + i];
    pos.setY(k, h);
    const n = fbm(x * 0.08, z * 0.08, 2);
    tmp.copy(cGrass).lerp(cGrass2, n).lerp(cDark, smooth(0.55, 0.85, fbm(x * 0.02 + 5, z * 0.02, 2)) * 0.8);
    if (Math.hypot(x - PLACES.orman.x, z - PLACES.orman.z) < 50) tmp.lerp(cDark, 0.45);
    const hx = baseHeight(x + 1, z) - h, hz = baseHeight(x, z + 1) - h; const slope = Math.hypot(hx, hz);
    tmp.lerp(cRock, smooth(0.6, 1.4, slope));
    if (h > 26) tmp.lerp(cSnow, smooth(26, 36, h));
    const ds = Math.hypot(x - SWAMP.x, z - SWAMP.z); tmp.lerp(cSwamp, (1 - smooth(SWAMP.r * 0.6, SWAMP.r * 1.2, ds)) * 0.85);
    tmp.lerp(cSand, 1 - smooth(4, 9, riverDist(x, z)));
    const rd = roadDist(x, z); tmp.lerp(cDirt, (1 - smooth(1.4, 3.2, rd)) * 0.9);
    const dv = Math.hypot(x, z); tmp.lerp(cDirt, (1 - smooth(8, 14, dv)) * 0.55);
    col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  ground.receiveShadow = true; scene.add(ground); world.ground = ground;

  /* su */
  const water = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE, 1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshPhongMaterial({ color: '#3d6f86', transparent: true, opacity: 0.78, shininess: 90, specular: '#cfe8ff' }));
  water.position.y = WATER; scene.add(water);
  updates.push((t) => { water.position.y = WATER + Math.sin(t * 0.8) * 0.04; });

  /* köprü */
  {
    const g = new THREE.Group(); const wood = lam('#7a5434'), dark = lam('#4e3422');
    const deck = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE.len, 0.3, BRIDGE.w), wood); deck.position.y = BRIDGE_Y - 0.15; g.add(deck);
    for (let i = -BRIDGE.len / 2 + 1; i <= BRIDGE.len / 2 - 1; i += 2.2) for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.3, 0.22), dark); post.position.set(i, BRIDGE_Y + 0.5, s * (BRIDGE.w / 2 - 0.1)); g.add(post);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4, 0.3), dark); leg.position.set(i, BRIDGE_Y - 2.2, s * (BRIDGE.w / 2 - 0.3)); g.add(leg);
    }
    for (const s of [-1, 1]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE.len, 0.14, 0.14), wood); rail.position.set(0, BRIDGE_Y + 1.1, s * (BRIDGE.w / 2 - 0.1)); g.add(rail); }
    g.position.set(BRIDGE.x, 0, BRIDGE.z); g.traverse((o) => { o.castShadow = true; o.receiveShadow = true; }); scene.add(g);
  }

  /* ağaçlar: instanced */
  const trunkG = new THREE.CylinderGeometry(0.18, 0.3, 1, 6); trunkG.translate(0, 0.5, 0);
  const coneG = new THREE.ConeGeometry(1, 1, 7); coneG.translate(0, 0.5, 0);
  const blobG = new THREE.IcosahedronGeometry(1, 0);
  const treeCount = Q.trees;
  const trunks = new THREE.InstancedMesh(trunkG, lam('#5a4030'), treeCount * 2);
  const pines = new THREE.InstancedMesh(coneG, lam('#2f5a35'), treeCount * 3);
  const leafy = new THREE.InstancedMesh(blobG, lam('#5f8a36'), treeCount);
  const deadT = new THREE.InstancedMesh(trunkG, lam('#3b3530'), 160);
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3(), e3 = new THREE.Euler(), c3 = new THREE.Color();
  let nt = 0, np = 0, nl = 0, nd = 0;
  const put = (mesh, idx, x, y, z, sx, sy, sz, ry = 0, rx = 0) => { p3.set(x, y, z); e3.set(rx, ry, 0); q4.setFromEuler(e3); s3.set(sx, sy, sz); m4.compose(p3, q4, s3); mesh.setMatrixAt(idx, m4); };
  for (let tries = 0; tries < treeCount * 8 && nt < treeCount * 2 - 1; tries++) {
    const x = (rand() - 0.5) * SIZE * 0.95, z = (rand() - 0.5) * SIZE * 0.95;
    const inForest = Math.hypot(x - PLACES.orman.x, z - PLACES.orman.z) < 52;
    const dSwamp = Math.hypot(x - SWAMP.x, z - SWAMP.z);
    const density = inForest ? 0.95 : 0.28 + fbm(x * 0.02, z * 0.02, 2) * 0.4;
    if (rand() > density) continue;
    if (!placedOk(x, z, 4.5)) continue;
    if (inForest && Math.hypot(x - PLACES.orman.x, z - PLACES.orman.z) < 16) continue; // ormanın ortasında açıklık: kurt yatağı
    const y = groundAt(x, z); if (y < WATER + 0.3 || y > 30) continue;
    if (dSwamp < SWAMP.r * 1.1) {
      if (nd < 160) { const s = 0.8 + rand() * 0.8; put(deadT, nd++, x, y - 0.2, z, s, 3 + rand() * 4, s, 0, (rand() - 0.5) * 0.3); addCollider(x, z, 0.35); }
      continue;
    }
    const s = 0.8 + rand() * 0.7;
    if (rand() < (inForest ? 0.8 : 0.55)) {
      const th = 1.5 * s; put(trunks, nt++, x, y, z, s, th, s);
      for (let l = 0; l < 3; l++) { put(pines, np, x, y + th + l * 1.5 * s - 0.4, z, (2.4 - l * 0.6) * s, 2.6 * s, (2.4 - l * 0.6) * s, rand() * 3); c3.setHSL(0.33 + rand() * 0.05, 0.35, 0.22 + rand() * 0.08); pines.setColorAt(np++, c3); }
    } else {
      const th = 2.2 * s; put(trunks, nt++, x, y, z, s * 1.1, th, s * 1.1);
      put(leafy, nl, x, y + th + 1.3 * s, z, 2.1 * s, 1.8 * s, 2.1 * s, rand() * 3); c3.setHSL(0.18 + rand() * 0.08, 0.45, 0.3 + rand() * 0.1); leafy.setColorAt(nl++, c3);
    }
    addCollider(x, z, 0.45 * s, 1.9 * s);
  }
  for (const [m, n] of [[trunks, nt], [pines, np], [leafy, nl], [deadT, nd]]) { m.count = n; m.castShadow = true; m.receiveShadow = true; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; scene.add(m); }

  /* kayalar */
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), lam('#86827a'), 220); let nr = 0;
  for (let tries = 0; tries < 900 && nr < 220; tries++) {
    const x = (rand() - 0.5) * SIZE * 0.95, z = (rand() - 0.5) * SIZE * 0.95; if (!placedOk(x, z, 3)) continue;
    const s = 0.4 + rand() * rand() * 2.4; const y = groundAt(x, z);
    put(rocks, nr, x, y + s * 0.2, z, s * (1 + rand() * 0.5), s * (0.6 + rand() * 0.4), s, rand() * 6, rand()); c3.setHSL(0.1, 0.05, 0.42 + rand() * 0.15); rocks.setColorAt(nr++, c3);
    if (s > 0.9) addCollider(x, z, s * 0.9);
  }
  rocks.count = nr; rocks.castShadow = true; rocks.receiveShadow = true; rocks.instanceColor.needsUpdate = true; scene.add(rocks);

  /* çimen öbekleri */
  if (Q.grass) {
    const gg = new THREE.ConeGeometry(0.12, 0.7, 3); gg.translate(0, 0.35, 0);
    const grass = new THREE.InstancedMesh(gg, lam('#86a246'), Q.grass); let ng = 0;
    for (let tries = 0; tries < Q.grass * 3 && ng < Q.grass; tries++) {
      const x = (rand() - 0.5) * 300, z = (rand() - 0.5) * 300; const y = groundAt(x, z);
      if (y < WATER + 0.2 || roadDist(x, z) < 2 || Math.hypot(x, z) < 10) continue;
      const s = 0.7 + rand() * 0.9; put(grass, ng, x, y - 0.05, z, s, s, s, rand() * 6, (rand() - 0.5) * 0.5); c3.setHSL(0.2 + rand() * 0.06, 0.45, 0.32 + rand() * 0.14); grass.setColorAt(ng++, c3);
    }
    grass.count = ng; grass.instanceColor.needsUpdate = true; grass.receiveShadow = true; scene.add(grass);
  }

  /* evler */
  const plaster = lam('#e3d6bd'), timber = lam('#5b3f2a'), roof = lam('#8e3b2a'), roof2 = lam('#6d5a3a'), stone = lam('#8b8780'), door = lam('#4a2f1d'), win = lam('#ffcf7a', { emissive: '#7a4a10' });
  function house(x, z, w, d, ry, opt = {}) {
    const g = new THREE.Group(); const hgt = opt.h || 3;
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.6, d + 0.3), stone); base.position.y = 0.3; g.add(base);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), opt.wall || plaster); body.position.y = 0.6 + hgt / 2; g.add(body);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.25, hgt, 0.25), timber); b.position.set(sx * w / 2, 0.6 + hgt / 2, sz * d / 2); g.add(b); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.22, d + 0.1), timber); beam.position.y = 0.6 + hgt; g.add(beam);
    const r = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, d) / 2 + 0.6, 2.4, 4), opt.roof || (rand() < 0.5 ? roof : roof2));
    r.rotation.y = Math.PI / 4; r.scale.set(1, 1, d / w); r.position.y = 0.6 + hgt + 1.2; g.add(r);
    const dr = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.12), door); dr.position.set(0, 0.6 + 0.95, d / 2 + 0.02); g.add(dr);
    for (const sx of [-1, 1]) { const wn = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.1), win); wn.position.set(sx * w * 0.3, 0.6 + hgt * 0.6, d / 2 + 0.03); g.add(wn); }
    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.8, 0.6), stone); ch.position.set(w * 0.25, 0.6 + hgt + 1.6, -d * 0.15); g.add(ch);
    g.position.set(x, groundAt(x, z) - 0.2, z); g.rotation.y = ry;
    g.traverse((o) => { o.castShadow = true; o.receiveShadow = true; }); scene.add(g);
    const rr = Math.max(w, d) / 2; const ca = Math.cos(ry), sa = Math.sin(ry);
    // Dikdörtgeni birkaç daireyle kaplayarak çarpışma
    for (let a = -w / 2 + rr * 0.5; a <= w / 2 - rr * 0.4; a += Math.min(w, d) * 0.5) for (let b = -d / 2 + Math.min(w, d) * 0.25; b <= d / 2; b += Math.min(w, d) * 0.5) {
      addCollider(x + a * ca + b * sa, z - a * sa + b * ca, Math.min(w, d) * 0.42);
    }
    return g;
  }
  for (const [x, z, w, d, ry] of HOUSES) house(x, z, w, d, ry);

  /* köy meydanı: kuyu, çit, ilan tahtası */
  {
    const g = new THREE.Group(); const y = groundAt(0, 0);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.9, 10, 1, true), stone); ring.position.y = 0.45; g.add(ring);
    const wtr = new THREE.Mesh(new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2), lam('#2b4a5a')); wtr.position.y = 0.4; g.add(wtr);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.2, 0.15), timber); p.position.set(s * 1, 1.1, 0); g.add(p); }
    const rf = new THREE.Mesh(new THREE.ConeGeometry(1.6, 0.9, 4), roof); rf.rotation.y = Math.PI / 4; rf.position.y = 2.5; g.add(rf);
    g.position.set(0, y, 0); g.traverse((o) => { o.castShadow = true; }); scene.add(g); addCollider(0, 0, 1.4);
    // ilan tahtası
    const b = new THREE.Group();
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.4, 0.15), timber); p.position.set(s * 0.9, 1.2, 0); b.add(p); }
    const board = new THREE.Mesh(new THREE.BoxGeometry(2, 1.2, 0.1), lam('#8a6a44')); board.position.y = 1.7; b.add(board);
    for (let i = 0; i < 4; i++) { const pp = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.5), lam('#efe2c4', { side: THREE.DoubleSide })); pp.position.set(-0.6 + i * 0.4, 1.7 + (i % 2) * 0.15, 0.06); pp.rotation.z = (rand() - 0.5) * 0.3; b.add(pp); }
    b.position.set(6, groundAt(6, 2), 2); b.rotation.y = -0.6; scene.add(b); addCollider(6, 2, 0.8);
    // çit halkası (köyün kenarında, yollara açık)
    const fence = lam('#6b4b30');
    for (let a = 0; a < Math.PI * 2; a += 0.05) {
      const fx = Math.cos(a) * 30, fz = Math.sin(a) * 30; if (roadDist(fx, fz) < 4) continue;
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.1, 0.16), fence); p.position.set(fx, groundAt(fx, fz) + 0.5, fz); scene.add(p);
      if (Math.round(a / 0.05) % 2 === 0) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 3.2), fence); r.position.set(fx, groundAt(fx, fz) + 0.8, fz); r.rotation.y = -a; scene.add(r); }
      addCollider(fx, fz, 0.6);
    }
    // saman balyaları, fıçılar
    for (let i = 0; i < 10; i++) {
      const a = rand() * Math.PI * 2, r = 16 + rand() * 10; const x = Math.cos(a) * r, z = Math.sin(a) * r; if (roadDist(x, z) < 3 || HOUSES.some(([hx, hz]) => Math.hypot(hx - x, hz - z) < 6)) continue;
      const m = i % 2 ? new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1, 8), lam('#7a5a3a')) : new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 0.9), lam('#d2b263'));
      m.position.set(x, groundAt(x, z) + 0.45, z); m.rotation.y = rand() * 3; m.castShadow = true; scene.add(m); addCollider(x, z, 0.7);
    }
  }

  /* değirmen (yel değirmeni) */
  {
    const p = PLACES.degirmen; const g = house(p.x, p.z, 5, 5, 0.6, { h: 5, roof: roof2 });
    const hub = new THREE.Group(); hub.position.set(0, 6.3, 2.8); g.add(hub);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group(); arm.rotation.z = (i * Math.PI) / 2;
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 5, 0.2), timber); pole.position.y = 2.5; arm.add(pole);
      const sail = new THREE.Mesh(new THREE.BoxGeometry(1.2, 4, 0.05), lam('#efe6d0')); sail.position.set(0.7, 2.8, 0); arm.add(sail);
      hub.add(arm);
    }
    updates.push((t, dt) => { hub.rotation.z += dt * 0.6; });
  }

  /* haydut kampı: çadırlar, kazık çit, ateş */
  {
    const p = PLACES.kamp; const tent = lam('#7d6b52'), tent2 = lam('#5e4a3a');
    for (let i = 0; i < 4; i++) {
      const a = i * 1.6 + 0.4, x = p.x + Math.cos(a) * 9, z = p.z + Math.sin(a) * 9;
      const t = new THREE.Mesh(new THREE.ConeGeometry(2.4, 2.8, 4), i % 2 ? tent : tent2); t.position.set(x, groundAt(x, z) + 1.4, z); t.rotation.y = a; t.castShadow = true; scene.add(t); addCollider(x, z, 2);
    }
    for (let a = 0; a < Math.PI * 2; a += 0.11) {
      if (Math.abs(a - 3.6) < 0.4) continue; // giriş batıya bakar
      const x = p.x + Math.cos(a) * 15, z = p.z + Math.sin(a) * 15;
      const s = new THREE.Mesh(new THREE.ConeGeometry(0.22, 2.4, 5), timber); s.position.set(x, groundAt(x, z) + 1.1, z); s.castShadow = true; scene.add(s); addCollider(x, z, 0.5);
    }
    world.fires.push(fire(scene, p.x - 2, p.z + 1, 1));
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.6, 6), timber); pole.position.set(106, groundAt(106, 46) + 1.3, 46.6); scene.add(pole);
  }

  /* harabe: kırık sütunlar, kemer, taş halka */
  {
    const p = PLACES.harabe; const st = lam('#8f8b84'), moss = lam('#6c7a58');
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, x = p.x + Math.cos(a) * 15, z = p.z + Math.sin(a) * 15; const h = 2 + hash(i, 7) * 5;
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, h, 8), i % 3 ? st : moss); c.position.set(x, groundAt(x, z) + h / 2, z); c.rotation.z = (hash(i, 3) - 0.5) * 0.15; c.castShadow = true; scene.add(c); addCollider(x, z, 0.9);
      if (h > 5.5) { const cap = new THREE.Mesh(new THREE.BoxGeometry(2, 0.5, 2), st); cap.position.set(x, groundAt(x, z) + h + 0.2, z); scene.add(cap); }
    }
    const arch = new THREE.Group();
    for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(1.4, 7, 1.4), st); c.position.set(s * 3, 3.5, 0); arch.add(c); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(8, 1.2, 1.6), st); top.position.y = 7.4; arch.add(top);
    arch.position.set(p.x, groundAt(p.x, p.z + 18), p.z + 18); arch.traverse((o) => { o.castShadow = true; }); scene.add(arch);
    addCollider(p.x - 3, p.z + 18, 1); addCollider(p.x + 3, p.z + 18, 1);
    const altar = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.4, 0.6, 12), st); altar.position.set(p.x, groundAt(p.x, p.z) + 0.2, p.z - 4); scene.add(altar);
    const glow = new THREE.PointLight('#a066ff', 0, 30, 1.6); glow.position.set(p.x, groundAt(p.x, p.z) + 4, p.z - 4); scene.add(glow); world.ruinLight = glow;
  }

  /* kamp ateşleri */
  for (const f of FIRES) world.fires.push(fire(scene, f.x, f.z, 1, true));

  /* bilgi taşları */
  for (const s of STONES) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 2.6, 5), lam('#6f6c66')); m.position.y = 1.2; m.rotation.y = hash(s.x, s.z) * 3; g.add(m);
    const rune = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.06, 6, 16), new THREE.MeshBasicMaterial({ color: '#7fd4ff' })); rune.position.set(0, 1.5, 0.62); g.add(rune);
    const light = new THREE.PointLight('#7fd4ff', 1.2, 8, 2); light.position.set(0, 1.8, 1); g.add(light);
    g.position.set(s.x, groundAt(s.x, s.z), s.z); g.traverse((o) => { o.castShadow = true; }); scene.add(g); addCollider(s.x, s.z, 0.8);
    world.stones[s.id] = { group: g, rune, light };
  }

  /* Sezgi ile görünen izler */
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ff5a3c', transparent: true, opacity: 0.85, depthWrite: false });
  for (const c of CLUES) {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), glowMat.clone()); m.position.set(c.x, groundAt(c.x, c.z) + 0.9, c.z); m.visible = false; scene.add(m);
    world.sezgi.push({ mesh: m, clue: c });
  }
  for (const [x, z] of TRACKS) {
    for (const o of [-0.4, 0.4]) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.22, 6).rotateX(-Math.PI / 2), glowMat.clone()); m.position.set(x + o, groundAt(x, z) + 0.06, z + o * 0.6); m.visible = false; scene.add(m);
      world.sezgi.push({ mesh: m, track: true });
    }
  }

  /* bataklık sisi ve ateşböcekleri */
  {
    const n = Q.particles; const g = new THREE.BufferGeometry(); const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = rand() * Math.PI * 2, r = rand() * 34; arr[i * 3] = SWAMP.x + Math.cos(a) * r; arr[i * 3 + 2] = SWAMP.z + Math.sin(a) * r; arr[i * 3 + 1] = groundAt(arr[i * 3], arr[i * 3 + 2]) + 0.5 + rand() * 3; }
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: '#c8ff9a', size: 0.25, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(pts); const base = arr.slice();
    updates.push((t) => { for (let i = 0; i < n; i++) { arr[i * 3] = base[i * 3] + Math.sin(t * 0.5 + i) * 0.8; arr[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * 0.9 + i * 1.7) * 0.4; } g.attributes.position.needsUpdate = true; });
  }

  world.update = (t, dt) => { for (const u of updates) u(t, dt); };
  return world;
}

/* kamp ateşi: taş halka, odun, titreyen ışık, kıvılcımlar */
function fire(scene, x, z, s = 1, rest = false) {
  const g = new THREE.Group(); const y = groundAt(x, z);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25, 0), lam('#6e6a64')); r.position.set(Math.cos(a) * 0.8, 0.1, Math.sin(a) * 0.8); g.add(r); }
  for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 5), lam('#4b3020')); l.rotation.z = Math.PI / 2; l.rotation.y = i; l.position.y = 0.15; g.add(l); }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.1, 6), new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.9 })); flame.position.y = 0.6; g.add(flame);
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 6), new THREE.MeshBasicMaterial({ color: '#fff1a8' })); inner.position.y = 0.45; g.add(inner);
  const light = new THREE.PointLight('#ff9a3c', 2.5, 14, 1.8); light.position.y = 1.2; g.add(light);
  g.position.set(x, y, z); g.scale.setScalar(s); scene.add(g); addCollider(x, z, 0.9);
  return { group: g, rest, x, z, tick: (t) => { const f = 0.85 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.07; flame.scale.set(f, 0.9 + Math.sin(t * 9) * 0.15, f); light.intensity = 2.2 * f; } };
}
