// Gölge Avcısı yetenek ağacı ekranı. Tüm kurallar sunucuda (src/avci-skills.js); bu dosya yalnızca
// sunucunun verdiği görünümü çizer ve oyuncunun seçimini bildirir.
const $ = (id) => document.getElementById(id);
const token = () => localStorage.getItem('oyunbilgi.token');
const W = 1200, H = 960;
const COLS = [200, 600, 1000];
const tierY = (t) => 250 + (t - 1) * 148;
const SPREAD = { 1: [0], 2: [-78, 78], 3: [-112, 0, 112] };

// 24×24 simgeler: etki türüne göre. Özgün, basit vektörler.
const GLYPH = {
  damage: 'M14.5 2.5 21 3l.5 6.5-9.3 9.3 1.4 1.4-1.4 1.4-2.1-2.1-3.5 3.5-1.4-1.4 3.5-3.5-2.1-2.1 1.4-1.4 1.4 1.4z',
  attackSpeed: 'M3 5h3l6 7-6 7H3l6-7zm8 0h3l6 7-6 7h-3l6-7z',
  health: 'M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z',
  defense: 'M12 2 20 5v6c0 5.2-3.4 9.3-8 11-4.6-1.7-8-5.8-8-11V5z',
  block: 'M12 2 20 5v6c0 5.2-3.4 9.3-8 11-4.6-1.7-8-5.8-8-11V5zm0 3.2L7 7v4c0 3.4 2 6.3 5 7.7z',
  moveSpeed: 'M13 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM9 8l4 1 2 3 3 1-.5 2-4-1.3-1.2-1.5-1 3.3 2.7 2.5V22h-2v-3.2L9.5 16 8 21H6l2.5-9-1.5.8V16H5v-4.4z',
  critChance: 'M12 2l2.6 6.9L22 9.3l-5.8 4.6 2 7.1L12 17l-6.2 4 2-7.1L2 9.3l7.4-.4z',
  critDamage: 'M12 1l2 7 7-2-5 5 5 5-7-2-2 7-2-7-7 2 5-5-5-5 7 2z',
  cooldown: 'M6 2h12v2c0 3-2 5-4 6 2 1 4 3 4 6v2h2v2H4v-2h2v-2c0-3 2-5 4-6-2-1-4-3-4-6V4H4V2zm2 2c0 2.5 1.6 4 4 5 2.4-1 4-2.5 4-5z',
  spirit: 'M12 2c3.5 5 6 8.6 6 12a6 6 0 0 1-12 0c0-3.4 2.5-7 6-12zm-2.5 12.5A2.5 2.5 0 0 0 12 17v-2a.5.5 0 0 1-.5-.5z',
  lifesteal: 'M5 3h14l-2 7c-.6 2-1.7 3-3 3.6V21l-2-2-2 2v-7.4C8.7 13 7.6 12 7 10z',
  dodge: 'M3 8c4-3 9-3 13 0-3-1-7-1-10 1zm2 5c4-3 10-3 15 0-4-1.5-9-1-12 1zm-1 5c3-2 8-2.5 12-.5-3-.5-7 0-10 1.5z',
  radius: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm0 3.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z',
  dot: 'M12 2c1.5 3 5 6 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-5 .3 1.5 1 2.5 2 3 0-3 .5-5.5 1-8zM6 18h2v2H6zm10-1h2v2h-2z',
  reach: 'M3 12h13l-4-4 1.4-1.4L20 13l-6.6 6.4L12 18l4-4H3z',
  active: 'M12 1l2.2 6.3L21 6l-4.4 5 4.4 5-6.8-1.3L12 21l-2.2-6.3L3 16l4.4-5L3 6l6.8 1.3z',
};
const svgIcon = (key) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${GLYPH[key] || GLYPH.active}"/></svg>`;
const CREST = { 0: 'block', 1: 'damage', 2: 'critChance' };

let view = null; // sunucudan gelen görünüm
let selected = null; // seçili düğüm anahtarı
let busy = false;
const cam = { x: 0, y: 0, s: 1 };

function pct(v) {
  const n = Math.round(v * 1000) / 10;
  return '%' + (n % 1 ? n.toFixed(1).replace('.', ',') : String(n));
}

function toast(msg, err = false) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.toggle('err', err);
  t.classList.add('on');
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove('on'), 2200);
}

async function api(method, body, sinif) {
  const headers = { 'Content-Type': 'application/json' };
  const t = token();
  if (t) headers.Authorization = 'Bearer ' + t;
  const url = '/api/avci/yetenek' + (method === 'GET' && sinif ? '?sinif=' + encodeURIComponent(sinif) : '');
  const r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(data.error || 'Sunucuya ulaşılamadı.');
  return data;
}

function nodePos(bi, node, branch) {
  const same = branch.nodes.filter((x) => x.tier === node.tier);
  const offs = SPREAD[same.length] || same.map((_, i) => (i - (same.length - 1) / 2) * 100);
  return { x: COLS[bi] + offs[same.indexOf(node)], y: tierY(node.tier) };
}

function render() {
  const v = view;
  document.documentElement.style.setProperty('--accent', v.color);
  $('ptAvail').textContent = v.available;
  $('ptLevel').textContent = v.level;
  $('ptSpent').textContent = v.spent;
  $('ptMax').textContent = v.points;
  $('guest').hidden = !v.guest;

  $('classTabs').innerHTML = v.classes.map((c) => `
    <button type="button" role="tab" aria-selected="${c.id === v.class}" data-class="${c.id}" style="--c:${c.color}">
      <i></i><span>${c.name} <small>${c.spent ? c.spent + ' puan' : c.resource}</small></span>${c.id === v.activeClass ? '<span class="active-tag">Etkin</span>' : ''}
    </button>`).join('');

  $('branchChips').innerHTML = v.branches.map((b, i) => `<button type="button" data-branch="${i}" style="--c:${b.color}">${b.name}</button>`).join('');

  // Bağlantılar ve kademe çizgileri
  const lines = [];
  lines.push(`<defs><linearGradient id="specFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9b579" stop-opacity=".02"/><stop offset="1" stop-color="#d9b579" stop-opacity=".09"/></linearGradient></defs>`);
  const specTop = tierY(v.specTier) - 74;
  lines.push(`<rect class="spec-band" x="30" y="${specTop}" width="${W - 60}" height="${tierY(5) + 92 - specTop}" rx="18"/>`);
  lines.push(`<text class="spec-label" x="${W / 2}" y="${specTop + 20}" text-anchor="middle">UZMANLIK · SEVİYE ${v.specLevel}</text>`);
  for (let t = 1; t <= 5; t++) {
    const y = tierY(t);
    lines.push(`<text class="tier-label" x="40" y="${y + 4}">${['I', 'II', 'III', 'IV', 'V'][t - 1]}</text>`);
    if (v.tierPoints[t]) lines.push(`<text class="tier-label" x="${W - 40}" y="${y + 4}" text-anchor="end">${v.tierPoints[t]}+</text>`);
  }
  let nodesHtml = '';
  v.branches.forEach((b, bi) => {
    const spec = v.specialization === b.id;
    nodesHtml += `<div class="branch-head" style="left:${COLS[bi]}px;top:18px;--c:${b.color}">
      <div class="crest">${svgIcon(CREST[bi])}</div>
      <h3>${b.name}</h3><p>${b.role}</p><span class="spent">${b.spent} puan</span>
      ${spec ? `<span class="spec-on" title="${b.spec.desc}">${b.spec.name}</span>`
        : v.canSpecialize && !v.guest ? `<button type="button" class="primary spec-btn" data-spec="${b.id}">Uzmanlaş</button>` : ''}
    </div>`;
    for (const node of b.nodes) {
      const p = nodePos(bi, node, b);
      for (const r of node.req) {
        const dep = b.nodes.find((x) => x.id === r);
        const q = nodePos(bi, dep, b);
        const cls = node.rank > 0 ? 'on' : dep.rank > 0 ? 'ready' : '';
        const my = (q.y + p.y) / 2;
        lines.push(`<path class="ln ${cls}" style="--c:${b.color}" d="M${q.x} ${q.y + 36} C${q.x} ${my} ${p.x} ${my} ${p.x} ${p.y - 36}"/>`);
      }
      const isActive = !node.effect.stat;
      const state = [
        node.rank > 0 ? 'learned' : node.open ? 'ready' : 'locked',
        node.rank >= node.max ? 'maxed' : '',
        isActive ? 'active-skill' : '',
        node.specOnly && v.specialization !== b.id ? 'spec-locked' : '',
        selected === node.key ? 'sel' : '',
      ].filter(Boolean).join(' ');
      nodesHtml += `<button type="button" class="node ${state}" data-key="${node.key}" style="left:${p.x}px;top:${p.y}px;--c:${b.color}"
        aria-label="${node.name}, ${node.rank}/${node.max}${node.open ? ', açılabilir' : node.rank >= node.max ? ', tamamlandı' : ', kilitli'}">
        <span class="gem">${svgIcon(isActive ? 'active' : node.effect.stat)}</span>
        <span class="rank">${node.rank}/${node.max}</span><span class="label">${node.name}</span></button>`;
    }
  });
  $('links').setAttribute('viewBox', `0 0 ${W} ${H}`);
  $('links').innerHTML = lines.join('');
  $('nodes').innerHTML = nodesHtml;

  // Toplam etki özeti
  const e = v.effects;
  const parts = Object.entries(e.stats).map(([k, val]) => `<span>${v.stats[k] || k} <b>+${pct(val)}</b></span>`);
  const names = new Map(v.branches.flatMap((b) => b.nodes).map((x) => [x.effect.active, x.name]));
  for (const a of e.actives) parts.push(`<span class="act">${names.get(a) || a}</span>`);
  $('summary').innerHTML = parts.length ? parts.join('') : '<span class="none">Henüz yetenek açılmadı. Hazır düğümler parlıyor.</span>';
  $('resetBtn').disabled = v.guest || (!v.spent && !v.specialization);
  if (selected) showDetail(selected);
}

function findNode(key) {
  for (const b of view.branches) for (const node of b.nodes) if (node.key === key) return { b, node };
  return null;
}

function showDetail(key) {
  const hit = findNode(key);
  if (!hit) return hideDetail();
  selected = key;
  const { b, node } = hit;
  const d = $('detail');
  d.style.setProperty('--c', b.color);
  $('dBranch').textContent = `${b.name} · Kademe ${node.tier}${node.specOnly ? ' · Uzmanlık' : ''}`;
  $('dName').textContent = node.name;
  $('dPips').innerHTML = Array.from({ length: node.max }, (_, i) => `<i class="${i < node.rank ? 'on' : ''}"></i>`).join('');
  $('dDesc').textContent = node.desc;
  $('dEffect').textContent = node.effect.stat
    ? `${view.stats[node.effect.stat]}: +${pct(node.effect.per * node.rank)} → +${pct(node.effect.per * Math.min(node.max, node.rank + 1))}`
    : node.rank ? 'Aktif yetenek açık' : 'Aktif yetenek';
  if (node.rank >= node.max) $('dEffect').textContent = node.effect.stat ? `${view.stats[node.effect.stat]}: +${pct(node.effect.per * node.max)}` : 'Aktif yetenek açık';
  const reason = view.guest ? 'Puan harcamak için giriş yap.' : node.reason || '';
  $('dReason').textContent = node.rank >= node.max ? '' : reason;
  const learn = $('dLearn');
  learn.hidden = node.rank >= node.max;
  learn.disabled = !node.open || view.guest || busy;
  learn.textContent = node.rank ? 'Kademe yükselt (1 puan)' : 'Aç (1 puan)';
  d.hidden = false;
  document.querySelectorAll('.node.sel').forEach((n) => n.classList.remove('sel'));
  document.querySelector(`.node[data-key="${CSS.escape(key)}"]`)?.classList.add('sel');
}

function hideDetail() {
  selected = null;
  $('detail').hidden = true;
  document.querySelectorAll('.node.sel').forEach((n) => n.classList.remove('sel'));
}

async function load(sinif) {
  try {
    view = await api('GET', null, sinif);
    render();
  } catch (e) {
    toast(e.message, true);
  }
}

async function mutate(body, okMsg) {
  if (busy) return;
  busy = true;
  try {
    view = { ...(await api('POST', { sinif: view.class, ...body })), guest: false };
    render();
    if (okMsg) toast(okMsg);
    return true;
  } catch (e) {
    toast(e.message, true);
    if (/değişti/.test(e.message)) await load(view.class);
  } finally {
    busy = false;
    if (selected) showDetail(selected);
  }
}

function ask(title, text) {
  return new Promise((resolve) => {
    $('cfTitle').textContent = title;
    $('cfText').textContent = text;
    $('confirm').hidden = false;
    $('cfYes').focus();
    const done = (v) => { $('confirm').hidden = true; $('cfYes').onclick = $('cfNo').onclick = null; resolve(v); };
    $('cfYes').onclick = () => done(true);
    $('cfNo').onclick = () => done(false);
  });
}

// ---- Kamera: sürükle, tekerlek, iki parmak, düğmeler ----
const stage = $('stage'), world = $('world');
const apply = (ease = false) => {
  world.classList.toggle('ease', ease);
  world.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.s})`;
};
const narrow = () => stage.clientWidth < 760;
function clamp() {
  const sw = stage.clientWidth, sh = stage.clientHeight;
  // Ağaç ekranın ortasından hiç tamamen çıkmasın; küçükken de serbestçe kaydırılabilsin.
  cam.x = Math.min(sw / 2, Math.max(sw / 2 - W * cam.s, cam.x));
  cam.y = Math.min(sh / 2, Math.max(sh / 2 - H * cam.s, cam.y));
}
function zoomAt(f, px, py) {
  const s = Math.min(1.8, Math.max(0.25, cam.s * f));
  cam.x = px - ((px - cam.x) * s) / cam.s;
  cam.y = py - ((py - cam.y) * s) / cam.s;
  cam.s = s;
  clamp();
}
function fit(ease = false) {
  const sw = stage.clientWidth, sh = stage.clientHeight;
  cam.s = Math.min(sw / W, sh / H) * 0.98;
  cam.x = (sw - W * cam.s) / 2;
  cam.y = (sh - H * cam.s) / 2;
  apply(ease);
}
function focusBranch(i, ease = true) {
  const sw = stage.clientWidth, sh = stage.clientHeight;
  cam.s = Math.min(sw / 400, sh / H * 1.25, 1.1);
  cam.x = sw / 2 - COLS[i] * cam.s;
  cam.y = H * cam.s < sh ? (sh - H * cam.s) / 2 : 4; // dal başlığı görünür başlasın, aşağı kaydırılır
  apply(ease);
  document.querySelectorAll('.branch-chips button').forEach((b, j) => b.classList.toggle('on', j === i));
  focusBranch.last = i;
}
function home(ease = false) {
  const sw = stage.clientWidth, sh = stage.clientHeight;
  if (narrow() && sh > sw) return focusBranch(focusBranch.last ?? 0, ease);
  if (sh < 420 && sh / H < sw / W) {
    // Yatay telefon: ağacın üst yarısı okunur boyutta, aşağısı kaydırılarak görülür
    cam.s = Math.min(sw / W, 0.55);
    cam.x = (sw - W * cam.s) / 2;
    cam.y = 46; // üstteki sınıf düğmelerinin altından başla
    return apply(ease);
  }
  fit(ease);
}

const pointers = new Map();
let drag = null, pinch = null, moved = false;
stage.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button') && e.pointerType === 'mouse') return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  moved = false;
  if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y };
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: cam.s };
    drag = null;
  }
});
stage.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const r = stage.getBoundingClientRect();
  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    zoomAt((pinch.s * d) / pinch.d / cam.s, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
    moved = true;
    apply();
  } else if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) < 6) return;
    if (!moved) stage.setPointerCapture?.(e.pointerId);
    moved = true;
    stage.classList.add('drag');
    cam.x = drag.cx + dx;
    cam.y = drag.cy + dy;
    clamp();
    apply();
  }
});
const up = (e) => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (!pointers.size) { drag = null; stage.classList.remove('drag'); }
};
stage.addEventListener('pointerup', up);
stage.addEventListener('pointercancel', up);
stage.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = stage.getBoundingClientRect();
  zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
  apply();
}, { passive: false });
const zoomBtn = (f) => { zoomAt(f, stage.clientWidth / 2, stage.clientHeight / 2); apply(true); };
$('zoomIn').onclick = () => zoomBtn(1.25);
$('zoomOut').onclick = () => zoomBtn(0.8);
$('zoomFit').onclick = () => fit(true);
addEventListener('resize', () => home());

// ---- Tıklamalar ----
stage.addEventListener('click', async (e) => {
  if (moved) { moved = false; return; }
  const node = e.target.closest('.node');
  if (node) return showDetail(node.dataset.key);
  const spec = e.target.closest('[data-spec]');
  if (spec) {
    const b = view.branches.find((x) => x.id === spec.dataset.spec);
    if (await ask(`${b.name} uzmanlığı`, `${b.spec.name}: ${b.spec.desc} ${b.name} dalının IV ve V. kademeleri açılır. Değiştirmek için ağacı sıfırlaman gerekir.`)) {
      await mutate({ islem: 'uzman', dal: b.id }, `${b.spec.name} seçildi`);
    }
    return;
  }
  if (!e.target.closest('button')) hideDetail();
});
$('nodes').addEventListener('dblclick', (e) => {
  const node = e.target.closest('.node');
  if (node) { showDetail(node.dataset.key); $('dLearn').click(); }
});
$('dLearn').onclick = async () => {
  const hit = findNode(selected);
  if (!hit || busy) return;
  const ok = await mutate({ islem: 'ac', dugum: hit.node.id, rank: hit.node.rank }, `${hit.node.name} ${hit.node.rank + 1}/${hit.node.max}`);
  if (ok) {
    const el = document.querySelector(`.node[data-key="${CSS.escape(hit.node.key)}"]`);
    el?.classList.add('pop');
  }
};
$('detailClose').onclick = hideDetail;
$('classTabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-class]');
  if (b && b.dataset.class !== view.class) { hideDetail(); load(b.dataset.class).then(() => home(true)); }
});
$('branchChips').addEventListener('click', (e) => {
  const b = e.target.closest('[data-branch]');
  if (b) focusBranch(Number(b.dataset.branch));
});
$('resetBtn').onclick = async () => {
  const cost = view.reset.cost;
  const text = cost
    ? `${view.name} ağacındaki tüm puanlar ve uzmanlık geri alınır. Ücret: ${cost} altın (sende ${view.reset.gold}).`
    : `${view.name} ağacındaki tüm puanlar ve uzmanlık geri alınır. İlk sıfırlama ücretsiz, sonrakiler altın ister.`;
  if (await ask('Ağacı sıfırla', text)) { hideDetail(); await mutate({ islem: 'sifirla' }, 'Ağaç sıfırlandı'); }
};
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (!$('confirm').hidden) $('cfNo').click(); else hideDetail(); }
  if (e.target.closest?.('input,textarea')) return;
  if (e.key === '+' || e.key === '=') zoomBtn(1.25);
  if (e.key === '-') zoomBtn(0.8);
  if (e.key === '0') fit(true);
});

const initial = new URLSearchParams(location.search).get('sinif') || undefined;
load(initial).then(() => home());
window.__yetenek = { get view() { return view; }, cam, home };
