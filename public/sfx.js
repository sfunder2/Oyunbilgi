'use strict';
// Ses efektleri: dosya yok, tarayıcının Web Audio API'siyle üretilir. Sessize alma tercihi saklanır.
window.sfx = (() => {
  let ctx = null;
  let muted = localStorage.getItem('oyunbilgi.muted') === '1';

  function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, start, dur, type = 'sine', vol = 0.12) {
    const c = audio();
    if (!c || muted) return;
    const t = c.currentTime + start;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  const sounds = {
    click: () => tone(520, 0, 0.06, 'triangle', 0.08),
    question: () => { tone(392, 0, 0.1, 'triangle'); tone(523, 0.09, 0.14, 'triangle'); },
    correct: () => { tone(659, 0, 0.12, 'triangle', 0.14); tone(880, 0.1, 0.22, 'triangle', 0.14); },
    wrong: () => { tone(196, 0, 0.25, 'sawtooth', 0.08); tone(147, 0.12, 0.3, 'sawtooth', 0.08); },
    tick: () => tone(1000, 0, 0.04, 'square', 0.04),
    round: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.16, 'triangle')),
    win: () => [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.2, 'triangle', 0.14)),
    lose: () => [392, 349, 294].forEach((f, i) => tone(f, i * 0.18, 0.3, 'sine', 0.12)),
    joker: () => { tone(740, 0, 0.08, 'square', 0.06); tone(988, 0.07, 0.12, 'square', 0.06); },
    chat: () => tone(880, 0, 0.05, 'sine', 0.05),
  };

  return {
    play(name) { try { if (sounds[name]) sounds[name](); } catch (_) { /* ses desteklenmiyorsa sessiz kal */ } },
    get muted() { return muted; },
    toggle() { muted = !muted; localStorage.setItem('oyunbilgi.muted', muted ? '1' : '0'); return muted; },
  };
})();
