'use strict';
// Günlük 10 soru: herkese aynı sorular, günde bir hak, günlük/haftalık tablo ve seri.
const { BANK, CATEGORIES, shuffle, makeQuestion } = require('./questions');
const { answerPoints } = require('./scoring');
const { weekKey } = require('./ranking');
const { DomainError } = require('./errors');

const COUNT = 10;
const QUESTION_MS = 15000;
const GRACE_MS = 2000; // ağ gecikmesi payı
const KEEP_DAYS = 90;
const TZ_OFFSET_MS = 3 * 3600 * 1000; // Türkiye yıl boyu UTC+3 (yaz saati uygulaması yok)

/** Verilen anın Türkiye saatine göre günü: "YYYY-AA-GG". */
function istanbulDay(ms) {
  return new Date(ms + TZ_OFFSET_MS).toISOString().slice(0, 10);
}

function addDays(day, n) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Bir sonraki Türkiye gece yarısına kalan süre (ms). */
function msUntilNextDay(ms) {
  const day = 86400000;
  return day - ((ms + TZ_OFFSET_MS) % day);
}

function hash(str) {
  let h = 2166136261;
  for (const c of str) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Günün soruları: gün anahtarından üretilir, herkes için aynıdır; her biri farklı kategoriden. */
function pickQuestions(day) {
  const rand = mulberry32(hash(`oyunbilgi:${day}`));
  return shuffle(CATEGORIES, rand)
    .slice(0, COUNT)
    .map((category) => {
      const pool = BANK[category];
      return makeQuestion(category, pool[Math.floor(rand() * pool.length)], rand);
    });
}

function createDaily({ store, auth, now = Date.now }) {
  store.data.daily ||= {}; // gün -> kullanıcı -> oturum
  store.data.dailyQuestions ||= {}; // gün -> sorular (gün içinde banka değişse de sabit kalsın)

  const questionsFor = (day) => {
    const have = store.data.dailyQuestions[day];
    if (!have || have.length !== COUNT) store.data.dailyQuestions[day] = pickQuestions(day); // aynı tohum: ilk sorular değişmez
    return store.data.dailyQuestions[day];
  };
  const sessionsOf = (day) => (store.data.daily[day] ||= {});
  const pub = (day, i) => {
    const q = questionsFor(day)[i];
    return { number: i + 1, total: COUNT, category: q.category, text: q.text, options: q.options };
  };

  function complete(username, day, s, at) {
    s.done = true;
    s.finishedAt = at;
    s.points = s.answers.reduce((t, a) => t + a.points, 0);
    s.correct = s.answers.filter((a) => a.correct).length;
    const u = auth.getUser(username);
    if (!u) return;
    u.stats.points += s.points;
    u.stats.correct += s.correct;
    u.stats.answered += COUNT;
    if (weekKey(new Date(`${day}T12:00:00Z`)) === u.stats.weekKey) u.stats.weeklyPoints += s.points;
    const d = (u.daily ||= { streak: 0, best: 0, lastDay: null });
    d.played = (d.played || 0) + 1;
    if (s.correct === COUNT) d.perfects = (d.perfects || 0) + 1;
    if (d.lastDay !== day) {
      d.streak = d.lastDay === addDays(day, -1) ? d.streak + 1 : 1;
      d.best = Math.max(d.best, d.streak);
      d.lastDay = day;
    }
    // Günün sorularını bitirmek XP verir: doğru sayısı, kusursuz bonusu ve seri bonusu.
    const g = require('./xp').grant(u, 'daily_quiz', { correct: s.correct, streak: d.streak }, at);
    if (g) s.xp = g;
  }

  function record(s, q, choice, elapsed) {
    const timedOut = choice === null;
    const correct = !timedOut && choice === q.answer;
    s.answers.push({ choice, correct, correctAnswer: q.answer, points: answerPoints(correct, elapsed, QUESTION_MS), ms: Math.min(elapsed, QUESTION_MS) });
  }

  function advance(username, day, s, at) {
    s.index += 1;
    if (s.index >= COUNT) complete(username, day, s, at);
    else s.qStartedAt = at;
  }

  /** Süresi geçmiş soruları cevapsız sayar. force: gün bittiyse kalan tüm soruları kapatır. */
  function settle(username, day, s, at, force = false) {
    while (!s.done && (force || at - s.qStartedAt > QUESTION_MS + GRACE_MS)) {
      record(s, questionsFor(day)[s.index], null, QUESTION_MS);
      advance(username, day, s, at);
    }
  }

  const current = () => {
    const day = istanbulDay(now());
    return { day, sessions: sessionsOf(day) };
  };

  function result(s, day) {
    return {
      points: s.points,
      correct: s.correct,
      answers: s.answers.map((a) => ({ choice: a.choice, correct: a.correct, correctAnswer: a.correctAnswer, points: a.points })),
      // Biten oturumda sorular zaten açıktır: yanlışları gözden geçirmek için metin ve şıklar.
      review: s.answers.map((a, i) => { const q = pub(day, i); return { text: q.text, category: q.category, options: q.options }; }),
    };
  }

  function status(username) {
    const { day, sessions } = current();
    const s = sessions[username];
    if (s) settle(username, day, s, now());
    const u = auth.getUser(username);
    const d = (u && u.daily) || { streak: 0, best: 0, lastDay: null };
    // Dün oynamadıysa seri bozulmuştur (bugün oynarsa 1'den başlar).
    const alive = d.lastDay === day || d.lastDay === addDays(day, -1);
    return {
      day,
      state: !s ? 'new' : s.done ? 'done' : 'inProgress',
      result: s && s.done ? result(s, day) : null,
      question: s && !s.done ? { ...pub(day, s.index), remainingMs: Math.max(0, QUESTION_MS - (now() - s.qStartedAt)), durationMs: QUESTION_MS } : null,
      streak: alive ? d.streak : 0,
      bestStreak: d.best,
      players: Object.values(sessions).filter((x) => x.done).length,
      resetsInMs: msUntilNextDay(now()),
    };
  }

  function start(username) {
    const { day, sessions } = current();
    if (sessions[username]) {
      const s = sessions[username];
      settle(username, day, s, now());
      if (s.done) throw new DomainError('Bugünkü 10 soru hakkını kullandın. Yarın yeni sorular geliyor.');
      return status(username); // yarım kalan oturuma devam (süre işlemeye devam eder)
    }
    sessions[username] = { index: 0, qStartedAt: now(), startedAt: now(), answers: [], done: false };
    return status(username);
  }

  function answer(username, choice, number) {
    const { day, sessions } = current();
    const s = sessions[username];
    if (!s) throw new DomainError('Önce günün sorularını başlat.');
    if (s.done) throw new DomainError('Bugünkü sorularını tamamladın.');
    if (choice !== null && (!Number.isInteger(choice) || choice < 0 || choice > 3)) throw new DomainError('Geçersiz şık.');
    // Cevaplanan soru süresini aşmışsa (ya da araya giren bir istek onu kapatmışsa) cevap geçersizdir:
    // gelen şık yeni soruya yazılmaz, süre dolmuş sayılır.
    const before = s.index;
    settle(username, day, s, now());
    if (s.index !== before || s.done || (number !== undefined && number !== s.index + 1)) {
      // Eski (bayat) bir sorunun cevabı: o sorunun kaydını döndür. Henüz sorulmamış bir numara geçersizdir.
      const idx = number !== undefined && number >= 1 && number <= s.answers.length ? number - 1 : before;
      const missed = s.answers[idx];
      store.save();
      if (!missed) throw new DomainError('Geçersiz soru numarası.');
      return {
        correct: false,
        timedOut: true,
        correctAnswer: missed.correctAnswer,
        points: 0,
        done: s.done,
        result: s.done ? result(s, day) : null,
        next: s.done ? null : { ...pub(day, s.index), remainingMs: Math.max(0, QUESTION_MS - (now() - s.qStartedAt)), durationMs: QUESTION_MS },
      };
    }
    const q = questionsFor(day)[s.index];
    const elapsed = now() - s.qStartedAt;
    record(s, q, choice, choice === null ? QUESTION_MS : Math.max(0, elapsed)); // null: istemcide süre doldu
    const last = s.answers[s.answers.length - 1];
    advance(username, day, s, now());
    store.save();
    return {
      correct: last.correct,
      correctAnswer: last.correctAnswer,
      points: last.points,
      done: s.done,
      xpGrant: s.done ? s.xp || null : null,
      result: s.done ? result(s, day) : null,
      next: s.done ? null : { ...pub(day, s.index), remainingMs: QUESTION_MS, durationMs: QUESTION_MS },
    };
  }

  /** Bir günün bitmemiş tüm oturumlarını kapatır (gün sona erince çağrılır). */
  function finalizeDay(day) {
    for (const [username, s] of Object.entries(store.data.daily[day] || {})) {
      if (!s.done) settle(username, day, s, now(), true);
    }
  }

  /** Bir kullanıcının o günkü puanı (oynamadıysa 0, bitmediyse şimdiye kadarki). */
  function pointsOn(day, username) {
    const s = (store.data.daily[day] || {})[username];
    if (!s) return { played: false, points: 0 };
    return { played: s.done, started: true, points: s.done ? s.points : s.answers.reduce((t, a) => t + a.points, 0) };
  }

  function leaderboard(period = 'today') {
    const day = istanbulDay(now());
    const rows = new Map();
    const days = period === 'week'
      ? Object.keys(store.data.daily).filter((d) => weekKey(new Date(`${d}T12:00:00Z`)) === weekKey(new Date(`${day}T12:00:00Z`)))
      : [day];
    for (const d of days) {
      for (const [username, s] of Object.entries(store.data.daily[d] || {})) {
        if (!s.done) continue;
        const r = rows.get(username) || { username, points: 0, correct: 0, days: 0, ms: 0 };
        r.points += s.points;
        r.correct += s.correct;
        r.days += 1;
        r.ms += s.answers.reduce((t, a) => t + a.ms, 0);
        rows.set(username, r);
      }
    }
    return [...rows.values()].sort((a, b) => b.points - a.points || b.correct - a.correct || a.ms - b.ms).slice(0, 50);
  }

  function prune() {
    const cutoff = addDays(istanbulDay(now()), -KEEP_DAYS);
    for (const day of Object.keys(store.data.daily)) if (day < cutoff) delete store.data.daily[day];
    for (const day of Object.keys(store.data.dailyQuestions)) if (day < cutoff) delete store.data.dailyQuestions[day];
  }

  return { status, start, answer, finalizeDay, pointsOn, leaderboard, prune, questionsFor, istanbulDay: () => istanbulDay(now()) };
}

module.exports = { createDaily, istanbulDay, addDays, msUntilNextDay, pickQuestions, QUESTION_MS, COUNT };
