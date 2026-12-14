// RPG prototipinin çizimleri: hepsi koddan üretilen piksel sanat (dosya yok, lisans sorunu yok).
// Karakterler harf ızgarasından, döşemeler küçük çizim fonksiyonlarından üretilir ve bir kez önbelleğe alınır.
export const TILE = 16;

export const PAL = {
  k: '#1a1423', s: '#f2c79b', h: '#6b3f22', H: '#8f5a30', e: '#1a1423', c: '#2f9e8f', C: '#26806f', p: '#3b3355', w: '#ffffff', W: '#d8dbe8',
  o: '#8a5a33', O: '#c58b52', y: '#e9b44c', Y: '#ffd76a', t: '#efd9b4', l: '#d9b98a', g: '#58b04a', G: '#2f7a37', L: '#c9e8a0',
  r: '#d94f4f', R: '#9a2f3c', m: '#6a4fb0', M: '#8b70d6', a: '#c8443f', b: '#3d7bd9', B: '#2a5aa8', v: '#5b3a8c', V: '#7d58b5',
  x: '#8d8a9a', X: '#b9b6c6', n: '#4a4458', f: '#ff9e3d', q: '#ffb0c4',
};

// Harf ızgarasından tuval; '.' saydam. extra: bu çizime özel renkler (ör. sınıf rengi atkı).
export function sprite(rows, extra = {}) {
  const pal = { ...PAL, ...extra };
  const w = Math.max(...rows.map((r) => r.length)), c = document.createElement('canvas');
  c.width = w; c.height = rows.length;
  const g = c.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.' && pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); } }));
  return c;
}
export const mirror = (half) => half.map((r) => r + [...r].reverse().join(''));

/* ---------------- Kahraman: 4 yön × 4 kare yürüme ---------------- */
const HEAD_DOWN = mirror(['......kk', '....kkhh', '...khhhh', '..khhhhh', '..khhHhh', '..khsHhh', '..khssss', '..khsess', '...kssss', '....kkkk']);
const HEAD_UP = mirror(['......kk', '....kkhh', '...khhhh', '..khhhhh', '..khhHhh', '..khhhhh', '..khhhhh', '..khhhhh', '...khhhh', '....kkkk']);
const BODY_FRONT = mirror(['...kSSSS', '..kcSSSS', '.ksccccc', '.ksccccc', '.kkCcccc', '..kcyyyy', '..kppppp']);
const BODY_BACK = mirror(['...kSSSS', '..kcSSSS', '.kscccSS', '.kscccSS', '.kkCcccc', '..kcyyyy', '..kppppp']);
const LEGS_FRONT = [
  ['..kpppkkkkpppk..', '..kppk....kppk..', '..kkkk....kkkk..'],
  ['..kpppkkkkpppk..', '..kkkk....kppk..', '..........kkkk..'],
  ['..kpppkkkkpppk..', '..kppk....kppk..', '..kkkk....kkkk..'],
  ['..kpppkkkkpppk..', '..kppk....kkkk..', '..kkkk..........'],
];
const SIDE = [
  '......kkkk......', '....kkhhhhkk....', '...khhhhhhhhk...', '..khhhhhhhhhhk..', '..khhhhhHhhhhk..',
  '..khhhhhHsssk...', '..khhhhssssssk..', '..khhhsssssesk..', '...khhssssssk...', '....kkkkkkkk....',
  '....kSSSSSSk....', '..SSkccccSSk....', '...kccccccsk....', '...kccccccsk....', '...kCcccccck....',
  '...kyyyyyyyk....', '...kppppppppk...',
];
const LEGS_SIDE = [
  ['....kpppppk.....', '....kpk.kpk.....', '....kkk.kkk.....'],
  ['...kppppppk.....', '..kpk....kpk....', '..kkk....kkk....'],
  ['....kpppppk.....', '....kpk.kpk.....', '....kkk.kkk.....'],
  ['....kppppk......', '.....kpkpk......', '.....kkkkk......'],
];
// Atkı rengi kahraman sınıfına göre değişir (Nişancı mavi, Büyücü kırmızı …).
export function heroFrames(scarf = '#d94f4f') {
  const ex = { S: scarf };
  const out = { down: [], up: [], side: [] };
  for (let f = 0; f < 4; f++) {
    out.down.push(sprite([...HEAD_DOWN, ...BODY_FRONT, ...LEGS_FRONT[f]], ex));
    out.up.push(sprite([...HEAD_UP, ...BODY_BACK, ...LEGS_FRONT[f]], ex));
    out.side.push(sprite([...SIDE, ...LEGS_SIDE[f]], ex));
  }
  return out;
}

/* ---------------- Kişiler ---------------- */
export const NPC = {
  owl: sprite(mirror(['.kk....', '.kok...', '.kookkk', 'koOoooo', 'kowwwoo', 'kowwewo', 'koowwwo', 'koooooy',
    'kootttt', 'kottttt', 'kottltt', 'kottttt', '.kootll', '.kooooo', '..kyykk', '..kk...'])),
  elder: sprite(mirror(['......kk', '.....kmm', '....kmMm', '...kmmmm', 'kkmmmmmm', '...kssss', '...ksess', '...kswww',
    '...kwwww', '..kmwwww', '.kmmwwww', '.kmMmwww', '.ksmmmmm', '.kmmmmmm', '..kmmyyy', '..kmmmmm', '..kmmmmm', '..kkkkkk'])),
  shop: sprite(mirror(['.....kkk', '....khhh', '...khhhh', '...khHhh', '..khhsss', '..khssss', '..khsess', '...kssss',
    '....kkss', '...kffff', '..ksfaaa', '..ksfaaa', '..kfaawa', '..kfaaaa', '..kaaaaa', '..kaaaaa', '...kpppp', '...kkkkk'])),
  kid: sprite(mirror(['....kkkk', '...kbbbb', '..kbBbbb', '.kbbbbbb', '..kkhsss', '..khssss', '..khsess', '...kssss',
    '....kkkk', '...krrrr', '..ksrrrr', '..krrrrr', '...kpppp', '...kpppp', '....ks..', '....kk..'])),
  cat: sprite(['.k....k.....', 'kfk..kfk....', 'kfffffk.....', 'kfwfwfk...k.', 'kfffffk..kfk', '.kfqfk...kf.',
    '.kfffffffk..', '.kfffffffk..', '.kfk.kfk.k..', '.kk..kk.....']),
  sign: sprite(['.kkkkkkkkkkkk.', 'kOOOOOOOOOOOOk', 'kOllllllllllOk', 'kOOOOOOOOOOOOk', 'kOllllllllllOk', 'kOOOOOOOOOOOOk',
    '.kkkkkkkkkkkk.', '......ko......', '......ko......', '......ko......', '.....kook.....']),
};

/* ---------------- Düşmanlar ---------------- */
export const ENEMY = {
  frog: sprite(mirror(['.kkk....', 'kgggk...', 'kgwekkkk', 'kgwwgggg', 'kggggggg', 'kggggggg', 'kGkkkkkk',
    'kggggggg', '.kgLLLLL', '.kgLLLLL', 'kggLLLLL', 'kGkgLLLL', '.kkkkkkk'])),
  beetle: sprite(mirror(['....kkkkk', '...kxxxxx', '..kxXXXXX', '..kxXrrrr', '..kxXrwww', '..kxXrwek', '..kxXrwww',
    '..kxXrrrr', '..kxXXXXX', '..kxxxxxx', '..kykykyk', '.k..k..k.', 'k..k..k..'])),
  bat: [
    sprite(mirror(['..........', 'k.......kk', 'kk.....kvv', 'kVk...kvvv', 'kvVk.kvvwv', 'kvvVkvvvve', 'kvvvvvvvvv',
      '.kvvkvvvvv', '..kk.kvvvv', '......kvvw', '.......kkk'])),
    sprite(mirror(['..........', '........kk', '.......kvv', '......kvvv', 'kkkk.kvvwv', 'kVVVkvvvve', 'kvvvvvvvvv',
      'kvvvvvvvvv', '.kvvvkvvvv', '..kkk.kvvw', '.......kkk'])),
  ],
};

/* ---------------- Döşemeler ---------------- */
// Her döşeme 4 türevle çizilir; harita konumuna göre seçilir, böylece zemin tekdüze görünmez.
const R = (g, col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
function rng(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }
const DRAW = {
  '.': (g, r) => { // tahta zemin
    R(g, '#7a5236', 0, 0, 16, 16); R(g, '#6a4630', 0, 7, 16, 1); R(g, '#6a4630', 0, 15, 16, 1);
    const a = Math.floor(r() * 12) + 2, b = Math.floor(r() * 12) + 2;
    R(g, '#6a4630', a, 0, 1, 7); R(g, '#6a4630', b, 8, 1, 7); R(g, '#86603f', 1 + Math.floor(r() * 8), 2, 5, 1);
    if (r() < .3) R(g, '#5e3e2a', Math.floor(r() * 14), 10 + Math.floor(r() * 4), 2, 1);
  },
  r: (g) => { R(g, '#8c2d3f', 0, 0, 16, 16); R(g, '#b8485a', 0, 2, 16, 1); R(g, '#b8485a', 0, 13, 16, 1); R(g, '#e9b44c', 7, 7, 2, 2); R(g, '#e9b44c', 3, 7, 1, 2); R(g, '#e9b44c', 12, 7, 1, 2); },
  K: (g) => { R(g, '#4a2a6e', 0, 0, 16, 16); R(g, '#5a3585', 0, 0, 16, 1); for (const [x, y] of [[3, 3], [11, 3], [7, 7], [3, 11], [11, 11]]) { R(g, '#e9b44c', x, y + 1, 2, 1); R(g, '#e9b44c', x + .5, y, 1, 3); } },
  '#': (g) => { R(g, '#3a3150', 0, 0, 16, 16); R(g, '#4a4066', 0, 0, 16, 3); for (let y = 4; y < 16; y += 4) R(g, '#2c2540', 0, y, 16, 1); R(g, '#2c2540', 7, 4, 1, 4); R(g, '#2c2540', 3, 8, 1, 4); R(g, '#2c2540', 11, 12, 1, 4); },
  B: (g, r) => {
    R(g, '#4a2f1d', 0, 0, 16, 16); R(g, '#2b1a10', 1, 1, 14, 6); R(g, '#2b1a10', 1, 9, 14, 6); R(g, '#5e3c25', 0, 7, 16, 2);
    const cols = ['#d94f4f', '#3d7bd9', '#e9b44c', '#58b04a', '#9b59d0', '#e07b39', '#efe6cf'];
    for (const row of [1, 9]) { let x = 1; while (x < 15) { const w = 1 + Math.floor(r() * 2), hh = 4 + Math.floor(r() * 2); R(g, cols[Math.floor(r() * cols.length)], x, row + 6 - hh, w, hh); x += w + (r() < .2 ? 1 : 0); } }
  },
  T: (g) => { R(g, '#7a5236', 0, 0, 16, 16); R(g, '#a87545', 0, 1, 16, 11); R(g, '#c89462', 1, 2, 14, 2); R(g, '#5a3a22', 0, 12, 16, 2); R(g, '#efe6cf', 4, 5, 6, 4); R(g, '#1a1423', 5, 6, 4, 1); R(g, '#ffd76a', 11, 4, 2, 3); },
  ',': (g, r) => { R(g, '#4f9a45', 0, 0, 16, 16); for (let i = 0; i < 5; i++) { const x = Math.floor(r() * 15), y = Math.floor(r() * 14); R(g, r() < .5 ? '#5fae52' : '#438a3b', x, y, 1, 2); } },
  v: (g, r) => { R(g, '#3f8a3a', 0, 0, 16, 16); for (let x = 0; x < 16; x += 2) { const h = 4 + Math.floor(r() * 5); R(g, '#2f6e2e', x, 16 - h - 2, 1, h); R(g, '#6cc25a', x + 1, 16 - h - 4 + Math.floor(r() * 3), 1, h - 1); } },
  f: (g, r) => { DRAW[','](g, r); const cs = ['#ffd23f', '#ff7aa8', '#ffffff', '#9fd0ff']; for (let i = 0; i < 3; i++) { const x = 2 + Math.floor(r() * 11), y = 2 + Math.floor(r() * 11); R(g, '#2f6e2e', x, y + 2, 1, 2); R(g, cs[Math.floor(r() * 4)], x - 1, y, 3, 2); R(g, '#ffd23f', x, y, 1, 1); } },
  t: (g, r) => { DRAW[','](g, r); R(g, '#5a3a22', 7, 10, 3, 6); R(g, '#1d4d24', 0, 1, 16, 11); R(g, '#24602a', 1, 0, 14, 11); R(g, '#2f7a37', 3, 1, 9, 6); R(g, '#3f9447', 5, 2, 4, 2); R(g, '#1d4d24', 2, 9, 12, 2); },
  '=': (g, r) => { R(g, '#7c776b', 0, 0, 16, 16); for (const [x, y, w, h] of [[1, 1, 6, 6], [9, 1, 6, 6], [1, 9, 6, 6], [9, 9, 6, 6]]) { R(g, r() < .5 ? '#a8a394' : '#9b9688', x, y, w, h); R(g, '#bdb8a8', x, y, w, 1); } },
  s: (g, r) => { R(g, '#c9a86a', 0, 0, 16, 16); for (let i = 0; i < 6; i++) R(g, r() < .5 ? '#b8975c' : '#d8b97c', Math.floor(r() * 15), Math.floor(r() * 15), 2, 1); },
  b: (g) => { R(g, '#2b6cb0', 0, 0, 16, 16); R(g, '#8a5a33', 0, 1, 16, 14); for (let x = 0; x < 16; x += 4) R(g, '#6a4630', x, 1, 1, 14); R(g, '#5a3a22', 0, 0, 16, 1); R(g, '#5a3a22', 0, 15, 16, 1); },
  F: (g, r) => { DRAW[','](g, r); R(g, '#8a5a33', 0, 6, 16, 2); R(g, '#8a5a33', 0, 11, 16, 2); R(g, '#a87545', 2, 3, 3, 12); R(g, '#a87545', 11, 3, 3, 12); R(g, '#5a3a22', 2, 14, 3, 1); R(g, '#5a3a22', 11, 14, 3, 1); },
  H: (g) => { R(g, '#e8d9b8', 0, 0, 16, 16); R(g, '#7a5236', 0, 0, 2, 16); R(g, '#7a5236', 14, 0, 2, 16); R(g, '#7a5236', 0, 7, 16, 2); R(g, '#d4c39e', 3, 10, 9, 1); },
  _: (g) => { DRAW.H(g); R(g, '#3a3150', 4, 2, 8, 9); R(g, '#ffd76a', 5, 3, 6, 7); R(g, '#7a5236', 7, 3, 2, 7); R(g, '#7a5236', 5, 6, 6, 1); },
  D: (g) => { DRAW.H(g); R(g, '#5a3a22', 3, 2, 10, 14); R(g, '#8a5a33', 4, 3, 8, 13); R(g, '#6a4630', 7, 3, 2, 13); R(g, '#ffd76a', 10, 9, 1, 2); },
  A: (g) => { R(g, '#3a3150', 0, 0, 16, 16); R(g, '#5a3a22', 2, 1, 12, 15); R(g, '#8a5a33', 3, 2, 10, 14); R(g, '#6a4630', 7, 2, 2, 14); R(g, '#ffd76a', 10, 9, 1, 2); }, // kütüphane kapısı
  Q: (g) => { R(g, '#1c1724', 0, 0, 16, 16); R(g, '#3d3450', 0, 0, 16, 2); R(g, '#3d3450', 0, 0, 2, 16); R(g, '#3d3450', 14, 0, 2, 16); R(g, '#7b3fbf', 4, 3, 8, 13); R(g, '#a46bf0', 6, 5, 4, 11); }, // mor geçit
  Z: (g, r) => { DRAW.s(g, r); R(g, '#3a3044', 1, 0, 14, 16); R(g, '#120e18', 3, 3, 10, 13); R(g, '#5a4c66', 1, 0, 14, 3); }, // mağara ağzı
  R: (g, r) => { R(g, '#9a2f3c', 0, 0, 16, 16); for (let y = 1; y < 16; y += 4) { R(g, '#7a2230', 0, y + 2, 16, 1); for (let x = (y % 8 ? 0 : 4); x < 16; x += 8) R(g, '#b8485a', x, y, 4, 1); } },
  W: (g, r) => { R(g, '#2a2433', 0, 0, 16, 16); for (let i = 0; i < 4; i++) { const x = Math.floor(r() * 12), y = Math.floor(r() * 12); R(g, '#3a3245', x, y, 4, 3); R(g, '#4a4058', x, y, 3, 1); } },
  c: (g, r) => { R(g, '#3a3343', 0, 0, 16, 16); for (let i = 0; i < 5; i++) R(g, r() < .5 ? '#443c4e' : '#332d3c', Math.floor(r() * 14), Math.floor(r() * 14), 2, 2); },
  C: (g, r) => { DRAW.c(g, r); g.fillStyle = '#6fd4ff'; g.beginPath(); g.moveTo(8, 1); g.lineTo(12, 8); g.lineTo(8, 15); g.lineTo(4, 8); g.fill(); R(g, '#c9f2ff', 7, 4, 2, 5); R(g, '#3a9bd0', 9, 9, 2, 4); },
  x: (g, r) => { DRAW.W(g, r); R(g, '#5a3a22', 7, 7, 2, 7); R(g, '#ffb347', 6, 3, 4, 4); R(g, '#fff1a8', 7, 4, 2, 2); },
  P: (g) => { R(g, '#2b2238', 0, 0, 16, 16); R(g, '#8d8a9a', 3, 0, 10, 16); R(g, '#b9b6c6', 4, 0, 2, 16); R(g, '#6a6778', 11, 0, 2, 16); R(g, '#b9b6c6', 2, 0, 12, 2); R(g, '#b9b6c6', 2, 14, 12, 2); },
  u: (g, r) => { R(g, '#2b2238', 0, 0, 16, 16); for (let i = 0; i < 3; i++) R(g, '#352a44', Math.floor(r() * 12), Math.floor(r() * 12), 4, 4); R(g, '#221a2e', 0, 15, 16, 1); }, // taht salonu zemini
  m: (g, r) => { DRAW.s(g, r); R(g, '#c8443f', 0, 0, 16, 5); for (let x = 0; x < 16; x += 4) R(g, '#efe6cf', x, 0, 2, 5); R(g, '#8a5a33', 1, 5, 2, 11); R(g, '#8a5a33', 13, 5, 2, 11); R(g, '#a87545', 0, 9, 16, 4); R(g, '#ffd76a', 3, 7, 3, 2); R(g, '#d94f4f', 8, 7, 3, 2); },
  o: (g, r) => { DRAW['='](g, r); R(g, '#6a6778', 2, 2, 12, 12); R(g, '#2b6cb0', 4, 4, 8, 8); R(g, '#4a90d9', 5, 5, 3, 1); R(g, '#8d8a9a', 2, 2, 12, 2); }, // kuyu
};
const CACHE = {};
export function tileImage(ch, x, y) {
  const draw = DRAW[ch]; if (!draw) return null;
  const v = ((x * 73856093) ^ (y * 19349663)) >>> 0 & 3;
  const key = ch + v;
  if (!CACHE[key]) {
    const c = document.createElement('canvas'); c.width = c.height = TILE;
    draw(c.getContext('2d'), rng(v * 31 + ch.charCodeAt(0)));
    CACHE[key] = c;
  }
  return CACHE[key];
}
// Su her karede çizilir: dalga parıltıları kayar.
export function drawWater(g, x, y, t) {
  g.fillStyle = '#2b6cb0'; g.fillRect(x, y, 16, 16);
  g.fillStyle = '#245c98'; g.fillRect(x, y + 12, 16, 4);
  g.fillStyle = '#4a90d9';
  const o = Math.floor(t * 6 + x * .3 + y * .2) % 16;
  g.fillRect(x + ((o + 2) % 12), y + 4, 4, 1);
  g.fillRect(x + ((o + 9) % 12), y + 10, 3, 1);
  g.fillStyle = '#7ab8f0'; g.fillRect(x + ((o + 5) % 14), y + 7, 1, 1);
}
