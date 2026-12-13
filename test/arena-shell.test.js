'use strict';
// Oyun kabuğu: sayfa kabuk dosyalarını yükler, simge ve sahne dosyaları gerçekten var.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const pub = (f) => path.join(__dirname, '..', 'public', f);

test('oyun kabuğu index.html içinde ve app.js sonrasında yüklenir', () => {
  const html = fs.readFileSync(pub('index.html'), 'utf8');
  assert.match(html, /arena-shell\.css/);
  const app = html.indexOf('src="app.js'), shell = html.indexOf('src="arena-shell.js');
  assert.ok(app > 0 && shell > app, 'arena-shell.js app.js sonrasında gelir');
});

test('kabuğun kullandığı sahne görselleri depoda var', () => {
  const js = fs.readFileSync(pub('arena-shell.js'), 'utf8');
  const scenes = [...new Set([...js.match(/SCENES=\{([^}]*)\}/)[1].matchAll(/'([a-z-]+)'/g)].map((m) => m[1]))];
  assert.ok(scenes.length >= 5);
  for (const s of scenes) assert.ok(fs.existsSync(pub('arena-6/' + s + '.webp')), s);
  const small = js.match(/HAS_SMALL=new Set\(\[([^\]]*)\]/)[1].match(/'([a-z-]+)'/g).map((x) => x.slice(1, -1));
  for (const s of small) assert.ok(fs.existsSync(pub('arena-6/' + s + '-small.webp')), s + '-small');
});

test('kabuk sistem açık temasında da oyun gecesi renklerini zorlar', () => {
  const css = fs.readFileSync(pub('arena-shell.css'), 'utf8');
  assert.match(css, /:root\.game-shell-root,:root\.game-shell-root\[data-theme\]\{/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});
