'use strict';
// Kalıcı takımlar ve günlük takım düellosu.
// Düello: iki takım aynı günün 3 sorusunu her üye kendi zamanında cevaplar; takım puanı üyelerin ortalamasıdır.
const crypto = require('crypto');
const { DomainError } = require('./errors');
const { eloDelta, leagueOf, START_ELO, normalizeUser } = require('./ranking');
const { istanbulDay, addDays } = require('./daily');

const MAX_SIZE = 5;
const JOIN_MODES = ['open', 'request', 'closed']; // herkes katılır | istekle | kapalı
const MAX_OUTGOING = 3; // bir oyuncunun aynı anda bekleyen en çok istek sayısı
const CHAT_KEEP = 100; // takım başına saklanan mesaj
const CHAT_MAX_LEN = 300;
const MAX_PENDING_PER_TEAM = 10; // bir takımın bekleyen istek+davet sınırı (spam koruması)
const NAME_RE = /^[\p{L}\p{N}_. -]{3,20}$/u;
const avg = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : 0);

function createTeams({ store, daily, auth, now = Date.now }) {
  store.data.teams ||= {}; // kod -> takım
  store.data.duels ||= [];
  store.data.teamChat ||= {}; // takım kodu -> [{ id, user, text, at, system }]
  store.data.chatRead ||= {}; // kullanıcı -> son okunan mesaj numarası
  store.data.teamRequests ||= []; // katılma istekleri (type: request) ve davetler (type: invite)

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
    store.data.teams[id] = { id, name, owner: username, members: [username], joinMode: 'request', description: '', elo: START_ELO, wins: 0, losses: 0, draws: 0, createdAt: new Date(now()).toISOString() };
    closeRequestsOf(username);
    require('./xp').grant(auth && auth.getUser(username), 'team_join', { key: 'first' }, now());
    store.save();
    return view(username);
  }

  /** Bir oyuncu takıma girince ona ait tüm bekleyen istek ve davetler kapanır. */
  function closeRequestsOf(username) {
    for (const r of store.data.teamRequests) if (r.status === 'pending' && r.username === username) r.status = 'closed';
  }

  function addMember(team, username) {
    if (teamOf(username)) throw new DomainError('Zaten bir takımdasın. Önce ayrılman gerekir.');
    if (team.members.length >= MAX_SIZE) throw new DomainError(`Takım dolu (en fazla ${MAX_SIZE} kişi).`);
    team.members.push(username);
    closeRequestsOf(username);
    require('./xp').grant(auth && auth.getUser(username), 'team_join', { key: 'first' }, now());
    pushChat(team.id, username, `${username} takıma katıldı.`, true);
  }

  /** Takım kodu bir davet gibidir: katılım modundan bağımsız, kodu bilen girer. */
  function join(username, code) {
    const team = store.data.teams[String(code || '').trim().toUpperCase()];
    if (!team) throw new DomainError('Takım bulunamadı.');
    addMember(team, username);
    store.save();
    return view(username);
  }

  function leave(username) {
    const team = mustTeam(username);
    if (inRosterOfOpenDuel(username)) throw new DomainError('Planlanmış bir düello varken takımdan ayrılamazsın.');
    team.members = team.members.filter((m) => m !== username);
    if (!team.members.length) {
      for (const d of store.data.duels) if (isOpen(d) && (d.a.teamId === team.id || d.b.teamId === team.id)) d.status = 'cancelled';
      for (const r of store.data.teamRequests) if (r.status === 'pending' && r.teamId === team.id) r.status = 'closed';
      delete store.data.teams[team.id];
      delete store.data.teamChat[team.id];
    } else {
      if (team.owner === username) team.owner = team.members[0];
      pushChat(team.id, username, `${username} takımdan ayrıldı.`, true);
    }
    store.save();
    return { ok: true };
  }

  // ---------- Takım bulma: dizin, katılma isteği, davet, ayarlar ----------
  const joinModeOf = (t) => (JOIN_MODES.includes(t.joinMode) ? t.joinMode : 'request');
  const pendingOf = (teamId) => store.data.teamRequests.filter((r) => r.status === 'pending' && r.teamId === teamId);
  const cleanText = (s, max) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  const newId = () => crypto.randomBytes(4).toString('hex');

  function playerInfo(username) {
    const u = auth && auth.getUser(username);
    if (!u) return { username };
    const s = normalizeUser(u, new Date(now())).stats;
    const league = leagueOf(s.elo);
    return { username, elo: s.elo, league: league.name, leagueIcon: league.icon, matches: s.matches, wins: s.wins, streak: (u.daily && u.daily.streak) || 0 };
  }

  /** Boş yeri olan, kapalı olmayan takımlar. query: ad araması. */
  function directory(username, query = '') {
    const q = lower(String(query || '').trim());
    const mine = store.data.teamRequests.filter((r) => r.status === 'pending' && r.type === 'request' && r.username === username);
    return Object.values(store.data.teams)
      .filter((t) => t.members.length < MAX_SIZE && joinModeOf(t) !== 'closed' && !t.members.includes(username))
      .filter((t) => !q || lower(t.name).includes(q))
      .sort((a, b) => b.elo - a.elo || b.members.length - a.members.length)
      .slice(0, 50)
      .map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description || '',
        joinMode: joinModeOf(t),
        size: t.members.length,
        free: MAX_SIZE - t.members.length,
        elo: t.elo,
        league: leagueOf(t.elo).name,
        leagueIcon: leagueOf(t.elo).icon,
        wins: t.wins,
        losses: t.losses,
        draws: t.draws,
        owner: t.owner,
        requested: mine.some((r) => r.teamId === t.id),
      }));
  }

  /** Dizinden katılma: açık takıma doğrudan girilir, istekli takıma istek gönderilir. */
  function requestJoin(username, teamId, message) {
    const team = store.data.teams[String(teamId || '').toUpperCase()];
    if (!team) throw new DomainError('Takım bulunamadı.');
    if (teamOf(username)) throw new DomainError('Zaten bir takımdasın. Önce ayrılman gerekir.');
    if (team.members.length >= MAX_SIZE) throw new DomainError('Takımda boş yer kalmamış.');
    const mode = joinModeOf(team);
    if (mode === 'closed') throw new DomainError('Bu takım yeni üye almıyor.');
    if (mode === 'open') {
      addMember(team, username);
      store.save();
      return { joined: true };
    }
    const pending = store.data.teamRequests.filter((r) => r.status === 'pending');
    if (pending.some((r) => r.teamId === team.id && r.username === username)) throw new DomainError('Bu takıma zaten istek gönderdin ya da davet aldın.');
    if (pending.filter((r) => r.type === 'request' && r.username === username).length >= MAX_OUTGOING) {
      throw new DomainError(`Aynı anda en fazla ${MAX_OUTGOING} istek bekletebilirsin. Birini iptal et.`);
    }
    if (pendingOf(team.id).length >= MAX_PENDING_PER_TEAM) throw new DomainError('Bu takımın bekleyen istek kutusu dolu, biraz sonra dene.');
    const req = { id: newId(), type: 'request', teamId: team.id, username, message: cleanText(message, 100), status: 'pending', createdAt: new Date(now()).toISOString() };
    store.data.teamRequests.push(req);
    store.save();
    return { joined: false, requestId: req.id };
  }

  /** Kaptan, kullanıcı adıyla oyuncu davet eder. */
  function invite(username, target) {
    const team = mustOwner(username);
    target = cleanText(target, 20);
    const user = auth && auth.getUser(target);
    if (!user) throw new DomainError('Bu kullanıcı adıyla oyuncu bulunamadı.');
    if (teamOf(user.username)) throw new DomainError('Bu oyuncu zaten bir takımda.');
    if (team.members.length >= MAX_SIZE) throw new DomainError('Takımın dolu.');
    const pending = pendingOf(team.id);
    if (pending.some((r) => r.username === user.username)) throw new DomainError('Bu oyuncuyla zaten bekleyen bir isteğiniz/davetiniz var.');
    if (pending.length >= MAX_PENDING_PER_TEAM) throw new DomainError('Bekleyen istek ve davet kutusu dolu.');
    store.data.teamRequests.push({ id: newId(), type: 'invite', teamId: team.id, username: user.username, message: '', status: 'pending', createdAt: new Date(now()).toISOString() });
    store.save();
    return view(username);
  }

  /** Oyuncunun giden istekleri ve gelen davetleri. */
  function myRequests(username) {
    const mine = store.data.teamRequests.filter((r) => r.status === 'pending' && r.username === username);
    const info = (r) => {
      const t = store.data.teams[r.teamId];
      return t ? { id: r.id, teamId: t.id, teamName: t.name, size: t.members.length, free: MAX_SIZE - t.members.length, league: leagueOf(t.elo).name, leagueIcon: leagueOf(t.elo).icon, elo: t.elo, owner: t.owner, message: r.message, createdAt: r.createdAt } : null;
    };
    return {
      requests: mine.filter((r) => r.type === 'request').map(info).filter(Boolean),
      invites: mine.filter((r) => r.type === 'invite').map(info).filter(Boolean),
    };
  }

  const requestById = (id) => {
    const r = store.data.teamRequests.find((x) => x.id === id && x.status === 'pending');
    if (!r) throw new DomainError('İstek bulunamadı ya da artık geçerli değil.');
    return r;
  };

  /** İsteği kaptan, daveti davet edilen kabul eder. */
  function acceptRequest(username, id) {
    const r = requestById(id);
    const team = store.data.teams[r.teamId];
    if (!team) throw new DomainError('Takım artık yok.');
    if (r.type === 'request') {
      if (team.owner !== username) throw new DomainError('Bu isteği yalnızca takım kaptanı kabul edebilir.');
    } else if (r.username !== username) {
      throw new DomainError('Bu davet sana ait değil.');
    }
    if (team.members.length >= MAX_SIZE) {
      r.status = 'closed';
      store.save();
      throw new DomainError('Takımda boş yer kalmamış.');
    }
    if (teamOf(r.username)) {
      r.status = 'closed';
      store.save();
      throw new DomainError('Oyuncu bu arada başka bir takıma girmiş.');
    }
    addMember(team, r.username);
    r.status = 'accepted';
    store.save();
    return { ok: true };
  }

  /** İsteği kaptan, daveti davet edilen reddeder. */
  function declineRequest(username, id) {
    const r = requestById(id);
    const team = store.data.teams[r.teamId];
    const allowed = r.type === 'request' ? team && team.owner === username : r.username === username;
    if (!allowed) throw new DomainError('Bunu yapamazsın.');
    r.status = 'declined';
    store.save();
    return { ok: true };
  }

  /** İsteği gönderen oyuncu ya da daveti gönderen kaptan geri çeker. */
  function cancelRequest(username, id) {
    const r = requestById(id);
    const team = store.data.teams[r.teamId];
    const allowed = r.type === 'request' ? r.username === username : team && team.owner === username;
    if (!allowed) throw new DomainError('Bunu yapamazsın.');
    r.status = 'cancelled';
    store.save();
    return { ok: true };
  }

  function settings(username, { joinMode, description }) {
    const team = mustOwner(username);
    if (joinMode !== undefined) {
      if (!JOIN_MODES.includes(joinMode)) throw new DomainError('Geçersiz katılım modu.');
      team.joinMode = joinMode;
    }
    if (description !== undefined) team.description = cleanText(description, 80);
    store.save();
    return view(username);
  }

  function kick(username, target) {
    const team = mustOwner(username);
    if (target === username) throw new DomainError('Kendini çıkaramazsın, takımdan ayrılabilirsin.');
    if (!team.members.includes(target)) throw new DomainError('Bu oyuncu takımında değil.');
    if (inRosterOfOpenDuel(target)) throw new DomainError('Planlanmış bir düello varken oyuncu çıkarılamaz.');
    team.members = team.members.filter((m) => m !== target);
    pushChat(team.id, target, `${target} takımdan çıkarıldı.`, true);
    store.save();
    return view(username);
  }

  function transfer(username, target) {
    const team = mustOwner(username);
    if (target === username || !team.members.includes(target)) throw new DomainError('Kaptanlık yalnızca takımdaki başka bir oyuncuya devredilebilir.');
    team.owner = target;
    store.save();
    return view(username);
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
      // Düelloda oynayan herkes XP alır; kazanan taraf daha çok.
      for (const side of [d.a, d.b]) for (const name of side.roster) {
        if (!daily.pointsOn(d.day, name).played) continue;
        const result = winner === 'draw' ? 'draw' : winner === side.teamId ? 'win' : 'loss';
        require('./xp').grant(auth && auth.getUser(name), 'duel', { result }, now());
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
        joinMode: joinModeOf(team),
        description: team.description || '',
        free: MAX_SIZE - team.members.length,
        requests: team.owner === username ? pendingOf(team.id).filter((r) => r.type === 'request').map((r) => ({ id: r.id, message: r.message, createdAt: r.createdAt, ...playerInfo(r.username) })) : [],
        invites: team.owner === username ? pendingOf(team.id).filter((r) => r.type === 'invite').map((r) => ({ id: r.id, username: r.username })) : [],
        unreadChat: unreadChat(username, team),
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

  /** Bir takımın herkese açık özeti: sıralama, güncel form ve üyeler. */
  function summary(t, today) {
    const members = t.members.map((u) => {
      const info = playerInfo(u);
      const u2 = auth && auth.getUser(u);
      return { ...info, weeklyPoints: u2 ? normalizeUser(u2, new Date(now())).stats.weeklyPoints : 0, today: daily.pointsOn(today, u).points, owner: u === t.owner };
    });
    const league = leagueOf(t.elo);
    const games = t.wins + t.losses + t.draws;
    return {
      id: t.id, name: t.name, owner: t.owner, description: t.description || '', joinMode: joinModeOf(t), size: t.members.length, free: MAX_SIZE - t.members.length,
      elo: t.elo, league: league.name, leagueIcon: league.icon, wins: t.wins, losses: t.losses, draws: t.draws, games,
      winRate: games ? Math.round((t.wins / games) * 100) : 0,
      todayAvg: avg(members.map((m) => m.today)),
      weekAvg: avg(members.map((m) => m.weeklyPoints)),
      memberElo: avg(members.map((m) => m.elo || START_ELO)),
      bestStreak: members.reduce((m, x) => Math.max(m, x.streak || 0), 0),
      members,
    };
  }

  // ----- Takım sohbeti -----
  const chatOf = (teamId) => (store.data.teamChat[teamId] ||= []);
  function pushChat(teamId, user, text, system = false) {
    const log = chatOf(teamId);
    const id = (log.length ? log[log.length - 1].id : 0) + 1;
    log.push({ id, user, text, at: new Date(now()).toISOString(), system });
    if (log.length > CHAT_KEEP) log.splice(0, log.length - CHAT_KEEP);
    return id;
  }
  function chatSend(username, text) {
    const team = mustTeam(username);
    text = cleanText(text, CHAT_MAX_LEN);
    if (!text) throw new DomainError('Boş mesaj gönderilemez.');
    const log = chatOf(team.id);
    const last = [...log].reverse().find((m) => m.user === username && !m.system);
    if (last && new Date(now()) - new Date(last.at) < 1000) throw new DomainError('Biraz yavaş: mesajlar arasında en az 1 saniye bırak.');
    pushChat(team.id, username, text);
    store.data.chatRead[username] = log[log.length - 1].id;
    store.save();
    return chatList(username);
  }
  /** Sohbet geçmişi; çağırmak mesajları okundu sayar (markRead=false ile sayılmaz). */
  function chatList(username, markRead = true) {
    const team = mustTeam(username);
    const log = chatOf(team.id);
    if (markRead && log.length && store.data.chatRead[username] !== log[log.length - 1].id) {
      store.data.chatRead[username] = log[log.length - 1].id;
      store.save();
    }
    return { messages: log.slice(-50) };
  }
  function unreadChat(username, team) {
    const log = chatOf(team.id);
    const read = store.data.chatRead[username] || 0;
    return log.filter((m) => m.id > read && m.user !== username).length;
  }

  // ----- Bildirimler: bekleyen işler tek listede -----
  function notifications(username) {
    finalize();
    const items = [];
    const mine = myRequests(username);
    for (const i of mine.invites) items.push({ kind: 'invite', text: `${i.teamName} seni takımına davet etti.` });
    const team = teamOf(username);
    if (team) {
      const today = daily.istanbulDay();
      if (team.owner === username) {
        const reqs = pendingOf(team.id).filter((r) => r.type === 'request').length;
        if (reqs) items.push({ kind: 'request', text: `${reqs} katılma isteği onayını bekliyor.` });
        for (const d of store.data.duels) if (d.status === 'pending' && d.b.teamId === team.id) items.push({ kind: 'duel', text: `${d.a.name} takımı düello istiyor.` });
      }
      for (const d of store.data.duels) {
        if (d.status !== 'scheduled' || !(d.a.roster.includes(username) || d.b.roster.includes(username))) continue;
        if (d.day === today && !daily.pointsOn(d.day, username).played) items.push({ kind: 'play', text: 'Düello için bugünkü 10 soruyu henüz oynamadın!' });
      }
      const unread = unreadChat(username, team);
      if (unread) items.push({ kind: 'chat', text: `Takım sohbetinde ${unread} yeni mesaj var.` });
    }
    return { count: items.length, items };
  }

  /** Aynı büyüklükte, boşta ve ELO'su en yakın takıma otomatik düello isteği gönderir. */
  function findRival(username) {
    const mine = mustOwner(username);
    if (openDuelOf(mine.id)) throw new DomainError('Takımının zaten bekleyen ya da planlanmış bir düellosu var.');
    const recent = new Set(store.data.duels.filter((d) => d.a.teamId === mine.id || d.b.teamId === mine.id).slice(-3).flatMap((d) => [d.a.teamId, d.b.teamId]));
    const pool = Object.values(store.data.teams).filter((t) => t.id !== mine.id && t.members.length === mine.members.length && !openDuelOf(t.id));
    if (!pool.length) throw new DomainError(`${mine.members.length} kişilik, düelloya uygun başka takım şu an yok. Biraz sonra tekrar dene.`);
    pool.sort((x, y) => (recent.has(x.id) - recent.has(y.id)) || Math.abs(x.elo - mine.elo) - Math.abs(y.elo - mine.elo));
    const duel = challenge(username, pool[0].id);
    return { duel, rival: pool[0].name };
  }

  // Count each scheduled day once per clan, even if the finalizer ran after midnight.
  function weeklyCup(username) {
    const today = istanbulDay(now());
    const monday = addDays(today, -((new Date(today).getUTCDay() + 6) % 7));
    const mine = teamOf(username)?.id;
    function standings(start) {
      const end = addDays(start, 6);
      const rows = new Map();
      for (const duel of store.data.duels) {
        if (duel.status !== 'finished' || !duel.result || !duel.day || duel.day < start || duel.day > end || duel.day > today) continue;
        for (const side of [duel.a, duel.b]) {
          const id = side.teamId;
          const entry = rows.get(id) || { name: side.name, mine: id === mine, points: 0, wins: 0, days: new Set() };
          if (entry.days.has(duel.day)) continue;
          entry.days.add(duel.day);
          if (duel.result.winner === id) { entry.wins++; entry.points += 3; }
          else if (duel.result.winner === 'draw') entry.points++;
          rows.set(id, entry);
        }
      }
      const ordered = [...rows.values()].sort((a,b) => b.points - a.points || b.wins - a.wins || a.name.localeCompare(b.name, 'tr'));
      let rank = 1;
      return ordered.map(({days,...row}, i) => {
        if (i && (row.points !== ordered[i-1].points || row.wins !== ordered[i-1].wins)) rank = i+1;
        return { ...row, rank, played: days.size };
      });
    }
    const current = standings(monday);
    const previous = standings(addDays(monday,-7)).filter(row => row.rank === 1 && row.points);
    return { monday, sunday: addDays(monday,6), previous: previous.slice(0,3), championCount: previous.length,
      leaders: current.filter((row,i) => i < 10 || row.mine) };
  }

  function leaderboard() {
    const today = daily.istanbulDay();
    return Object.values(store.data.teams)
      .map((t) => summary(t, today))
      .map(({ members, ...rest }) => rest)
      .sort((a, b) => b.elo - a.elo || b.wins - a.wins || b.weekAvg - a.weekAvg)
      .slice(0, 50);
  }

  function profile(id) {
    const t = store.data.teams[String(id || '').toUpperCase()] || store.data.teams[id];
    if (!t) throw new DomainError('Takım bulunamadı.');
    const recent = store.data.duels
      .filter((d) => d.status === 'finished' && (d.a.teamId === t.id || d.b.teamId === t.id))
      .slice(-5).reverse().map(duelView);
    return { ...summary(t, daily.istanbulDay()), recent };
  }

  /** İki takımı yan yana kıyaslar; her ölçüt için kazananı işaretler. */
  function compare(idA, idB) {
    if (!idA || !idB || String(idA) === String(idB)) throw new DomainError('Karşılaştırmak için iki farklı takım seç.');
    const a = profile(idA);
    const b = profile(idB);
    const metrics = [
      ['elo', 'Takım ELO'], ['memberElo', 'Üye ELO ortalaması'], ['todayAvg', 'Bugünkü ortalama'], ['weekAvg', 'Haftalık ortalama'],
      ['wins', 'Galibiyet'], ['winRate', 'Galibiyet %'], ['bestStreak', 'En iyi seri'],
    ].map(([key, label]) => ({ key, label, a: a[key], b: b[key], winner: a[key] === b[key] ? null : a[key] > b[key] ? 'a' : 'b' }));
    const h2h = store.data.duels.filter((d) => d.status === 'finished' && [d.a.teamId, d.b.teamId].includes(a.id) && [d.a.teamId, d.b.teamId].includes(b.id));
    const headToHead = { a: 0, b: 0, draws: 0 };
    for (const d of h2h) {
      const w = d.result && d.result.winner;
      if (!w || w === 'draw') headToHead.draws++;
      else if (w === a.id) headToHead.a++;
      else headToHead.b++;
    }
    return { a: { id: a.id, name: a.name }, b: { id: b.id, name: b.name }, metrics, headToHead };
  }

  return { create, join, leave, directory, requestJoin, invite, myRequests, acceptRequest, declineRequest, cancelRequest, settings, kick, transfer, challenge, accept, decline, cancel, finalize, view, weeklyCup, leaderboard, profile, compare, chatSend, chatList, notifications, findRival };
}

module.exports = { createTeams, MAX_SIZE };
