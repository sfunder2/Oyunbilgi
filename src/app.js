'use strict';
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const { Store } = require('./store');
const { createAuth, AuthError } = require('./auth');
const platform = require('./platform');
const { Room, parseMode } = require('./game');

/**
 * Uygulamayı kurar. Testler için dataFile: null (yalnızca bellekte) ve kısa süreler verilebilir.
 */
function createApp({ dataFile = null, gameConfig = {} } = {}) {
  const store = new Store(dataFile);
  const auth = createAuth(store);
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server);

  const rooms = new Map(); // code -> Room
  const userRoom = new Map(); // username -> code

  app.disable('x-powered-by');
  app.use((req,res,next)=>{res.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin'});next();});
  app.use(express.json({limit:'16kb'}));
  const attempts = new Map();
  app.use(['/api/login','/api/register'],(req,res,next)=>{
    const now=Date.now(), k=req.ip, old=attempts.get(k);
    if(attempts.size>10000) for(const [ip,v] of attempts) if(v.until<=now)attempts.delete(ip);
    if(!old&&attempts.size>=10000)return res.status(429).json({error:'Daha sonra tekrar dene.'});
    const entry=old&&old.until>now?old:{count:0,until:now+60000};attempts.set(k,entry);
    if(++entry.count>15)return res.status(429).json({error:'Çok fazla giriş denemesi.'});next();
  });
  app.use(express.static(path.join(__dirname, '..', 'public')));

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
    res.json({ username: user.username, stats: user.stats });
  });
  app.get('/api/leaderboard', (req, res) => {
    const rows = Object.values(store.data.users)
      .map((u) => ({
        username: u.username,
        points: u.stats.points,
        matches: u.stats.matches,
        wins: u.stats.wins,
        accuracy: u.stats.answered ? Math.round((u.stats.correct / u.stats.answered) * 100) : 0,
      }))
      .filter((r) => r.matches > 0)
      .sort((a, b) => b.points - a.points || b.wins - a.wins)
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

  const protectedRoute = fn => (req,res) => {
    const u=auth.userFromToken(bearer(req)); if(!u)return res.status(401).json({error:'Oturum bulunamadı.'});
    try{res.json(fn(u,req));}catch(e){res.status(400).json({error:e.message});}
  };
  app.get('/api/arena',protectedRoute(u=>{
    const p=platform.profile(u);
    const ladder=Object.values(store.data.users).map(platform.profile).filter(x=>x.rankedMatches).sort((a,b)=>b.rating-a.rating).slice(0,50).map(({username,rating,rank})=>({username,rating,rank}));
    return {profile:p,coaching:platform.recommend(p),ladder,requests:(store.data.friendRequests||[]).filter(r=>r.to===u.username)};
  }));
  app.post('/api/arena/friends',protectedRoute((u,req)=>{
    const other=auth.getUser(String(req.body.username||''));
    if(!other)throw Error('Oyuncu bulunamadı.');
    if(platform.profile(u).friends.includes(other.username))throw Error('Zaten arkadaşsınız.');
    platform.friendRequest(store,u.username,other.username);return {ok:true};
  }));
  app.post('/api/arena/accept',protectedRoute((u,req)=>{platform.acceptFriend(store,u,req.body.id,auth.getUser);return {ok:true};}));

  // ---------- Maç sonu istatistikleri ----------
  function recordMatch(summary) {
    for (const team of summary.teams) {
      const won = summary.winner === team.id;
      for (const m of team.members) {
        const u = auth.getUser(m.username);
        if (!u) continue;
        u.stats.matches += 1;
        u.stats.points += m.points;
        u.stats.correct += m.correct;
        u.stats.answered += summary.totalQuestions;
        if (won) u.stats.wins += 1;
      }
    }
    platform.recordProgress(summary,auth.getUser);
    store.data.matches.push(summary);
    if (store.data.matches.length > 500) store.data.matches.splice(0, store.data.matches.length - 500);
    store.save();
  }

  // ---------- Gerçek zamanlı kısım ----------
  const publicRooms = () => [...rooms.values()].filter((r) => r.status === 'lobby' && !r.solo).map((r) => r.summary());
  const broadcastRooms = () => io.to('lobby').emit('rooms', publicRooms());
  const broadcastState = (room) => io.to(room.code).emit('room:state', room.state());

  function newCode() {
    let code;
    do code = crypto.randomBytes(3).toString('hex').toUpperCase();
    while (rooms.has(code));
    return code;
  }

  function closeRoom(room) {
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
    socket.join('lobby');
    socket.emit('rooms', publicRooms());

    // Oyun sırasında sayfa yenilendiyse odaya geri dön.
    const existing = rooms.get(userRoom.get(username));
    if (existing) enterRoom(existing);

    function enterRoom(room, team) {
      room.join(username, team);
      userRoom.set(username, room.code);
      socket.leave('lobby');
      socket.join(room.code);
      broadcastState(room);
      if (room.status === 'playing' && room.current) socket.emit('game:question', room.questionPayload());
      broadcastRooms();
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
          if(!auth.userFromToken(socket.handshake.auth.token)) throw new Error('Oturum bulunamadı.');
          reply({ ok: true, ...(fn(payload) || {}) });
        } catch (e) {
          reply({ ok: false, error: e.message });
        }
      });

    on('room:create', ({ mode, variant = 'classic' }) => {
      if (!parseMode(mode)) throw new Error('Geçersiz oyun modu.');
      leaveCurrent();
      const code = newCode();
      const room = new Room({
        code,
        mode,
        host: username,
        config: { ...platform.modeConfig(variant), ...gameConfig, variant: Object.hasOwn(platform.MODES,variant)?variant:'classic' },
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

    on('game:answer', ({ choice, questionId }) => {
      const room = rooms.get(userRoom.get(username));
      if (!room) throw new Error('Bir odada değilsin.');
      const result = room.answer(username, choice, questionId);
      if (!result) throw new Error('Cevap alınamadı.');
      return result;
    });

    socket.on('disconnect', () => {
      const room = rooms.get(userRoom.get(username));
      if (!room) return;
      // Bekleme odasındaysa çıkar; oyun sırasındaysa yerini koru ki geri dönebilsin.
      if (room.status === 'lobby') return leaveCurrent();
      const empty = room.leave(username);
      if (empty) closeRoom(room);
      else broadcastState(room);
    });
  });

  return { app, server, io, store, auth, rooms };
}

module.exports = { createApp };
