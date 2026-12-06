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
    jokers: { fifty: true, time: true, skip: true },
    answered: false,
    timerRaf: null,
  };

  // ---------- Yardımcılar ----------
  function show(view) {
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('hidden', v.id !== `view-${view}`));
    $('#chatPanel').classList.toggle('hidden', !['room', 'game', 'break'].includes(view));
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

  // ---------- Ses ----------
  const renderMute = () => ($('#muteBtn').textContent = sfx.muted ? '🔇' : '🔊');
  $('#muteBtn').addEventListener('click', () => { sfx.toggle(); renderMute(); sfx.play('click'); });
  renderMute();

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

  // ---------- Lobi ----------
  let boardPeriod = 'elo';
  document.querySelectorAll('#boardTabs .tab').forEach((t) =>
    t.addEventListener('click', () => {
      boardPeriod = t.dataset.period;
      document.querySelectorAll('#boardTabs .tab').forEach((x) => x.classList.toggle('active', x === t));
      refreshLobby();
    })
  );

  function renderBoard(board) {
    const cols = {
      elo: ['Lig', 'ELO', 'Maç'],
      weekly: ['Haftalık puan', 'Maç', 'Galibiyet'],
      all: ['Puan', 'Maç', 'Galibiyet'],
    }[boardPeriod];
    $('#boardHead').innerHTML = `<tr><th>#</th><th>Oyuncu</th>${cols.map((c) => `<th>${c}</th>`).join('')}</tr>`;
    const cells = (r) => ({
      elo: [`${r.leagueIcon} ${esc(r.league)}`, r.elo, r.matches],
      weekly: [r.weeklyPoints, r.matches, r.wins],
      all: [r.points, r.matches, r.wins],
    }[boardPeriod]);
    $('#leaderboard').innerHTML = board.length
      ? board.map((r, i) => `<tr class="${r.username === state.username ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.username)}</td>${cells(r).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')
      : '<tr><td colspan="5" class="muted">Henüz kayıt yok.</td></tr>';
  }

  async function refreshLobby() {
    try {
      const [me, board, history] = await Promise.all([api('/api/me'), api(`/api/leaderboard?period=${boardPeriod}`), api('/api/history')]);
      const s = me.stats;
      $('#myStats').innerHTML = `
        <div><b>${me.leagueIcon}</b>${esc(me.league)} · ${s.elo}</div>
        <div><b>${s.points}</b>Puan</div>
        <div><b>${s.matches}</b>Maç</div>
        <div><b>${s.wins}</b>Galibiyet</div>
        <div><b>${s.answered ? Math.round((s.correct / s.answered) * 100) : 0}%</b>İsabet</div>`;
      renderBoard(board);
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
      try { await emit('room:create', { mode: b.dataset.mode }); } catch (err) { $('#lobbyError').textContent = err.message; }
    })
  );

  $('#quickForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#lobbyError').textContent = '';
    try { await emit('room:quick', { mode: $('#quickMode').value }); } catch (err) { $('#lobbyError').textContent = err.message; }
  });

  $('#joinForm').addEventListener('submit', (e) => {
    e.preventDefault();
    joinRoom(new FormData(e.target).get('code'));
    e.target.reset();
  });

  async function joinRoom(code) {
    $('#lobbyError').textContent = '';
    try { await emit('room:join', { code }); } catch (err) { $('#lobbyError').textContent = err.message; }
  }

  // ---------- Sohbet, emoji tepkileri, davet linki ----------
  let unread = 0;
  const chatCollapsed = () => $('#chatPanel').classList.contains('collapsed');
  if (window.matchMedia('(max-width: 760px)').matches) $('#chatPanel').classList.add('collapsed');

  $('#chatToggle').addEventListener('click', () => {
    $('#chatPanel').classList.toggle('collapsed');
    $('#chatToggle').setAttribute('aria-expanded', String(!chatCollapsed()));
    if (!chatCollapsed()) { unread = 0; $('#chatBadge').classList.add('hidden'); }
  });

  function addChat(msg) {
    const p = document.createElement('p');
    const b = document.createElement('b');
    b.textContent = msg.username + ': ';
    p.append(b, document.createTextNode(msg.text));
    $('#chatLog').append(p);
    $('#chatLog').scrollTop = $('#chatLog').scrollHeight;
    if (chatCollapsed() && msg.username !== state.username) {
      unread += 1;
      $('#chatBadge').textContent = unread;
      $('#chatBadge').classList.remove('hidden');
    }
  }

  $('#chatForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = $('#chatInput').value.trim();
    if (!text) return;
    $('#chatInput').value = '';
    try { await emit('chat:send', { text }); } catch (err) { /* hız sınırı: sessizce geç */ }
  });

  $('#reactions').addEventListener('click', async (e) => {
    const emoji = e.target.dataset.emoji;
    if (emoji) try { await emit('emoji:send', { emoji }); } catch (err) { /* hız sınırı */ }
  });

  function floatEmoji({ username, emoji }) {
    const el = document.createElement('div');
    el.className = 'floater';
    el.style.left = `${10 + Math.random() * 75}%`;
    const big = document.createElement('span');
    big.textContent = emoji;
    const who = document.createElement('small');
    who.textContent = username;
    el.append(big, who);
    $('#floaters').append(el);
    setTimeout(() => el.remove(), 2500);
  }

  $('#copyInvite').addEventListener('click', async () => {
    const link = $('#inviteLink').value;
    try {
      await navigator.clipboard.writeText(link);
      $('#copyInvite').textContent = 'Kopyalandı ✓';
    } catch (_) {
      $('#inviteLink').select();
      $('#copyInvite').textContent = 'Linki seçtim, kopyala';
    }
    setTimeout(() => ($('#copyInvite').textContent = 'Davet linkini kopyala'), 2000);
  });

  // ---------- Bekleme odası ----------
  function renderRoom(room) {
    state.room = room;
    if (room.status !== 'lobby') return;
    show('room');
    $('#roomMode').textContent = room.modeLabel;
    $('#roomCode').textContent = room.code;
    $('#inviteLink').value = `${location.origin}/?oda=${room.code}`;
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
    if (room.quick) {
      $('#startHint').textContent = room.players < room.capacity
        ? `Rakipler bekleniyor (${room.players}/${room.capacity}). Oda dolunca oyun kendiliğinden başlar.`
        : 'Oda doldu, oyun başlıyor…';
      return;
    }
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
      <div class="head"><span>${esc(t.name)}</span><span>${t.score}</span></div>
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
    let lastSecond = Infinity;
    const tick = () => {
      const left = Math.max(0, end - performance.now());
      $('#timerBar').style.width = `${(left / durationMs) * 100}%`;
      const urgent = left < 5000 && left > 0;
      $('#timerBar').classList.toggle('urgent', urgent);
      const sec = Math.ceil(left / 1000);
      if (urgent && sec < lastSecond && !state.answered) sfx.play('tick');
      lastSecond = sec;
      if (left > 0) state.timerRaf = requestAnimationFrame(tick);
    };
    tick();
  }

  function renderJokers() {
    document.querySelectorAll('.joker').forEach((b) => {
      b.disabled = !state.jokers[b.dataset.joker] || state.answered;
    });
  }

  document.querySelector('#jokers').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-joker]');
    if (!btn || btn.disabled) return;
    const type = btn.dataset.joker;
    try {
      const res = await emit('game:joker', { type });
      state.jokers[type] = false;
      sfx.play('joker');
      if (type === 'fifty') hideOptions(res.hidden);
      if (type === 'skip') {
        state.answered = true;
        document.querySelectorAll('.option').forEach((b) => (b.disabled = true));
        $('#feedback').textContent = `Pas geçtin, +${res.points} puan garanti. Diğerleri bekleniyor…`;
      }
      if (type === 'time') $('#feedback').textContent = 'Soruya 5 saniye eklendi.';
    } catch (err) {
      $('#feedback').textContent = err.message;
    }
    renderJokers();
  });

  function hideOptions(hidden) {
    (hidden || []).forEach((i) => {
      const b = document.querySelector(`.option[data-choice="${i}"]`);
      if (b) b.classList.add('eliminated');
    });
  }

  function onQuestion(q) {
    show('game');
    state.answeredBy = new Set(q.answered || []);
    state.myChoice = null;
    state.answered = state.answeredBy.has(state.username);
    $('#qCategory').textContent = q.category;
    $('#qProgress').textContent = `Tur ${q.round}/${q.roundCount} · Soru ${q.question}/${q.perRound}`;
    $('#qText').textContent = q.text;
    $('#feedback').textContent = '';
    const alreadyAnswered = state.answeredBy.has(state.username);
    $('#options').innerHTML = q.options.map((o, i) => `<button class="option" data-choice="${i}" ${alreadyAnswered ? 'disabled' : ''}>${String.fromCharCode(65 + i)}) ${esc(o)}</button>`).join('');
    if (alreadyAnswered) $('#feedback').textContent = 'Cevabın alındı, diğerleri bekleniyor…';
    sfx.play('question');
    startTimer(q.durationMs, q.remainingMs);
    renderJokers();
    renderScores($('#scoreboard'), scoresFromRoom(), { showAnswered: true });
  }

  $('#options').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-choice]');
    if (!btn || btn.disabled) return;
    const choice = Number(btn.dataset.choice);
    sfx.play('click');
    document.querySelectorAll('.option').forEach((b) => (b.disabled = true));
    btn.classList.add('picked');
    state.myChoice = choice;
    state.answered = true;
    renderJokers();
    $('#feedback').textContent = 'Cevabın alındı, diğerleri bekleniyor…';
    try { await emit('game:answer', { choice }); } catch (err) { $('#feedback').textContent = err.message; }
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
    state.answered = true;
    renderJokers();
    if (mine && mine.correct) { sfx.play('correct'); bump(); } else if (mine && !mine.skipped) sfx.play('wrong');
    $('#feedback').textContent = mine && mine.skipped ? `Pas geçtin, +${mine.points} puan.` : !mine || mine.choice === null ? 'Süre doldu!' : mine.correct ? `Doğru! +${mine.points} puan` : 'Yanlış cevap.';
    renderScores($('#scoreboard'), scores);
  }

  function bump() {
    const el = $('#feedback');
    el.classList.remove('pop');
    void el.offsetWidth; // animasyonu yeniden başlat
    el.classList.add('pop');
  }

  function confetti() {
    const pieces = ['🎉', '🏆', '⭐', '🎊', '✨'];
    for (let i = 0; i < 24; i++) setTimeout(() => floatEmoji({ username: '', emoji: pieces[i % pieces.length] }), i * 80);
  }

  function onRoundEnd({ round, nextCategory, scores }) {
    sfx.play('round');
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
    const won = summary.winner !== null && summary.winner !== 'draw' && mine && summary.winner === mine.id;
    sfx.play(won || summary.winner === null ? 'win' : summary.winner === 'draw' ? 'round' : 'lose');
    if (won) confetti();
    renderScores($('#resultScores'), summary.teams);
    const me = mine && mine.members.find((m) => m.username === state.username);
    if (me && me.elo && summary.winner !== null) {
      const d = me.elo.after - me.elo.before;
      $('#resultElo').innerHTML = `ELO ${me.elo.before} → <b>${me.elo.after}</b> <span class="${d >= 0 ? 'up' : 'down'}">(${d >= 0 ? '+' : ''}${d})</span> · ${esc(me.elo.league)}`;
    } else {
      $('#resultElo').textContent = summary.winner === null ? 'Antrenman maçı, ELO değişmez.' : '';
    }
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
    socket.on('chat:history', (msgs) => { $('#chatLog').innerHTML = ''; unread = 0; $('#chatBadge').classList.add('hidden'); msgs.forEach(addChat); });
    socket.on('chat:message', (m) => { addChat(m); if (m.username !== state.username) sfx.play('chat'); });
    socket.on('emoji:reaction', floatEmoji);
    socket.on('room:countdown', ({ ms }) => { $('#startHint').textContent = `Oda doldu, oyun ${Math.round(ms / 1000)} saniye içinde başlıyor…`; });
    socket.on('game:start', () => { lastScores = null; state.jokers = { fifty: true, time: true, skip: true }; });
    socket.on('game:jokers', ({ jokers, hidden }) => { state.jokers = jokers; hideOptions(hidden); renderJokers(); });
    socket.on('game:extended', ({ by, remainingMs, durationMs }) => {
      startTimer(durationMs, remainingMs);
      if (by !== state.username) $('#feedback').textContent = `${by} süre jokerini kullandı: +5 saniye.`;
    });
    socket.on('game:question', onQuestion);
    socket.on('game:answered', onAnswered);
    socket.on('game:reveal', onReveal);
    socket.on('game:roundEnd', onRoundEnd);
    socket.on('game:end', onEnd);
  }

  // Davet linkiyle (/?oda=KOD) gelen oyuncu giriş yaptıktan sonra doğrudan o odaya katılır.
  const inviteCode = new URLSearchParams(location.search).get('oda');
  if (inviteCode) {
    sessionStorage.setItem('oyunbilgi.invite', inviteCode.toUpperCase().slice(0, 6));
    history.replaceState(null, '', location.pathname);
  }
  function joinFromInvite() {
    const code = sessionStorage.getItem('oyunbilgi.invite');
    if (!code) return;
    sessionStorage.removeItem('oyunbilgi.invite');
    state.socket.once('connect', () => joinRoom(code));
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
      joinFromInvite();
    } catch (_) {
      localStorage.removeItem('oyunbilgi.token');
      state.token = null;
      show('auth');
    }
  }

  boot();
})();
