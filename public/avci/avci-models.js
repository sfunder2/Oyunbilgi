// Gölge Avcısı karakterleri: avcı, köylüler, haydutlar, kurt, gulyabani ve Albastı.
// Hepsi basit geometrilerden kurulan özgün, düşük poligonlu modeller; animasyonlar koddan (prosedürel).
import * as THREE from '../vendor/three-0.187.0.min.mjs';

const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...o });
const glow = (color) => new THREE.MeshBasicMaterial({ color });
function box(w, h, d, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; }
function piv(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }

function sword(mat = lam('#c9d2da', { emissive: '#1a2228' }), len = 1.05) {
  const g = new THREE.Group();
  g.add(box(0.07, 0.24, 0.07, lam('#3b2a1e'), 0, -0.02, 0));
  g.add(box(0.32, 0.05, 0.07, lam('#a8873e'), 0, 0.11, 0));
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, len, 0.018), mat); blade.position.y = 0.13 + len / 2; g.add(blade);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 4), mat); tip.position.y = 0.13 + len + 0.05; g.add(tip);
  g.userData.blade = blade;
  return g;
}

/**
 * İnsansı model. Döndürülen nesnedeki parçalar animasyon için kullanılır.
 * o: { skin, shirt, pants, boots, hood, cloak, hair, beard, scale, dress, sword, hunch, armLen, eyes, scarf }
 */
export function humanoid(o = {}) {
  const root = new THREE.Group(); const body = piv(root, 0, 0, 0);
  const skin = lam(o.skin || '#d9a67e'), shirt = lam(o.shirt || '#4b4a52'), pants = lam(o.pants || '#3a3128'), boots = lam(o.boots || '#2a1f17');
  const hips = piv(body, 0, 0.95, 0);
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = piv(hips, s * 0.13, 0, 0);
    leg.add(box(0.17, 0.5, 0.19, pants, 0, -0.25, 0));
    const knee = piv(leg, 0, -0.48, 0);
    knee.add(box(0.15, 0.42, 0.17, pants, 0, -0.2, 0));
    knee.add(box(0.17, 0.14, 0.27, boots, 0, -0.42, 0.04));
    legs.push({ leg, knee });
  }
  const torso = piv(hips, 0, 0.02, 0);
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.21, 0.66, 7), shirt); chest.position.y = 0.33; torso.add(chest);
  if (o.dress) { const d = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.0, 8, 1, true), lam(o.dress, { side: THREE.DoubleSide })); d.position.y = -0.38; torso.add(d); }
  const belt = box(0.46, 0.08, 0.36, lam('#3b2a1e'), 0, 0.04, 0); torso.add(belt);
  if (o.strap) { const st = box(0.06, 0.8, 0.4, lam('#3b2a1e'), 0, 0.36, 0); st.rotation.z = 0.7; torso.add(st); }
  if (o.medallion) { const md = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 10), lam('#d1b25a', { emissive: '#3a2a00' })); md.rotation.x = Math.PI / 2; md.position.set(0, 0.48, 0.25); torso.add(md); }
  const neck = piv(torso, 0, 0.68, 0);
  const head = piv(neck, 0, 0.14, 0);
  head.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 1), skin));
  if (o.hair) { const h = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), lam(o.hair)); h.position.y = 0.02; head.add(h); }
  if (o.longHair) { for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.07, 1.1, 4), lam(o.longHair)); c.position.set(-0.12 + i * 0.06, -0.45, -0.12); c.rotation.x = Math.PI + 0.12; head.add(c); } }
  if (o.beard) { const b = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 6), lam(o.beard)); b.position.set(0, -0.15, 0.07); b.rotation.x = Math.PI; head.add(b); }
  if (o.hood) {
    const hd = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), lam(o.hood)); hd.position.set(0, 0.02, -0.02); hd.rotation.x = -0.2; head.add(hd);
    const tipc = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.25, 6), lam(o.hood)); tipc.position.set(0, 0.04, -0.2); tipc.rotation.x = -1.9; head.add(tipc);
  }
  if (o.scarf) { const sc = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.6), lam(o.scarf)); sc.position.y = 0.03; head.add(sc); }
  if (o.bandana) head.add(box(0.33, 0.1, 0.33, lam(o.bandana), 0, 0.07, 0));
  if (o.eyes) { for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), glow(o.eyes)); e.position.set(s * 0.055, 0.02, 0.13); head.add(e); } }
  const arms = [];
  const armLen = o.armLen || 1;
  for (const s of [-1, 1]) {
    const sh = piv(torso, s * 0.33, 0.6, 0);
    sh.add(box(0.13, 0.36 * armLen, 0.14, shirt, 0, -0.17 * armLen, 0));
    const el = piv(sh, 0, -0.34 * armLen, 0);
    el.add(box(0.11, 0.32 * armLen, 0.12, o.sleeve ? lam(o.sleeve) : shirt, 0, -0.15 * armLen, 0));
    const hand = piv(el, 0, -0.33 * armLen, 0);
    hand.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.065, 0), skin));
    if (o.claws) for (let i = -1; i <= 1; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.2, 4), lam('#e8e2d0')); c.position.set(i * 0.035, -0.12, 0.03); c.rotation.x = Math.PI; hand.add(c); }
    arms.push({ sh, el, hand });
  }
  let cloak = null;
  if (o.cloak) {
    cloak = piv(torso, 0, 0.64, -0.2);
    const cg = new THREE.PlaneGeometry(0.62, 1.15, 1, 3); cg.translate(0, -0.575, 0);
    const cm = new THREE.Mesh(cg, lam(o.cloak, { side: THREE.DoubleSide })); cloak.add(cm);
  }
  let blade = null;
  if (o.sword) { blade = sword(o.swordMat); blade.rotation.x = Math.PI / 2; blade.position.set(0, -0.02, 0.02); arms[1].hand.add(blade); }
  if (o.backSword) { const bs = sword(lam('#e3e6ea', { emissive: '#22262a' }), 0.95); bs.position.set(0.05, 0.25, -0.24); bs.rotation.z = 0.6; torso.add(bs); }
  if (o.staff) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.7, 5), lam('#6b4a2e')); st.position.y = 0.2; arms[0].hand.add(st); }
  if (o.hunch) { torso.rotation.x = o.hunch; neck.rotation.x = -o.hunch * 0.7; }
  root.scale.setScalar(o.scale || 1);
  root.traverse((m) => { if (m.isMesh) { m.castShadow = true; } });
  return { root, body, hips, torso, neck, head, legs, arms, cloak, blade, kind: 'human', hunch: o.hunch || 0 };
}

export function wolf(o = {}) {
  const root = new THREE.Group(); const body = piv(root, 0, 0, 0);
  const fur = lam(o.fur || '#5d5a55'), dark = lam('#3a3734'), belly = lam('#8b857c');
  const trunk = piv(body, 0, 0.72, 0);
  trunk.add(box(0.42, 0.42, 1.0, fur, 0, 0, -0.05));
  trunk.add(box(0.48, 0.5, 0.45, fur, 0, 0.05, 0.35));
  trunk.add(box(0.34, 0.12, 0.8, belly, 0, -0.22, 0));
  const head = piv(trunk, 0, 0.18, 0.62);
  head.add(box(0.3, 0.28, 0.32, fur, 0, 0, 0.05));
  head.add(box(0.18, 0.16, 0.28, dark, 0, -0.05, 0.3));
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 4), fur); e.position.set(s * 0.1, 0.2, -0.02); head.add(e); const ey = new THREE.Mesh(new THREE.SphereGeometry(0.025, 5, 4), glow('#ffcf4a')); ey.position.set(s * 0.08, 0.05, 0.21); head.add(ey); }
  const legs = [];
  for (const [x, z] of [[-0.15, 0.38], [0.15, 0.38], [-0.15, -0.4], [0.15, -0.4]]) { const l = piv(trunk, x, -0.15, z); l.add(box(0.1, 0.55, 0.12, dark, 0, -0.28, 0)); legs.push(l); }
  const tail = piv(trunk, 0, 0.1, -0.55); const tm = box(0.1, 0.1, 0.5, fur, 0, 0, -0.25); tail.add(tm); tail.rotation.x = 0.5;
  root.scale.setScalar(o.scale || 1);
  root.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return { root, body, trunk, head, legs, tail, kind: 'wolf' };
}

export function albasti() {
  const h = humanoid({ skin: '#cfd3d0', shirt: '#2a1f2e', pants: '#2a1f2e', dress: '#1e1622', longHair: '#0e0b10', hair: '#0e0b10', eyes: '#ff3050', claws: true, armLen: 1.35, scale: 1.75, hunch: 0.15 });
  const aura = new THREE.PointLight('#c040ff', 3, 16, 1.6); aura.position.y = 1.6; h.root.add(aura); h.aura = aura;
  // dalgalanan etek parçaları
  for (let i = 0; i < 8; i++) { const r = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.8, 3), lam('#1a121e')); const a = (i / 8) * Math.PI * 2; r.position.set(Math.cos(a) * 0.4, -0.9, Math.sin(a) * 0.4); r.rotation.x = Math.PI; h.torso.add(r); }
  h.kind = 'boss';
  return h;
}

// Görünüm adı -> model
export function makeLook(look, cloakColor) {
  switch (look) {
    case 'avci': return humanoid({ skin: '#d8a882', shirt: '#5b4a3c', sleeve: '#6a5a4a', pants: '#3e352c', boots: '#2a1f17', hood: '#4a4652', cloak: cloakColor || '#6a4a34', strap: true, medallion: true, sword: true, backSword: true });
    case 'yasli': return humanoid({ skin: '#d6a98a', shirt: '#6a5a44', pants: '#4a3f33', hair: '#cfcfcf', beard: '#dcdcdc', staff: true, hunch: 0.18 });
    case 'kadin': return humanoid({ skin: '#e0b08c', shirt: '#7a3a3a', pants: '#5a2f2f', dress: '#8a4a3a', scarf: '#c9a64a' });
    case 'kadin2': return humanoid({ skin: '#d9a47c', shirt: '#3f5a6a', pants: '#2f4250', dress: '#4a6a7a', scarf: '#e7e0d0' });
    case 'koylu': return humanoid({ skin: '#cf9c72', shirt: '#7c6a4a', pants: '#4a3c2c', hair: '#3a2a1c', beard: '#3a2a1c' });
    case 'degirmenci': return humanoid({ skin: '#d6a27a', shirt: '#e4dccb', pants: '#5a4a38', hair: '#5a3a22' });
    case 'esir': return humanoid({ skin: '#d6a27a', shirt: '#e4dccb', pants: '#5a4a38', hair: '#5a3a22' });
    case 'haydut': return humanoid({ skin: '#c99670', shirt: '#5a3f2a', sleeve: '#4a3424', pants: '#3a2e22', bandana: '#8c2a22', sword: true, swordMat: lam('#9aa2a8') });
    case 'reis': return humanoid({ skin: '#b98660', shirt: '#2a2422', pants: '#2a2422', bandana: '#1a1a1a', beard: '#1a1210', cloak: '#5a1a16', sword: true, swordMat: lam('#8a9096'), scale: 1.12 });
    case 'gulyabani': return humanoid({ skin: '#8f9c86', shirt: '#4c5446', pants: '#3a4036', eyes: '#d8ff6a', claws: true, armLen: 1.45, hunch: 0.6, scale: 1.08 });
    case 'kurt': return wolf();
    case 'albasti': return albasti();
    default: return humanoid({});
  }
}

const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Prosedürel animasyon. st: { speed (0..1 yürüme hızı), phase, attack (0..1 ya da -1), combo, roll (0..1 ya da -1),
 * hurt (0..1), windup (0..1), dead (0..1), cast (0..1), idleT, kneel }
 */
export function animate(m, st, dt) {
  if (m.kind === 'wolf') {
    const sp = st.speed; const ph = st.phase;
    m.legs.forEach((l, i) => { l.rotation.x = Math.sin(ph + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) * 0.8 * sp; });
    m.trunk.position.y = 0.72 + Math.abs(Math.sin(ph)) * 0.06 * sp;
    m.tail.rotation.y = Math.sin(st.idleT * 3) * 0.3;
    m.head.rotation.x = st.windup > 0 ? -0.4 * st.windup : st.attack >= 0 ? lerp(-0.4, 0.3, st.attack) : Math.sin(st.idleT * 1.5) * 0.05;
    m.trunk.rotation.x = st.windup > 0 ? 0.25 * st.windup : st.attack >= 0 ? -0.3 * Math.sin(st.attack * Math.PI) : 0;
    m.body.rotation.z = st.dead > 0 ? lerp(0, Math.PI / 2, Math.min(1, st.dead * 3)) : 0;
    m.body.position.y = st.dead > 0 ? -0.3 * Math.min(1, st.dead * 3) : 0;
    return;
  }
  const sp = st.speed, ph = st.phase;
  const [L, R] = m.legs; const [AL, AR] = m.arms;
  const swing = Math.sin(ph) * 0.75 * sp;
  L.leg.rotation.x = swing; R.leg.rotation.x = -swing;
  L.knee.rotation.x = Math.max(0, -Math.sin(ph)) * 0.9 * sp; R.knee.rotation.x = Math.max(0, Math.sin(ph)) * 0.9 * sp;
  m.hips.position.y = 0.95 + Math.abs(Math.cos(ph)) * 0.05 * sp - (st.kneel ? 0.45 : 0);
  if (st.kneel) { L.leg.rotation.x = -1.4; L.knee.rotation.x = 1.4; R.leg.rotation.x = 0.1; R.knee.rotation.x = 1.6; }
  // kollar
  let alx = -swing * 0.8, arx = swing * 0.8, arz = 0, alz = 0.12, elR = -0.25, elL = -0.2, twist = 0, lean = 0;
  if (m.blade) { arx = -0.5 + swing * 0.3; elR = -0.6; } // kılıç önde, hazır
  const breathe = Math.sin(st.idleT * 2) * 0.02;
  if (st.windup > 0) { // saldırı öncesi: geriye çekil (düşmanlarda işaret)
    arx = lerp(arx, -2.6, st.windup); elR = lerp(elR, -0.4, st.windup); twist = -0.5 * st.windup; lean = -0.1 * st.windup;
    if (!m.blade) { alx = lerp(alx, -2.4, st.windup); }
  }
  if (st.attack >= 0) {
    const a = st.attack; const c = st.combo || 0;
    if (c === 1) { // yatay savuruş
      const k = a < 0.3 ? a / 0.3 : 1; const s2 = a < 0.3 ? 0 : (a - 0.3) / 0.7;
      arx = lerp(-1.4, -1.5, k); arz = lerp(lerp(0.2, 1.3, k), -1.2, Math.min(1, s2 * 1.6)); elR = -0.2; twist = lerp(lerp(0, -0.8, k), 0.9, Math.min(1, s2 * 1.6));
    } else if (c === 2) { // dönerek ağır vuruş
      arx = a < 0.35 ? lerp(-0.5, -3.0, a / 0.35) : lerp(-3.0, -0.3, Math.min(1, (a - 0.35) / 0.35)); elR = -0.2; lean = a > 0.35 ? 0.35 : -0.15;
      twist = Math.sin(a * Math.PI) * 0.4;
    } else { // yukarıdan aşağı
      arx = a < 0.3 ? lerp(-0.5, -2.8, a / 0.3) : lerp(-2.8, -0.2, Math.min(1, (a - 0.3) / 0.35)); elR = -0.3; lean = a > 0.3 ? 0.25 : -0.1;
    }
    if (!m.blade) { alx = arx; alz = -arz; }
  }
  if (st.cast > 0) { alx = -1.5; alz = 0; elL = 0; lean = -0.1 * Math.sin(st.cast * Math.PI); }
  if (st.hurt > 0) { lean = -0.4 * st.hurt; twist += 0.2 * st.hurt; }
  AL.sh.rotation.set(alx, 0, alz); AL.el.rotation.x = elL;
  AR.sh.rotation.set(arx, 0, -0.12 + arz); AR.el.rotation.x = elR;
  m.torso.rotation.y = twist; m.torso.rotation.x = m.hunch + lean + breathe;
  m.torso.position.y = 0.02 + breathe * 0.5;
  // takla
  if (st.roll >= 0) {
    // Takla, kalça hizasındaki bir noktanın etrafında döner (ayak ucunun değil)
    const th = st.roll * Math.PI * 2, c = 0.55; m.body.rotation.x = th; m.body.position.set(0, c - c * Math.cos(th), -c * Math.sin(th));
    m.hips.position.y = 0.95 - Math.sin(st.roll * Math.PI) * 0.4;
    L.leg.rotation.x = -1.2 * Math.sin(st.roll * Math.PI); R.leg.rotation.x = -1.2 * Math.sin(st.roll * Math.PI);
    L.knee.rotation.x = R.knee.rotation.x = 1.6 * Math.sin(st.roll * Math.PI);
  } else { m.body.rotation.x = 0; m.body.position.set(0, 0, 0); }
  if (st.dead > 0) { const k = Math.min(1, st.dead * 2.5); m.body.rotation.x = -k * Math.PI / 2; m.body.position.y = k * 0.15; }
  if (m.cloak) m.cloak.rotation.x = 0.1 + sp * 0.5 + Math.sin(st.idleT * 2.3) * 0.05 + (st.roll >= 0 ? 0.8 : 0);
}
