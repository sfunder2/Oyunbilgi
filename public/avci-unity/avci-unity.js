// Gölge Avcısı (Unity) sayfası: Unity WebGL derlemesini yükler, HUD'u, soruları ve sesleri sayfada gösterir.
// Unity yalnızca oyunu çizer. Sorular /api/avci/soru ile gelir, cevap /api/avci/cevap ile sunucuda kontrol edilir
// (doğru cevap istemciye önceden gönderilmez), XP de yalnızca sunucu doğruladıktan sonra verilir.
const BUILD = '/unity/avci/Build/';
const $ = (s) => document.querySelector(s);
const canvas = $('#unity');
let unity = null;
const token = () => localStorage.getItem('oyunbilgi.token');
const coarse = matchMedia('(pointer:coarse)').matches;

// Tarayıcı fare kilidini reddederse (gömülü çerçeve, ESC'den hemen sonra tıklama) Unity bunu ölümcül hata
// sanıp alert() gösteriyor. Ret sessizce yutulur; oyun sağ tuşla bakmaya devam eder.
const lockPointer = canvas.requestPointerLock?.bind(canvas);
// Dokunmatik cihazda fare kilidi hiç istenmez.
if (coarse) canvas.requestPointerLock = () => Promise.resolve();
else if (lockPointer) {
  canvas.requestPointerLock = (...a) => {
    try { const p = lockPointer(...a); return p && p.catch ? p.catch(() => {}) : p; } catch { return undefined; }
  };
}

function fail(msg) {
  $('#loadText').hidden = true;
  const f = $('#loadFail'); f.hidden = false; f.textContent = msg;
}

function toast(msg, ms = 1600) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms);
}

/* ---------- Ses: dosyasız, Web Audio ---------- */
const SND = (() => {
  let ctx = null; const muted = () => localStorage.getItem('oyunbilgi.muted') === '1';
  const ac = () => { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); } if (ctx.state === 'suspended') ctx.resume(); return ctx; };
  function noise(dur, freq, vol, type = 'bandpass') {
    const c = ac(); if (!c || muted()) return; const n = Math.floor(c.sampleRate * dur); const b = c.createBuffer(1, n, c.sampleRate); const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = c.createBufferSource(); s.buffer = b; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = c.createGain(); g.gain.value = vol; s.connect(f).connect(g).connect(c.destination); s.start();
  }
  function tone(freq, dur, type = 'sine', vol = 0.1, at = 0, slide = 0) {
    const c = ac(); if (!c || muted()) return; const t = c.currentTime + at; const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  const lib = {
    swing: () => noise(0.14, 1900, 0.22), roll: () => noise(0.25, 600, 0.18, 'lowpass'),
    hit: () => { noise(0.1, 500, 0.45, 'lowpass'); tone(130, 0.1, 'square', 0.05, 0, -60); },
    hurt: () => tone(170, 0.25, 'sawtooth', 0.08, 0, -90), telegraph: () => tone(240, 0.12, 'triangle', 0.04, 0, 120),
    potion: () => { tone(520, 0.15, 'sine', 0.08); tone(780, 0.2, 'sine', 0.06, 0.1); },
    crit: () => { noise(0.35, 300, 0.6, 'lowpass'); tone(90, 0.45, 'sawtooth', 0.1, 0, -40); tone(880, 0.3, 'triangle', 0.06, 0.05); },
    fail: () => { tone(300, 0.2, 'square', 0.06); tone(200, 0.3, 'square', 0.06, 0.16); },
    wave: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, 'triangle', 0.08, i * 0.11)),
    ok: () => { tone(660, 0.12, 'triangle', 0.1); tone(990, 0.2, 'triangle', 0.09, 0.1); },
  };
  return { play: (n) => lib[n]?.(), unlock: ac };
})();

/* ---------- Unity -> sayfa (jslib bunları çağırır) ---------- */
let focusFull = false;
window.OyunUnity = {
  ready() {
    $('#loader').hidden = true; $('#hud').hidden = false; $('#pauseBtn').hidden = false;
    if (coarse) $('#touch').hidden = false;
    canvas.focus();
    toast('Mezarlar kıpırdıyor…', 2200);
  },
  hud(json) {
    let h; try { h = JSON.parse(json); } catch { return; }
    $('#hpBar').style.transform = `scaleX(${Math.max(0, h.hp / h.maxHp)})`;
    $('#hpTxt').textContent = `${h.hp}/${h.maxHp}`;
    $('#focBar').style.transform = `scaleX(${h.focus / 100})`;
    const full = h.focus >= 100;
    if (full && !focusFull) toast(coarse ? 'Bilgi Vuruşu hazır!' : 'Bilgi Vuruşu hazır: F');
    focusFull = full; document.body.classList.toggle('focus-full', full);
    $('#wave').textContent = `Dalga ${h.wave}`; $('#left').textContent = h.left ? `${h.left} iskelet` : '';
    $('#pot').textContent = h.potions; $('#kills').textContent = h.kills;
  },
  ask(theme) { openQuiz(theme); },
  event(name, data) {
    if (name === 'ses') SND.play(data);
    else if (name === 'dalga') toast(`Dalga ${data} temizlendi!`, 2200);
    else if (name === 'elit') toast('İskelet savaşçı geliyor!', 2000);
    else if (name === 'elit-yenildi') toast('Savaşçı düştü: can yenilendi', 1800);
    else if (name === 'odak-az') toast('Odak dolmadı: önce vur!');
    else if (name === 'bitti') showEnd(data);
    else if (name === 'hata') fail(data);
  },
};
const send = (method, arg = '') => unity?.SendMessage('OyunBridge', method, arg);

/* ---------- Bilgi Vuruşu sorusu ---------- */
const qz = { data: null, t0: 0, timer: 0, locked: false };
async function openQuiz(theme) {
  document.exitPointerLock?.();
  $('#quiz').hidden = false; $('#qzText').textContent = 'Soru geliyor…'; $('#qzOpts').replaceChildren(); $('#qzCat').textContent = 'Bilgi Vuruşu';
  let d = null;
  try { const r = await fetch('/api/avci/soru?tema=' + encodeURIComponent(theme)); if (r.ok) d = await r.json(); } catch { /* çevrimdışı */ }
  if (!d?.id || !Array.isArray(d.options)) { $('#qzText').textContent = 'Soru alınamadı. Bağlantını kontrol et.'; setTimeout(() => closeQuiz(false, 0), 1400); return; }
  qz.data = d; qz.locked = false; qz.t0 = performance.now();
  $('#qzCat').textContent = `Bilgi Vuruşu · ${d.category}`; $('#qzText').textContent = d.text;
  d.options.forEach((o, i) => {
    const b = document.createElement('button'); b.type = 'button';
    const k = document.createElement('kbd'); k.textContent = i + 1; b.append(k, o);
    b.onclick = () => pick(i); $('#qzOpts').append(b);
  });
  $('#qzOpts button')?.focus();
  const total = (d.seconds || 20) * 1000; const bar = $('#qzBar');
  clearInterval(qz.timer);
  qz.timer = setInterval(() => { const left = 1 - (performance.now() - qz.t0) / total; bar.style.transform = `scaleX(${Math.max(0, left)})`; bar.classList.toggle('low', left < 0.3); if (left <= 0) pick(-1); }, 50);
}
async function pick(i) {
  if (qz.locked || !qz.data) return; qz.locked = true; clearInterval(qz.timer);
  const d = qz.data; const speed = Math.max(0, Math.min(1, 1 - (performance.now() - qz.t0) / 1000 / (d.seconds || 20)));
  let res = { correct: false, answer: -1 };
  try {
    const h = { 'Content-Type': 'application/json' }; const t = token(); if (t) h.Authorization = 'Bearer ' + t;
    const r = await fetch('/api/avci/cevap', { method: 'POST', headers: h, body: JSON.stringify({ id: d.id, choice: i }) });
    res = await r.json(); if (res.xpGrant) window.OyunXP?.show(res.xpGrant);
  } catch { /* çevrimdışı: yanlış say */ }
  [...$('#qzOpts').children].forEach((b, k) => { b.disabled = true; if (k === res.answer) b.classList.add('ok'); else if (k === i) b.classList.add('no'); });
  if (res.correct) SND.play('ok');
  setTimeout(() => closeQuiz(!!res.correct, speed), res.correct ? 700 : 1500);
}
function closeQuiz(correct, speed) {
  $('#quiz').hidden = true; qz.data = null; canvas.focus();
  send('OnQuizResult', `${correct ? 1 : 0}|${speed.toFixed(2)}`);
}
addEventListener('keydown', (e) => {
  if (!$('#quiz').hidden && qz.data && /^[1-4]$/.test(e.key)) { e.preventDefault(); pick(Number(e.key) - 1); }
});

/* ---------- Durdurma, bitiş, dokunmatik düğmeler ---------- */
function pause(on) { $('#paused').hidden = !on; send('OnHtmlAction', on ? 'durdur' : 'devam'); if (!on) canvas.focus(); }
$('#pauseBtn').onclick = () => { document.exitPointerLock?.(); pause(true); };
$('#resume').onclick = () => pause(false);
document.addEventListener('visibilitychange', () => { if (document.hidden && unity && $('#quiz').hidden && $('#end').hidden) pause(true); });
function showEnd(json) {
  let s = {}; try { s = JSON.parse(json); } catch { /* boş */ }
  document.exitPointerLock?.();
  $('#endText').textContent = `${s.wave || 1}. dalgaya ulaştın ve ${s.kills || 0} iskelet yendin.`;
  setTimeout(() => { $('#end').hidden = false; $('#again').focus(); }, 1800);
}
$('#again').onclick = () => { $('#end').hidden = true; send('OnHtmlAction', 'yeniden'); canvas.focus(); };
for (const b of document.querySelectorAll('#touch [data-act]')) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); SND.unlock(); send('OnHtmlAction', b.dataset.act); });
}
addEventListener('pointerdown', () => SND.unlock(), { once: true });

/* ---------- Yükleme ---------- */
function webgl2() { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } }
async function boot() {
  if (!webgl2()) return fail('Bu tarayıcı WebGL 2 desteklemiyor. Klasik 3D sürümü oynayabilirsin.');
  let ok = false;
  try { ok = (await fetch(BUILD + 'avci.loader.js', { method: 'HEAD' })).ok; } catch { /* yok */ }
  if (!ok) return fail('Unity sürümü henüz yayında değil. Klasik 3D sürümü oynayabilirsin.');
  const s = document.createElement('script'); s.src = BUILD + 'avci.loader.js';
  s.onerror = () => fail('Oyun dosyaları yüklenemedi.');
  s.onload = async () => {
    try {
      unity = await window.createUnityInstance(canvas, {
        dataUrl: BUILD + 'avci.data.br', frameworkUrl: BUILD + 'avci.framework.js.br', codeUrl: BUILD + 'avci.wasm.br',
        companyName: 'Oyunbilgi', productName: 'Gölge Avcısı', productVersion: '0.1.0',
        devicePixelRatio: coarse ? Math.min(devicePixelRatio, 1.5) : Math.min(devicePixelRatio, 2),
      }, (p) => { $('#loadBar').style.transform = `scaleX(${p})`; $('#loadText').textContent = p < 0.9 ? `Oyun yükleniyor… %${Math.round(p * 100)}` : 'Sahne hazırlanıyor…'; });
      window.__avciUnity = unity; // tarayıcı testleri için
    } catch (e) { fail('Oyun başlatılamadı: ' + (e?.message || e)); }
  };
  document.body.append(s);
}
boot();
