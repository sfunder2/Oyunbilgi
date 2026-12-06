'use strict';
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const state = {
    token: localStorage.getItem('oyunbilgi.token'),
    username: null,
    socket: null,
    room: null,
    answeredBy: new Set(),
    myChoice: null,
    timerRaf: null,
  };

  // ---------- Yardımcılar ----------
  function show(view) {
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('hidden', v.id !== `view-${view}`));
  }

  async function api(path, body) {
    const res = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'İstek başarısız.');
    return data;
  }

  function emit(event, payload = {}) {
    return new Promise((resolve, reject) => {
      state.socket.emit(event, payload, (res) => (res && res.ok ? resolve(res) : reject(new Error((res && res.error) || 'Hata'))));
    });
  }

  const modeText = (mode) => (mode === 'solo' ? 'Tek Başına' : `${mode}vs${mode}`);

  // ---------- Giriş ----------
  let authMode = 'login';
  document.querySelectorAll('.tab').forEach((t) =>
    t.addEventListener('click', () => {
      authMode = t.dataset.tab;
      document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === t));
      $('#authSubmit').textContent = authMode === 'login' ? 'Giriş yap' : 'Kayıt ol';
      $('#authError').textContent = '';
    })
  );

  $('#authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      const res = await api(`/api/${authMode}`, { username: f.get('username'), password: f.get('password') });
      state.token = res.token;
      localStorage.setItem('oyunbilgi.token', res.token);
      e.target.reset();
      await boot();
    } catch (err) {
      $('#authError').textContent = err.message;
    }
  });

  $('#logoutBtn').addEventListener('click', async () => {
    try { await api('/api/logout', {}); } catch (_) { /* yine de çık */ }
    localStorage.removeItem('oyunbilgi.token');
    state.token = null;
    if (state.socket) state.socket.disconnect();
    $('#userbox').classList.add('hidden');
    show('auth');
  });

  // ---------- Arena ----------
  async function refreshArena(){
    try{
      const a=await api('/api/arena'),p=a.profile;
      $('#arenaProfile').innerHTML='<div class="arena-rank">'+esc(p.rank)+' · '+p.rating+' Elo</div><p>Seviye '+p.level+' · '+p.xp+' XP</p><progress max="500" value="'+(p.xp%500)+'"></progress><p>'+p.badges.map(esc).join(' · ')+'</p>';
      $('#arenaCoach').innerHTML=a.coaching.length?a.coaching.map(c=>'<p>'+esc(c.category)+' · %'+c.accuracy+'</p>').join(''):'İlk maçından sonra öneriler burada.';
      $('#arenaFriends').textContent=p.friends.join(', ')||'Henüz arkadaşın yok.';
      $('#arenaRequests').replaceChildren(...a.requests.map(r=>{const b=document.createElement('button');b.textContent=r.from+' · Kabul et';b.onclick=async()=>{try{await api('/api/arena/accept',{id:r.id});await refreshArena();}catch(e){$('#arenaStatus').textContent=e.message;}};return b;}));
      $('#arenaLadder').innerHTML=a.ladder.map((r,i)=>'<p>'+(i+1)+'. '+esc(r.username)+' · '+esc(r.rank)+' · '+r.rating+'</p>').join('')||'Henüz dereceli maç yok.';
    }catch(e){$('#arenaStatus').textContent=e.message;}
  }
  $('#friendForm').addEventListener('submit',async e=>{e.preventDefault();try{await api('/api/arena/friends',{username:new FormData(e.target).get('username')});$('#arenaStatus').textContent='İstek gönderildi.';e.target.reset();}catch(err){$('#arenaStatus').textContent=err.message;}});
  if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});

  // ---------- Lobi ----------
  async function refreshLobby() {
    refreshArena();
    try {
      const [me, board, history] = await Promise.all([api('/api/me'), api('/api/leaderboard'), api('/api/history')]);
      const s = me.stats;
      $('#myStats').innerHTML = `
        <div><b>${s.points}</b>Puan</div>
        <div><b>${s.matches}</b>Maç</div>
        <div><b>${s.wins}</b>Galibiyet</div>
        <div><b>${s.answered ? Math.round((s.correct / s.answered) * 100) : 0}%</b>İsabet</div>`;
      $('#leaderboard').innerHTML = board.length
        ? board.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.username)}</td><td>${r.points}</td><td>${r.matches}</td><td>${r.wins}</td><td>${r.accuracy}%</td></tr>`).join('')
        : '<tr><td colspan="6" class="muted">Henüz maç oynanmadı.</td></tr>';
      $('#history').innerHTML = history.length
        ? history.map((m) => {
            const mine = m.teams.find((t) => t.members.some((x) => x.username === state.username));
            const me = mine.members.find((x) => x.username === state.username);
            const outcome = m.winner === null ? 'Antrenman' : m.winner === 'draw' ? 'Berabere' : m.winner === mine.id ? 'Kazandın' : 'Kaybettin';
            return `<li><span>${modeText(m.mode)} · ${outcome}</span><span class="muted">${me.points} puan · ${new Date(m.finishedAt).toLocaleString('tr-TR')}</span></li>`;
          }).join('')
        : '<li class="muted">Henüz maçın yok.</li>';
    } catch (err) {
      if (/Oturum/.test(err.message)) return $('#logoutBtn').click();
    }
  }

  function renderRooms(rooms) {
    $('#roomList').innerHTML = rooms.length
      ? rooms.map((r) => `<li><span><b>${esc(r.modeLabel)}</b> · ${esc(r.host)} <span class="muted">(${r.players}/${r.capacity})</span></span>
          <button class="small" data-join="${esc(r.code)}" ${r.players >= r.capacity ? 'disabled' : ''}>Katıl</button></li>`).join('')
      : '<li class="muted">Açık oda yok. Yeni bir tane kur!</li>';
  }

  $('#roomList').addEventListener('click', (e) => {
    const code = e.target.dataset.join;
    if (code) joinRoom(code);
  });

  document.querySelectorAll('.mode').forEach((b) =>
    b.addEventListener('click', async () => {
      $('#lobbyError').textContent = '';
      try { await emit('room:create', { mode: b.dataset.mode, variant: $('#variant').value }); } catch (err) { $('#lobbyError').textContent = err.message; }
    })
  );

  $('#joinForm').addEventListener('submit', (e) => {
    e.preventDefault();
    joinRoom(new FormData(e.target).get('code'));
    e.target.reset();
  });

  async function joinRoom(code) {
    $('#lobbyError').textContent = '';
    try { await emit('room:join', { code }); } catch (err) { $('#lobbyError').textContent = err.message; }
  }

  // ---------- Bekleme odası ----------
  function renderRoom(room) {
    state.room = room;
    if (room.status !== 'lobby') return;
    show('room');
    $('#roomMode').textContent = room.modeLabel;
    $('#roomCode').textContent = room.code;
    $('#teams').innerHTML = room.teams.map((t) => {
      const empty = Math.max(0, room.teamSize - t.members.length);
      return `<div class="team ${t.id}" data-team="${t.id}">
        <h3>${esc(t.name)} <span class="muted">(${t.members.length}/${room.teamSize})</span></h3>
        <ul>${t.members.map((m) => `<li>${esc(m.username)}${m.username === room.host ? ' 👑' : ''}${m.username === state.username ? ' (sen)' : ''}</li>`).join('')}
        ${'<li class="slot">boş yer</li>'.repeat(empty)}</ul></div>`;
    }).join('');
    const isHost = room.host === state.username;
    $('#startBtn').classList.toggle('hidden', !isHost);
    $('#startBtn').disabled = !room.canStart;
    $('#startHint').textContent = isHost
      ? room.canStart ? 'Hazır olduğunuzda başlatabilirsin. Takımlar eksik olsa da puan ortalaması sayesinde maç adil kalır.' : 'Başlatmak için her takımda en az bir oyuncu olmalı.'
      : 'Oda sahibinin oyunu başlatması bekleniyor…';
  }

  $('#teams').addEventListener('click', async (e) => {
    const el = e.target.closest('[data-team]');
    if (!el) return;
    try { await emit('room:team', { team: el.dataset.team }); } catch (err) { $('#roomError').textContent = err.message; }
  });
  $('#startBtn').addEventListener('click', async () => {
    try { await emit('room:start'); } catch (err) { $('#roomError').textContent = err.message; }
  });
  $('#leaveBtn').addEventListener('click', async () => {
    await emit('room:leave').catch(() => {});
    state.room = null;
    show('lobby');
    refreshLobby();
  });

  // ---------- Oyun ----------
  function renderScores(el, teams, { showAnswered = false } = {}) {
    el.innerHTML = teams.map((t) => `<div class="score-team ${t.id}">
      <div class="head"><span>${esc(t.name)}</span><span>${t.territories===undefined?t.score: t.territories+' bölge · '+t.score+' puan'}</span></div>
      <ul>${t.members.map((m) => `<li><span>${esc(m.username)}${showAnswered && state.answeredBy.has(m.username) ? ' <span class="done">✓</span>' : ''}</span><span>${m.points}</span></li>`).join('')}</ul>
    </div>`).join('');
  }

  let lastScores = null;

  function scoresFromRoom() {
    if (lastScores) return lastScores;
    return (state.room ? state.room.teams : []).map((t) => ({ ...t, score: 0, members: t.members.map((m) => ({ username: m.username, points: 0 })) }));
  }

  function startTimer(durationMs, remainingMs) {
    cancelAnimationFrame(state.timerRaf);
    const end = performance.now() + remainingMs;
    const tick = () => {
      const left = Math.max(0, end - performance.now());
      $('#timerBar').style.width = `${(left / durationMs) * 100}%`;
      if (left > 0) state.timerRaf = requestAnimationFrame(tick);
    };
    tick();
  }

  function onQuestion(q) {
    show('game');
    state.answeredBy = new Set(q.answered || []);
    state.myChoice = null;
    state.questionId=q.questionId;
    $('#qCategory').textContent = q.category;
    $('#qProgress').textContent = `Tur ${q.round}/${q.roundCount} · Soru ${q.question}/${q.perRound}`;
    $('#qText').textContent = q.text;
    $('#feedback').textContent = '';
    const alreadyAnswered = state.answeredBy.has(state.username);
    $('#options').innerHTML = q.options.map((o, i) => `<button class="option" data-choice="${i}" ${alreadyAnswered ? 'disabled' : ''}>${String.fromCharCode(65 + i)}) ${esc(o)}</button>`).join('');
    if (alreadyAnswered) $('#feedback').textContent = 'Cevabın alındı, diğerleri bekleniyor…';
    startTimer(q.durationMs, q.remainingMs);
    renderScores($('#scoreboard'), scoresFromRoom(), { showAnswered: true });
  }

  $('#options').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-choice]');
    if (!btn || btn.disabled) return;
    const choice = Number(btn.dataset.choice);
    document.querySelectorAll('.option').forEach((b) => (b.disabled = true));
    btn.classList.add('picked');
    state.myChoice = choice;
    $('#feedback').textContent = 'Cevabın alındı, diğerleri bekleniyor…';
    try { await emit('game:answer', { choice, questionId: state.questionId }); } catch (err) { $('#feedback').textContent = err.message; }
  });

  function onAnswered({ username }) {
    state.answeredBy.add(username);
    renderScores($('#scoreboard'), scoresFromRoom(), { showAnswered: true });
  }

  function onReveal({ answer, results, scores }) {
    cancelAnimationFrame(state.timerRaf);
    lastScores = scores;
    document.querySelectorAll('.option').forEach((b) => {
      b.disabled = true;
      const i = Number(b.dataset.choice);
      if (i === answer) b.classList.add('correct');
      else if (i === state.myChoice) b.classList.add('wrong');
    });
    const mine = results.find((r) => r.username === state.username);
    $('#feedback').textContent = !mine || mine.choice === null ? 'Süre doldu!' : mine.correct ? `Doğru! +${mine.points} puan` : 'Yanlış cevap.';
    renderScores($('#scoreboard'), scores);
  }

  function onRoundEnd({ round, nextCategory, scores }) {
    show('break');
    $('#breakTitle').textContent = `${round}. tur bitti`;
    $('#breakNext').textContent = `Sıradaki kategori: ${nextCategory}`;
    renderScores($('#breakScores'), scores);
  }

  function onEnd(summary) {
    cancelAnimationFrame(state.timerRaf);
    show('result');
    const mine = summary.teams.find((t) => t.members.some((m) => m.username === state.username));
    let title;
    if (summary.winner === null) title = `Antrenman bitti · ${mine ? mine.score : 0} puan`;
    else if (summary.winner === 'draw') title = 'Berabere!';
    else title = mine && summary.winner === mine.id ? 'Kazandınız! 🏆' : 'Kaybettiniz, bir dahakine!';
    $('#resultTitle').textContent = title;
    renderScores($('#resultScores'), summary.teams);
    state.room = null;
    lastScores = null;
  }

  $('#backBtn').addEventListener('click', () => {
    show('lobby');
    refreshLobby();
  });

  // ---------- Bağlantı ----------
  function connect() {
    if (state.socket) state.socket.disconnect();
    const socket = io({ auth: { token: state.token } });
    state.socket = socket;
    socket.on('connect_error', (err) => {
      if (/Oturum/.test(err.message)) $('#logoutBtn').click();
    });
    socket.on('rooms', renderRooms);
    socket.on('room:state', renderRoom);
    socket.on('game:start', () => { lastScores = null; });
    socket.on('game:question', onQuestion);
    socket.on('game:answered', onAnswered);
    socket.on('game:reveal', onReveal);
    socket.on('game:roundEnd', onRoundEnd);
    socket.on('game:end', onEnd);
  }

  async function boot() {
    if (!state.token) return show('auth');
    try {
      const me = await api('/api/me');
      state.username = me.username;
      $('#whoami').textContent = `👤 ${me.username}`;
      $('#userbox').classList.remove('hidden');
      show('lobby');
      connect();
      refreshLobby();
    } catch (_) {
      localStorage.removeItem('oyunbilgi.token');
      state.token = null;
      show('auth');
    }
  }

  boot();
})();
