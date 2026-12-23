'use strict';
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const fs = require('fs');
const progress = require('./progress');
const expedition = require('./expedition');
const visual = require('./visual');
require('./questions').registerDynamic(visual.dynamic());
const { Server } = require('socket.io');
const platform=require('./platform');
const tournaments=require('./tournaments');
const { Store } = require('./store');
const { createAuth, AuthError } = require('./auth');
const { Room, parseMode, REACTIONS } = require('./game');
const { eloDelta, leagueOf, normalizeUser } = require('./ranking');
const { createDaily } = require('./daily');
const { createTeams } = require('./teams');
const { mountRoutes } = require('./routes');

/**
 * Uygulamayı kurar. Testler için dataFile: null (yalnızca bellekte) ve kısa süreler verilebilir.
 */
function createApp({ dataFile = null, gameConfig = {}, now = Date.now } = {}) {
  const store = new Store(dataFile);
  const auth = createAuth(store, now);
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server);

  const rooms = new Map(); // code -> Room
  const userRoom = new Map(); // username -> code
  const liveSockets = new Map(); // username -> açık soket sayısı (sayfa yenileme / yeniden bağlanma)
  // Oyun sırasında herkesin bağlantısı koparsa oda hemen kapanmaz; bu süre içinde dönen oyuncu devam eder.
  const reconnectGraceMs = gameConfig.reconnectGraceMs ?? 120000;

  app.disable('x-powered-by');
  app.use((req,res,next)=>{res.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin'});next();});
  app.use(express.json({limit:'16kb'}));
  app.get('/api/version',(req,res)=>{res.set('Cache-Control','no-store').json({release:'arena-9.2',commit:process.env.RENDER_GIT_COMMIT||null});});
  const daily = createDaily({ store, auth, now });
  const teams = createTeams({ store, daily, auth, now });
  mountRoutes(app, { auth, daily, teams, store });
  // Biten düelloları dakikada bir sonuçlandır (gün sonu geçişi).
  const finalizer = setInterval(() => teams.finalize(), 60000);
  finalizer.unref();
  server.on('close', () => clearInterval(finalizer));
  // Ana sayfa: Google Search Console doğrulama etiketi ortam değişkeninden eklenir.
  const publicDir = path.join(__dirname, '..', 'public');
  const gscMeta = process.env.GOOGLE_SITE_VERIFICATION
    ? `<meta name="google-site-verification" content="${String(process.env.GOOGLE_SITE_VERIFICATION).replace(/[^\w-]/g, '')}">`
    : '';
  const sendIndex = (req, res) => {
    const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8').replace('<!--GSC-->', gscMeta);
    res.set('Cache-Control', 'no-cache').type('html').send(html);
  };
  app.get(['/', '/index.html'], sendIndex);
  // Dosya ile doğrulama: GOOGLE_SITE_VERIFICATION_FILE=google1234abcd.html
  const gscFile = String(process.env.GOOGLE_SITE_VERIFICATION_FILE || '').replace(/[^\w.-]/g, '');
  if (/^google[\w]+\.html$/.test(gscFile)) app.get(`/${gscFile}`, (req, res) => res.type('html').send(`google-site-verification: ${gscFile}`));
  // Unity WebGL derlemesi (public/unity/...): .br ve .gz dosyaları sıkıştırılmış olarak gönderilir,
  // tarayıcı Content-Encoding başlığına bakarak açar. Dosya adları sürümsüz olduğu için her açılışta doğrulanır.
  app.use('/unity', (req, res, next) => {
    const m = /\.(br|gz)$/.exec(req.path);
    if (m) {
      res.set('Content-Encoding', m[1] === 'br' ? 'br' : 'gzip');
      res.set('Vary', 'Accept-Encoding');
      const base = req.path.slice(0, -m[0].length);
      res.type(base.endsWith('.wasm') ? 'application/wasm' : base.endsWith('.js') ? 'application/javascript' : 'application/octet-stream');
    }
    res.set('Cache-Control', 'no-cache');
    next();
  });
  app.use(express.static(path.join(__dirname, '..', 'public'),{setHeaders(res,file){if(/\.(html|js|mjs|css)$/.test(file))res.set('Cache-Control','no-cache');}}));

  const handle = (fn) => (req, res) => {
    try {
      res.json(fn(req));
    } catch (e) {
      if (e instanceof AuthError) return res.status(400).json({ error: e.message });
      console.error(e);
      res.status(500).json({ error: 'Beklenmeyen bir hata oluştu.' });
    }
  };

  const bearer = (req) => (req.get('authorization') || '').replace(/^Bearer\s+/i, '');

  app.post('/api/register', handle((req) => auth.register(req.body.username, req.body.password)));
  app.post('/api/login', handle((req) => auth.login(req.body.username, req.body.password)));
  app.post('/api/logout', handle((req) => (auth.logout(bearer(req)), { ok: true })));
  app.get('/api/me', (req, res) => {
    const user = auth.userFromToken(bearer(req));
    if (!user) return res.status(401).json({ error: 'Oturum bulunamadı.' });
    const league = leagueOf(user.stats.elo);
    // İlk açılış her gün küçük bir giriş ödülü verir (günde bir kez).
    const xpGrant = require('./xp').grant(user, 'daily_login', {}, now());
    if (xpGrant) store.save();
    res.json({ username: user.username, stats: user.stats, league: league.name, leagueIcon: league.icon, xpGrant });
  });
  app.get('/api/profile', (req, res) => {
    const user = auth.userFromToken(bearer(req));
    if (!user) return res.status(401).json({ error: 'Oturum bulunamadı.' });
    res.json({ ...progress.profile(user, platform.profile(user)), expedition: expedition.equipped(user.expedition) });
  });
  // period: all (varsayılan, toplam puan) | weekly (bu haftanın puanı) | elo (lig sıralaması)
  app.get('/api/leaderboard', (req, res) => {
    const period = ['weekly', 'elo'].includes(req.query.period) ? req.query.period : 'all';
    const rows = Object.values(store.data.users)
      .map((u) => {
        const s = normalizeUser(u, new Date(now())).stats;
        const league = leagueOf(s.elo);
        return {
          username: u.username,
          points: s.points,
          weeklyPoints: s.weeklyPoints,
          elo: s.elo,
          league: league.name,
          leagueIcon: league.icon,
          matches: s.matches,
          wins: s.wins,
          accuracy: s.answered ? Math.round((s.correct / s.answered) * 100) : 0,
        };
      })
      .filter((r) => (r.matches > 0 || r.points > 0) && (period !== 'weekly' || r.weeklyPoints > 0))
      .sort((a, b) =>
        period === 'weekly' ? b.weeklyPoints - a.weeklyPoints || b.points - a.points
        : period === 'elo' ? b.elo - a.elo || b.points - a.points
        : b.points - a.points || b.wins - a.wins)
      .slice(0, 50);
    res.json(rows);
  });
  app.get('/api/history', (req, res) => {
    const user = auth.userFromToken(bearer(req));
    if (!user) return res.status(401).json({ error: 'Oturum bulunamadı.' });
    const mine = store.data.matches
      .filter((m) => m.teams.some((t) => t.members.some((x) => x.username === user.username)))
      .slice(-20)
      .reverse();
    res.json(mine);
  });

  const arenaRoute=fn=>(req,res)=>{const u=auth.userFromToken(bearer(req));if(!u)return res.status(401).json({error:'Oturum bulunamadı.'});try{res.json(fn(u,req));}catch(e){res.status(400).json({error:e.message});}};
  app.get('/api/campaign', arenaRoute(user => require('./campaign').snapshot(user)));
  app.get('/api/teams/weekly-cup', arenaRoute(user => teams.weeklyCup(user.username)));
  app.get('/api/shop', arenaRoute(user => require('./shop').snapshot(user)));
  app.post('/api/shop/buy', arenaRoute((user, req) => require('./shop').buy(store, user, String(req.body?.id || ''))));
  app.post('/api/shop/equip', arenaRoute((user, req) => require('./shop').equip(store, user, String(req.body?.slot || ''), req.body?.id === null ? null : String(req.body?.id || ''))));
  app.post('/api/shop/chest', arenaRoute(user => { const out = require('./shop').openChest(store, user); const xpGrant = require('./xp').grant(user, 'chest', {}, now()); if (xpGrant) store.save(); return { ...out, xpGrant }; }));
  app.get('/api/hero', arenaRoute(user => require('./hero').sheet(user)));
  app.post('/api/hero', arenaRoute((user, req) => { const out = require('./hero').save(store, user, req.body || {}); const xpGrant = out.class ? require('./xp').grant(user, 'hero_class', { key: 'first' }, now()) : null; if (xpGrant) store.save(); return { ...out, xpGrant }; }));
  app.get('/api/expedition', arenaRoute(user => expedition.snapshot(store, user)));
  app.post('/api/expedition', arenaRoute((user, req) => expedition.save(store, user, req.body?.equipped)));
  app.get('/api/arena',arenaRoute(u=>{const p=platform.profile(u);return {profile:p,coaching:platform.recommend(p),requests:(store.data.friendRequests||[]).filter(r=>r.to===u.username)};}));
  app.post('/api/arena/friends',arenaRoute((u,req)=>{const other=auth.getUser(String(req.body.username||''));if(!other)throw Error('Oyuncu bulunamadı.');if(platform.profile(u).friends.includes(other.username))throw Error('Zaten arkadaşsınız.');platform.friendRequest(store,u.username,other.username);return {ok:true};}));
  app.post('/api/arena/accept',arenaRoute((u,req)=>({ok:true,xpGrant:platform.acceptFriend(store,u,req.body.id,auth.getUser)})));
  app.get('/api/xp', arenaRoute(user => require('./xp').today(user, now())));
  app.post('/api/xp/rpg', arenaRoute((user, req) => { const xpGrant = require('./xp').rpg(user, req.body || {}, now()); if (xpGrant) store.save(); return { xpGrant }; }));
  // Gölge Avcısı (3D RPG): soru sunucudan gelir, cevap sunucuda kontrol edilir; giriş varsa doğru cevap XP verir.
  app.get('/api/avci/soru', (req, res) => res.json(require('./avci').ask(String(req.query.tema || 'genel'), now())));
  app.post('/api/avci/cevap', (req, res) => {
    try {
      const out = require('./avci').check(req.body?.id, req.body?.choice, now());
      const u = auth.userFromToken(bearer(req));
      const xpGrant = u && out.correct ? require('./xp').grant(u, 'avci_answer', {}, now()) : null;
      if (xpGrant) store.save();
      res.json({ ...out, xpGrant });
    } catch (e) { res.status(400).json({ error: e.message }); }
  });
  // Gölge Avcısı yetenek ağacı: puanlar hesap seviyesinden, kurallar src/avci-skills.js içinde.
  // Giriş yapmayan oyuncu ağacı 1. seviyede salt okunur görür; harcamak için oturum gerekir.
  app.get('/api/avci/yetenek', (req, res) => {
    const u = auth.userFromToken(bearer(req));
    try { res.json({ ...require('./avci-skills').snapshot(u || { avci: {} }, req.query.sinif === undefined ? undefined : String(req.query.sinif)), guest: !u }); }
    catch (e) { res.status(400).json({ error: e.message }); }
  });
  app.post('/api/avci/yetenek', arenaRoute((user, req) => require('./avci-skills').act(store, user, req.body || {})));
  app.post('/api/xp/avci', arenaRoute((user, req) => { const xpGrant = require('./xp').avci(user, req.body || {}, now()); if (xpGrant) store.save(); return { xpGrant }; }));
  // Gölge Avcısı kalıcı envanter: ganimet yalnızca sunucunun açtığı koşunun sonunda, sunucuda atılır.
  const inv = require('./avci-inventory');
  app.get('/api/avci/envanter', arenaRoute(user => inv.snapshot(user)));
  app.post('/api/avci/kusan', arenaRoute((user, req) => inv.equip(store, user, { uid: req.body?.uid === null ? null : req.body?.uid === undefined ? undefined : String(req.body.uid), slot: String(req.body?.slot || '') })));
  app.post('/api/avci/sat', arenaRoute((user, req) => inv.sell(store, user, String(req.body?.uid || ''))));
  app.post('/api/avci/kosu/basla', arenaRoute((user, req) => inv.startRun(store, user, String(req.body?.mode || 'forge'), now())));
  app.post('/api/avci/kosu/bitir', arenaRoute((user, req) => inv.finishRun(store, user, req.body || {}, now())));
  app.get('/api/personalization',arenaRoute(u=>require('./personalization').snapshot(store,u,now())));
  app.post('/api/personalization',arenaRoute((u,req)=>require('./personalization').save(store,u,req.body,now())));
  app.get('/api/season',arenaRoute(u=>require('./season').snapshot(store,u.username,now())));
  app.get('/api/radar/topics',(req,res)=>{const t=require('./radar-topics'),bank=require('./questions').BANK;res.json(Object.entries(t.TOPICS).map(([id,title])=>({id,title,questions:t.matching(bank,id).length})).filter(x=>x.questions>=3));});
  app.get('/api/tournaments',arenaRoute(()=>tournaments.list(store).slice(-100)));
  app.post('/api/tournaments',arenaRoute((u,req)=>tournaments.create(store,u.username,req.body.name,Number(req.body.size))));
  app.post('/api/tournaments/join',arenaRoute((u,req)=>tournaments.join(store,req.body.id,u.username)));
  // ---------- Maç sonu istatistikleri ----------
  function recordMatch(summary) {
    // ELO yalnızca iki takımlı maçlarda değişir (tek başına mod antrenmandır).
    // Asimetrik özel odalar eğlence maçıdır: istatistik ve ödül işlenir, ELO değişmez.
    let delta = null;
    if (summary.mode !== 'royale' && !summary.asymmetric && summary.teams.length === 2) {
      const [ta, tb] = summary.teams;
      const rating = (t) => t.members.map((m) => (auth.getUser(m.username) || { stats: { elo: 1000 } }).stats.elo);
      const scoreA = summary.winner === 'draw' ? 0.5 : summary.winner === ta.id ? 1 : 0;
      delta = eloDelta(rating(ta), rating(tb), scoreA);
    }
    for (const [i, team] of summary.teams.entries()) {
      const won = summary.winner === team.id;
      for (const m of team.members) {
        const u = auth.getUser(m.username);
        if (!u) continue;
        const expeditionUpdate = expedition.record(store, u, summary);
        if (expeditionUpdate) m.expedition = expeditionUpdate;
        const before = u.stats.elo;
        u.stats.matches += 1;
        u.stats.points += m.points;
        u.stats.weeklyPoints += m.points;
        u.stats.correct += m.correct;
        u.stats.answered += summary.mode==='royale' ? Object.values(m.categories||{}).reduce((n,c)=>n+c.total,0) : summary.totalQuestions;
        if (won) u.stats.wins += 1;
        if (summary.winner !== null) {
          u.stats.winStreak = won ? (u.stats.winStreak || 0) + 1 : 0;
          u.stats.bestWinStreak = Math.max(u.stats.bestWinStreak || 0, u.stats.winStreak);
        }
        if (delta) u.stats.elo = Math.max(0, before + (i === 0 ? delta.a : delta.b));
        if (delta) {
          const h = (u.stats.eloHistory ||= []);
          h.push({ t: new Date(now()).toISOString(), elo: u.stats.elo });
          if (h.length > 30) h.splice(0, h.length - 30);
        }
        m.elo = { before, after: u.stats.elo, league: leagueOf(u.stats.elo).name };
        if (summary.campaign) m.campaign = require('./campaign').record(u, summary, m);
        m.reward = require('./shop').award(u, { correct: m.correct, won, bossDefeated: summary.bossDefeated === true, variant: summary.variant }, now());
      }
    }
    platform.recordProgress(summary,auth.getUser,now());
    require('./season').record(store,summary,now());
    store.data.matches.push(summary);
    if (store.data.matches.length > 500) store.data.matches.splice(0, store.data.matches.length - 500);
    store.save();
  }

  // ---------- Gerçek zamanlı kısım ----------
  const publicRooms = () => [...rooms.values()].filter((r) => r.status === 'lobby' && !r.solo && !r.tournament).map((r) => r.summary());
  const broadcastRooms = () => io.to('lobby').emit('rooms', publicRooms());
  const broadcastState = (room) => io.to(room.code).emit('room:state', room.state());

  function newCode() {
    let code;
    do code = crypto.randomBytes(3).toString('hex').toUpperCase();
    while (rooms.has(code));
    return code;
  }

  function closeRoom(room) {
    clearTimeout(room.autoStartTimer);
    clearTimeout(room.abandonTimer);
    room.stop();
    rooms.delete(room.code);
    for (const [u, c] of userRoom) if (c === room.code) userRoom.delete(u);
  }

  io.use((socket, next) => {
    const user = auth.userFromToken(socket.handshake.auth && socket.handshake.auth.token);
    if (!user) return next(new Error('Oturum açman gerekiyor.'));
    socket.data.username = user.username;
    next();
  });

  io.on('connection', (socket) => {
    const username = socket.data.username;
    liveSockets.set(username, (liveSockets.get(username) || 0) + 1);
    socket.join('lobby');
    socket.emit('rooms', publicRooms());

    // Oyun sırasında sayfa yenilendiyse odaya geri dön.
    const existing = rooms.get(userRoom.get(username));
    if (existing) enterRoom(existing);

    // Hızlı eşleşme odası dolduysa kısa bir geri sayımdan sonra oyunu başlat.
    function maybeAutoStart(room) {
      if (!room.quick || !room.full || room.status !== 'lobby' || room.autoStartTimer) return;
      const ms = room.config.quickStartMs;
      io.to(room.code).emit('room:countdown', { ms });
      room.autoStartTimer = setTimeout(() => {
        room.autoStartTimer = null;
        if (rooms.get(room.code) === room && room.status === 'lobby' && room.full) {
          room.start(room.host);
          broadcastState(room);
          broadcastRooms();
        }
      }, ms);
    }

    function enterRoom(room, team) {
      if(room.tournament && !room.tournament.players.includes(username))throw Error('Bu turnuva odası özel.');
      room.join(username, team);
      const user = auth.getUser(username);
      const card = require('./personalization').playerCard(user);
      room.players.get(username).card = { ...card, expedition: expedition.equipped(user.expedition), hero: require('./hero').card(user), cosmetics: require('./shop').equipped(user) };
      userRoom.set(username, room.code);
      socket.leave('lobby');
      socket.join(room.code);
      socket.emit('chat:history', room.chat);
      broadcastState(room);
      if (room.status === 'playing' && room.current) {
        socket.emit('game:question', room.questionPayload());
        const me = room.players.get(username);
        socket.emit('game:jokers', { jokers: me.jokers, hidden: room.current.hidden.get(username) || [], skills: me.skills || {}, armed: Object.keys(me.armed || {}) });
      }
      broadcastRooms();
      maybeAutoStart(room);
    }

    function leaveCurrent() {
      const room = rooms.get(userRoom.get(username));
      if (!room) return;
      userRoom.delete(username);
      socket.leave(room.code);
      socket.join('lobby');
      const empty = room.leave(username);
      if (empty) closeRoom(room);
      else broadcastState(room);
      broadcastRooms();
    }

    const on = (event, fn) =>
      socket.on(event, (payload = {}, ack) => {
        const reply = typeof ack === 'function' ? ack : () => {};
        try {
          if(!auth.userFromToken(socket.handshake.auth.token))throw Error('Oturum bulunamadı.');
          reply({ ok: true, ...(fn(payload) || {}) });
        } catch (e) {
          reply({ ok: false, error: e.message });
        }
      });

    on('room:create', ({ mode, variant='classic', topic=null, bossId='flame', campaign=null }) => {
      // Macera bölümü: ayarlar sunucuda, oyuncunun ilerlemesine göre belirlenir.
      let stage = null;
      if (campaign !== null) {
        if (mode !== 'solo' || typeof campaign !== 'object') throw Error('Macera tek oyunculu oynanır.');
        stage = require('./campaign').stageConfig(auth.getUser(username), campaign.realm, campaign.stage);
        variant = stage.variant;
        bossId = stage.bossId || 'flame';
      } else if (variant === 'campaign') throw Error('Macera bölümünü haritadan seç.');
      if (!parseMode(mode)) throw new Error('Geçersiz oyun modu.');
      if(mode==='royale')variant='royale';
      else if(variant==='royale')throw Error('Battle Royale için bireysel arena oluştur.');
      if(variant==='boss' && mode!=='solo')throw Error('Boss Rush tek oyunculu başlar.');
      if (variant === 'boss' && (typeof bossId !== 'string' || !Object.hasOwn(require('./arena-progression').BOSSES, bossId))) throw Error('Geçersiz boss.');
      if(topic!==null && (mode!=='solo'||variant!=='classic'||require('./radar-topics').matching(require('./questions').BANK,topic).length<3))throw Error('Geçersiz oyun konusu.');
      leaveCurrent();
      const code = newCode();
      const room = new Room({
        code,
        mode,
        host: username,
        config: {...platform.modeConfig(variant),...gameConfig,variant:Object.hasOwn(platform.MODES,variant)?variant:'classic',topic,bossId,...(stage||{})},
        emit: (event, data) => io.to(code).emit(event, data),
        onFinish: (summary) => {
          recordMatch(summary);
          // Bitmiş odayı kapat; oyuncular sonuç ekranından lobiye döner.
          for (const [u, c] of userRoom) if (c === code) userRoom.delete(u);
          rooms.delete(code);
        },
      });
      rooms.set(code, room);
      enterRoom(room);
      if (room.solo) room.start(username);
      return { code };
    });

    on('tournament:play',({id})=>{
      const m=tournaments.activeMatch(store,id,username);
      let room=[...rooms.values()].find(r=>r.tournament?.id===id&&r.tournament.matchId===m.id);
      if(room && userRoom.get(username)===room.code)return {code:room.code};
      leaveCurrent();
      if(!room){const code=newCode();room=new Room({code,mode:1,host:username,quick:true,config:gameConfig,emit:(event,data)=>io.to(code).emit(event,data),onFinish:summary=>{recordMatch(summary);tournaments.record(store,id,m.id,summary);closeRoom(room);}});room.tournament={id,matchId:m.id,players:m.players};rooms.set(code,room);}
      enterRoom(room);return {code:room.code};
    });
    on('room:quick', ({ mode, variant='classic' }) => {
      if(!['classic','sprint','marathon','conquest','media'].includes(variant))throw Error('Bu mod özel oda gerektirir.');
      const parsed = parseMode(mode);
      if (!parsed) throw new Error('Geçersiz oyun modu.');
      if (parsed.solo || parsed.royale || parsed.custom) throw new Error('Bu mod için özel oda oluştur.');
      leaveCurrent();
      // Aynı moddaki bekleyen hızlı eşleşme odaları arasında en dolu olanı seç; takımlar zaten dengeli dolar.
      const candidates = [...rooms.values()]
        .filter((r) => r.quick && !r.tournament && r.status === 'lobby' && r.mode === parsed.teamSize && (r.config.variant||'classic')===variant && !r.full)
        .sort((a, b) => b.players.size - a.players.size);
      let room = candidates[0];
      if (!room) {
        const code = newCode();
        room = new Room({
          code,
          mode: parsed.teamSize,
          host: username,
          quick: true,
          config: {...platform.modeConfig(variant),...gameConfig,variant},
          emit: (event, data) => io.to(code).emit(event, data),
          onFinish: (summary) => {
            recordMatch(summary);
            for (const [u, c] of userRoom) if (c === code) userRoom.delete(u);
            rooms.delete(code);
          },
        });
        rooms.set(code, room);
      }
      enterRoom(room);
      return { code: room.code, created: room.players.size === 1 };
    });

    on('room:join', ({ code, team }) => {
      const room = rooms.get(String(code || '').trim().toUpperCase());
      if (!room) throw new Error('Oda bulunamadı.');
      if (userRoom.get(username) !== room.code) leaveCurrent();
      enterRoom(room, team);
      return { code: room.code };
    });

    on('room:team', ({ team }) => {
      const room = rooms.get(userRoom.get(username));
      if (!room) throw new Error('Bir odada değilsin.');
      if (room.switchTeam(username, team)) broadcastState(room);
    });

    on('room:start', () => {
      const room = rooms.get(userRoom.get(username));
      if (!room) throw new Error('Bir odada değilsin.');
      room.start(username);
      broadcastState(room);
      broadcastRooms();
    });

    on('room:leave', () => leaveCurrent());

    // Sohbet ve emoji tepkileri: kısa, hız sınırlı, yalnızca aynı odadakilere gider.
    let lastChatAt = 0;
    let lastReactAt = 0;
    on('chat:send', ({ text }) => {
      const room = rooms.get(userRoom.get(username));
      if (!room) throw new Error('Bir odada değilsin.');
      const clean = String(text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200);
      if (!clean) throw new Error('Boş mesaj gönderilemez.');
      if (Date.now() - lastChatAt < 700) throw new Error('Çok hızlı yazıyorsun.');
      lastChatAt = Date.now();
      const msg = { username, text: clean, at: Date.now() };
      room.chat.push(msg);
      if (room.chat.length > 50) room.chat.shift();
      io.to(room.code).emit('chat:message', msg);
    });

    on('emoji:send', ({ emoji }) => {
      const room = rooms.get(userRoom.get(username));
      if (!room) throw new Error('Bir odada değilsin.');
      if (!REACTIONS.includes(emoji)) throw new Error('Geçersiz emoji.');
      if (Date.now() - lastReactAt < 400) throw new Error('Çok hızlı gönderiyorsun.');
      lastReactAt = Date.now();
      io.to(room.code).emit('emoji:reaction', { username, emoji });
    });

    on('game:skill', ({ type }) => {
      const room = rooms.get(userRoom.get(username));
      if (!room) throw new Error('Bir odada değilsin.');
      return room.useSkill(username, type);
    });

    on('game:joker', ({ type }) => {
      const room = rooms.get(userRoom.get(username));
      if (!room) throw new Error('Bir odada değilsin.');
      return room.useJoker(username, type);
    });

    on('game:conquest:select', ({id,questionId}) => {
      const room=rooms.get(userRoom.get(username));
      if(!room)throw Error('Bir odada değilsin.');
      return room.chooseTerritory(username,id,questionId);
    });
    on('game:answer', ({ choice,questionId }) => {
      const room = rooms.get(userRoom.get(username));
      if (!room) throw new Error('Bir odada değilsin.');
      const result = room.answer(username, choice,questionId);
      if (!result) throw new Error('Cevap alınamadı.');
      return { accepted:true };
    });

    socket.on('disconnect', () => {
      const left = (liveSockets.get(username) || 1) - 1;
      if (left > 0) liveSockets.set(username, left);
      else liveSockets.delete(username);
      // Aynı oyuncunun başka açık soketi varsa (sayfa yenilendi, yeni bağlantı önce geldi) odaya dokunma.
      if (left > 0) return;
      const room = rooms.get(userRoom.get(username));
      if (!room) return;
      // Bekleme odasındaysa çıkar; oyun sırasındaysa yerini koru ki geri dönebilsin.
      if (room.status === 'lobby') return leaveCurrent();
      if (!room.disconnect(username)) return broadcastState(room);
      // Kimse bağlı değil (tek oyunculu modda telefon arka plana alındı, ağ değişti...): odayı
      // hemen kapatma, oyuncu geri dönmezse bekleme süresi sonunda kapat.
      clearTimeout(room.abandonTimer);
      room.abandonTimer = setTimeout(() => {
        room.abandonTimer = null;
        if (rooms.get(room.code) === room && ![...room.players.values()].some((p) => p.connected)) {
          room.stop();
          closeRoom(room);
        }
      }, reconnectGraceMs);
      room.abandonTimer.unref?.();
    });
  });

  return { app, server, io, store, auth, rooms, daily, teams };
}

module.exports = { createApp };
