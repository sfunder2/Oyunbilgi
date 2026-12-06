'use strict';
// Kalıcı takımlar ve günlük takım düellosu.
// Düello: iki takım aynı günün 3 sorusunu her üye kendi zamanında cevaplar; takım puanı üyelerin ortalamasıdır.
const crypto = require('crypto');
const { DomainError } = require('./errors');
const { eloDelta, leagueOf, START_ELO } = require('./ranking');
const { istanbulDay, addDays } = require('./daily');

const MAX_SIZE = 5;
const NAME_RE = /^[\p{L}\p{N}_. -]{3,20}$/u;
const avg = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : 0);

function createTeams({ store, daily, now = Date.now }) {
  store.data.teams ||= {}; // kod -> takım
  store.data.duels ||= [];

  const lower = (s) => s.toLocaleLowerCase('tr');
  const teamOf = (username) => Object.values(store.data.teams).find((t) => t.members.includes(username)) || null;
  const mustTeam = (username) => {
    const t = teamOf(username);
    if (!t) throw new DomainError('Bir takımda değilsin.');
    return t;
  };
  const mustOwner = (username) => {
    const t = mustTeam(username);
    if (t.owner !== username) throw new DomainError('Bunu yalnızca takım kaptanı yapabilir.');
    return t;
  };
  const isOpen = (d) => d.status === 'pending' || d.status === 'scheduled';
  const openDuelOf = (teamId) => store.data.duels.find((d) => isOpen(d) && (d.a.teamId === teamId || d.b.teamId === teamId));
  const inRosterOfOpenDuel = (username) =>
    store.data.duels.some((d) => d.status === 'scheduled' && (d.a.roster.includes(username) || d.b.roster.includes(username)));

  function create(username, name) {
    name = String(name || '').trim().replace(/\s+/g, ' ');
    if (!NAME_RE.test(name)) throw new DomainError('Takım adı 3-20 karakter olmalı (harf, rakam, boşluk, _ . -).');
    if (teamOf(username)) throw new DomainError('Zaten bir takımdasın. Önce ayrılman gerekir.');
    if (Object.values(store.data.teams).some((t) => lower(t.name) === lower(name))) throw new DomainError('Bu takım adı alınmış.');
    let id;
    do id = crypto.randomBytes(3).toString('hex').toUpperCase();
    while (store.data.teams[id]);
    store.data.teams[id] = { id, name, owner: username, members: [username], elo: START_ELO, wins: 0, losses: 0, draws: 0, createdAt: new Date(now()).toISOString() };
    store.save();
    return view(username);
  }

  function join(username, code) {
    const team = store.data.teams[String(code || '').trim().toUpperCase()];
    if (!team) throw new DomainError('Takım bulunamadı.');
    if (teamOf(username)) throw new DomainError('Zaten bir takımdasın. Önce ayrılman gerekir.');
    if (team.members.length >= MAX_SIZE) throw new DomainError(`Takım dolu (en fazla ${MAX_SIZE} kişi).`);
    team.members.push(username);
    store.save();
    return view(username);
  }

  function leave(username) {
    const team = mustTeam(username);
    if (inRosterOfOpenDuel(username)) throw new DomainError('Planlanmış bir düello varken takımdan ayrılamazsın.');
    team.members = team.members.filter((m) => m !== username);
    if (!team.members.length) {
      for (const d of store.data.duels) if (isOpen(d) && (d.a.teamId === team.id || d.b.teamId === team.id)) d.status = 'cancelled';
      delete store.data.teams[team.id];
    } else if (team.owner === username) {
      team.owner = team.members[0];
    }
    store.save();
    return { ok: true };
  }

  function challenge(username, opponentCode) {
    const mine = mustOwner(username);
    const other = store.data.teams[String(opponentCode || '').trim().toUpperCase()];
    if (!other) throw new DomainError('Rakip takım bulunamadı. Takım kodunu kontrol et.');
    if (other.id === mine.id) throw new DomainError('Kendi takımına meydan okuyamazsın.');
    if (mine.members.length !== other.members.length) {
      throw new DomainError(`Takımların kişi sayısı eşit olmalı (sizde ${mine.members.length}, rakipte ${other.members.length}).`);
    }
    if (openDuelOf(mine.id)) throw new DomainError('Takımının zaten bekleyen ya da planlanmış bir düellosu var.');
    if (openDuelOf(other.id)) throw new DomainError('Rakip takımın zaten bekleyen ya da planlanmış bir düellosu var.');
    const duel = {
      id: crypto.randomBytes(4).toString('hex'),
      status: 'pending',
      size: mine.members.length,
      a: { teamId: mine.id, name: mine.name, roster: [] },
      b: { teamId: other.id, name: other.name, roster: [] },
      createdAt: new Date(now()).toISOString(),
    };
    store.data.duels.push(duel);
    store.save();
    return duel;
  }

  const duelById = (id) => {
    const d = store.data.duels.find((x) => x.id === id);
    if (!d) throw new DomainError('Düello bulunamadı.');
    return d;
  };

  function accept(username, id) {
    const d = duelById(id);
    const mine = mustOwner(username);
    if (d.status !== 'pending' || d.b.teamId !== mine.id) throw new DomainError('Bu düelloyu kabul edemezsin.');
    const challenger = store.data.teams[d.a.teamId];
    if (!challenger) throw new DomainError('Meydan okuyan takım dağılmış.');
    if (challenger.members.length !== mine.members.length) throw new DomainError('Takımların kişi sayısı artık eşit değil.');
    d.a.roster = [...challenger.members];
    d.b.roster = [...mine.members];
    // Bugünün soruları henüz kimse başlamadıysa bugün oynanır, yoksa adil olsun diye yarına ertelenir.
    const today = daily.istanbulDay();
    const someoneStarted = [...d.a.roster, ...d.b.roster].some((u) => daily.pointsOn(today, u).started);
    d.day = someoneStarted ? addDays(today, 1) : today;
    d.size = d.a.roster.length;
    d.status = 'scheduled';
    store.save();
    return d;
  }

  function decline(username, id) {
    const d = duelById(id);
    const mine = mustOwner(username);
    if (d.status !== 'pending' || d.b.teamId !== mine.id) throw new DomainError('Bu düelloyu reddedemezsin.');
    d.status = 'declined';
    store.save();
    return d;
  }

  function cancel(username, id) {
    const d = duelById(id);
    const mine = mustOwner(username);
    if (d.status !== 'pending' || d.a.teamId !== mine.id) throw new DomainError('Bu düello iptal edilemez.');
    d.status = 'cancelled';
    store.save();
    return d;
  }

  function scoresOf(d) {
    const side = (s) => ({ ...s, members: s.roster.map((u) => ({ username: u, ...daily.pointsOn(d.day, u) })) });
    const a = side(d.a);
    const b = side(d.b);
    a.score = avg(a.members.map((m) => m.points));
    b.score = avg(b.members.map((m) => m.points));
    return { a, b };
  }

  /** Biten düelloları sonuçlandırır: gün sona erdiyse ya da herkes oynadıysa. */
  function finalize() {
    const today = daily.istanbulDay();
    let changed = false;
    for (const d of store.data.duels) {
      if (d.status !== 'scheduled') continue;
      const everyone = [...d.a.roster, ...d.b.roster];
      const over = d.day < today;
      const allDone = everyone.every((u) => daily.pointsOn(d.day, u).played);
      if (!over && !allDone) continue;
      if (over) daily.finalizeDay(d.day);
      const { a, b } = scoresOf(d);
      const winner = a.score === b.score ? 'draw' : a.score > b.score ? d.a.teamId : d.b.teamId;
      d.result = { aScore: a.score, bScore: b.score, winner };
      d.status = 'finished';
      d.finishedAt = new Date(now()).toISOString();
      const ta = store.data.teams[d.a.teamId];
      const tb = store.data.teams[d.b.teamId];
      if (ta && tb) {
        const delta = eloDelta([ta.elo], [tb.elo], winner === 'draw' ? 0.5 : winner === ta.id ? 1 : 0);
        d.result.eloDelta = delta.a;
        ta.elo = Math.max(0, ta.elo + delta.a);
        tb.elo = Math.max(0, tb.elo + delta.b);
        if (winner === 'draw') { ta.draws += 1; tb.draws += 1; }
        else if (winner === ta.id) { ta.wins += 1; tb.losses += 1; }
        else { tb.wins += 1; ta.losses += 1; }
      }
      changed = true;
    }
    daily.prune();
    if (changed) store.save();
  }

  function duelView(d) {
    const base = { id: d.id, status: d.status, size: d.size, day: d.day || null, createdAt: d.createdAt, a: { teamId: d.a.teamId, name: d.a.name }, b: { teamId: d.b.teamId, name: d.b.name } };
    if (d.status === 'scheduled' || d.status === 'finished') {
      const { a, b } = scoresOf(d);
      base.a = { ...base.a, score: a.score, members: a.members };
      base.b = { ...base.b, score: b.score, members: b.members };
      base.result = d.result || null;
    }
    return base;
  }

  /** Kullanıcının takımı, bugünkü üye durumu ve düelloları. */
  function view(username) {
    finalize();
    const team = teamOf(username);
    if (!team) return { team: null };
    const today = daily.istanbulDay();
    const duels = store.data.duels
      .filter((d) => d.a.teamId === team.id || d.b.teamId === team.id)
      .slice(-10)
      .reverse()
      .map(duelView);
    return {
      team: {
        id: team.id,
        name: team.name,
        owner: team.owner,
        isOwner: team.owner === username,
        size: team.members.length,
        maxSize: MAX_SIZE,
        elo: team.elo,
        league: leagueOf(team.elo).name,
        leagueIcon: leagueOf(team.elo).icon,
        wins: team.wins,
        losses: team.losses,
        draws: team.draws,
        members: team.members.map((u) => ({ username: u, ...daily.pointsOn(today, u) })),
      },
      duels,
    };
  }

  function leaderboard() {
    return Object.values(store.data.teams)
      .map((t) => ({ id: t.id, name: t.name, size: t.members.length, elo: t.elo, league: leagueOf(t.elo).name, leagueIcon: leagueOf(t.elo).icon, wins: t.wins, losses: t.losses, draws: t.draws }))
      .filter((t) => t.wins + t.losses + t.draws > 0)
      .sort((a, b) => b.elo - a.elo || b.wins - a.wins)
      .slice(0, 50);
  }

  return { create, join, leave, challenge, accept, decline, cancel, finalize, view, leaderboard };
}

module.exports = { createTeams, MAX_SIZE };
