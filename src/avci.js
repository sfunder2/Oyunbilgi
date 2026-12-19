'use strict';
// Gölge Avcısı (3D açık dünya RPG) için soru servisi.
// Sorular gerçek soru bankasından gelir. Doğru cevap istemciye hiç gönderilmez: soru bir kimlikle
// bellekte bekler, cevap sunucuda kontrol edilir. XP yalnızca sunucudaki doğrulamadan sonra verilir.
const crypto = require('node:crypto');
const questions = require('./questions');

// Oyundaki duruma göre soru teması: savaş, boss mührü, köylüyle konuşma, bilgi taşı...
const THEMES = Object.freeze({
  savas: /RPG|Rol Yapma|Aksiyon|Silah|Mekanik/i,
  boss: /Boss|Efsanevi|Uzman/i,
  diyalog: /Hikâye|Karakter|Evren|İlişki/i,
  gizem: /Gizli|Easter Egg|Sırlar|Harita|Keşif/i,
  genel: null,
});

// Görevler ve bilgi taşları: public/avci/avci-data.js ile aynı kimlikler.
const QUESTS = Object.freeze({
  kurtlar: 60,
  degirmenci: 80,
  bataklik: 90,
  albasti: 200,
});
const STONES = Object.freeze(['tas1', 'tas2', 'tas3', 'tas4', 'tas5']);

const TTL_MS = 3 * 60 * 1000;
const MAX_PENDING = 5000;
const pending = new Map(); // id -> { answer, at, category }

function sweep(now) {
  for (const [id, q] of pending) if (now - q.at > TTL_MS) pending.delete(id);
  while (pending.size > MAX_PENDING) pending.delete(pending.keys().next().value);
}

function poolFor(theme) {
  const all = questions.CATEGORIES.filter((c) => (questions.BANK[c] || []).length >= 3);
  const re = Object.hasOwn(THEMES, theme) ? THEMES[theme] : null;
  const themed = re ? all.filter((c) => re.test(c)) : [];
  return themed.length ? themed : all;
}

/** Yeni soru: doğru cevap olmadan döner. */
function ask(theme = 'genel', now = Date.now(), rand = Math.random) {
  sweep(now);
  const cats = poolFor(String(theme));
  const category = cats[Math.floor(rand() * cats.length)];
  const rows = questions.BANK[category];
  const q = questions.makeQuestion(category, rows[Math.floor(rand() * rows.length)], rand);
  const id = crypto.randomBytes(12).toString('hex');
  pending.set(id, { answer: q.answer, at: now, category });
  return { id, category, text: q.text, options: q.options, seconds: 20 };
}

/** Cevabı kontrol eder. Her soru bir kez cevaplanır. */
function check(id, choice, now = Date.now()) {
  const q = pending.get(String(id || ''));
  if (!q) throw Error('Soru bulunamadı ya da süresi doldu.');
  pending.delete(String(id));
  const late = now - q.at > TTL_MS;
  const c = Number.isInteger(choice) ? choice : -1;
  return { correct: !late && c === q.answer, answer: q.answer };
}

module.exports = { THEMES, QUESTS, STONES, ask, check, poolFor, _pending: pending };
