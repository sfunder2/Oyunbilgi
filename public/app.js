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

  // Arena 3.1: each lobby destination is a focused view; original nodes and listeners remain mounted.
  const uxPages={
    home:['Ana sayfa','Oyun bilgini test et, eğlen ve yüksel.'],
    play:['Oyna','Bir oyun biçimi seç ve hemen yarışmaya başla.'],
    daily:['Günün soruları','Her gün aynı 10 soru, tek hak ve günlük sıralama.'],
    compete:['Rekabet','Lig, sezon görevleri, ödüller ve turnuvalar.'],
    social:['Sosyal','Takım kur, arkadaş ekle ve düelloya katıl.'],
    adventure:['Macera','Altı diyar, yirmi dört soru savaşı ve altı boss. Tek başına ilerle, yıldız topla.'],
    personal:['Kahramanım','Kahramanın, istatistiklerin, hazinen ve koleksiyonun.'],
    discover:['Oyun keşfi','Oyunradarı ve oyun serisine özel antrenmanlar.']
  };
  let uxArea='home';
  // Görsel işaretler mevcut turdaki soru sırasını gösterir. Sayısal metin her zaman görünür.
  function renderTrack(track, current, total) {
    track.replaceChildren();
    if (!Number.isInteger(total) || total < 2 || total > 15) return;
    for (let i = 1; i <= total; i++) {
      const mark = document.createElement('i');
      mark.className = i === current ? 'now' : i < current ? 'past' : '';
      track.append(mark);
    }
  }

  function uxNavigate(id,{focus=false,scroll=true}={}){
    const target=document.getElementById(id);if(!target)return;
    const area=id==='lobbyTop'?'home':target.closest('[data-ux-area]')?.dataset.uxArea.split(' ')[0]||uxArea;
    if(!Object.hasOwn(uxPages,area))return;
    uxArea=area;
    document.querySelector('.ux-mobile-more')?.removeAttribute('open');
    if(area==='compete') refreshClanCup();
    const lobby=$('#view-lobby');lobby.dataset.uxActive=area;
    for(const el of lobby.querySelectorAll('[data-ux-area]'))el.classList.toggle('ux-off',!el.dataset.uxArea.split(' ').includes(area));
    $('#uxPageTitle').textContent=uxPages[area][0];$('#uxPageHint').textContent=uxPages[area][1];
    for(const b of document.querySelectorAll('#sideNav [data-goto],#bottomNav [data-goto],.ux-mobile-more [data-ux-go]')){
      const key=b.dataset.goto||b.dataset.uxGo;const dest=document.getElementById(key);
      const active=(key==='lobbyTop'?'home':dest?.closest('[data-ux-area]')?.dataset.uxArea.split(' ')[0])===area;
      b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
    }
    if(scroll){if(id==='lobbyTop'||['modesSection','dailyCard','seasonCard','teamCard','personalHub','heroTabs','campaignHub','radarCard'].includes(id))window.scrollTo({top:0,behavior:'auto'});else target.scrollIntoView({behavior:'auto',block:'start'});}
    if(focus)$('#uxPageHead').focus({preventScroll:true});
    window.ArenaEight?.lobby();
  }
  document.addEventListener('click',e=>{const b=e.target.closest('[data-ux-go]');if(b){uxNavigate(b.dataset.uxGo,{focus:true});sfx.play('click');}});
  uxNavigate('lobbyTop',{scroll:false});
  // ---------- Yardımcılar ----------
  function show(view) {
    if(view!=='game')window.ArenaMedia?.stop();
    if ($('#expeditionDialog').open) $('#expeditionDialog').close();
    if(view!=='lobby' && $('#practiceDialog').open) $('#practiceDialog').close();
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('hidden', v.id !== `view-${view}`));
    const multiplayerChat = view === 'room' || (['game', 'break'].includes(view) && state.lastMode !== 'solo');
    $('#chatPanel').classList.toggle('hidden', !multiplayerChat);
    $('#bottomNav').classList.toggle('hidden', view !== 'lobby');
    const inSession = ['game', 'intro', 'break', 'daily'].includes(view);
    $('#sessionHud').classList.toggle('hidden', !inSession);
    $('#sessionNotice').textContent = '';
    if (inSession) $('#sessionMode').textContent = view === 'daily' ? 'Günün 10 Sorusu' : modeNames.get(state.lastVariant) || 'Arena';
    else if ($('#leaveMatchDialog').open) $('#leaveMatchDialog').close('cancel');
    document.body.dataset.view = view;
    window.ArenaEight.view(view);
    window.ArenaAtmosphere.scene(view,view==='lobby'?'classic':undefined);
    window.scrollTo({ top: 0 });
    fitStage();
  }

  // ---------- Oyun sahnesi: soru paneli sahnenin içinde, ekranı dolduran tek bir oyun ekranı ----------
  function fitStage() {
    const view = document.querySelector('#view-game:not(.hidden), #view-daily:not(.hidden)');
    if (!view) return;
    const top = Math.max(0, view.getBoundingClientRect().top + window.scrollY);
    document.documentElement.style.setProperty('--stage-top', `${Math.round(top)}px`);
  }
  window.addEventListener('resize', fitStage);
  if (window.ResizeObserver) {
    const panelObserver = new ResizeObserver((entries) => {
      for (const entry of entries) entry.target.closest('.view')?.style.setProperty('--panel-h', `${Math.round(entry.target.getBoundingClientRect().height)}px`);
    });
    document.querySelectorAll('#view-game .question-card, #view-daily .question-card').forEach((card) => panelObserver.observe(card));
  }
  function stagePips(root, total, current, marks) {
    if (!root) return;
    if (root.childElementCount !== total) root.replaceChildren(...Array.from({ length: total }, () => document.createElement('i')));
    [...root.children].forEach((pip, i) => {
      pip.className = marks[i] === true ? 'hit' : marks[i] === false ? 'miss' : i === current ? 'now' : '';
    });
  }
  function stageFx(root, correct, label) {
    if (!root || root.classList.contains('hidden')) return;
    root.dataset.fx = '';
    void root.offsetWidth;
    root.dataset.fx = correct ? 'hit' : 'miss';
    window.ArenaAtmosphere?.effect(root, correct ? 'hit' : 'miss', label);
  }

  // ---------- Ana sayfa özeti ----------
  const home = { me: null, daily: null, team: null, duels: [], doneAt: 0 };
  const pad = (n) => String(n).padStart(2, '0');
  function countdownText(ms) {
    const t = Math.max(0, Math.floor(ms / 1000));
    return `${pad(Math.floor(t / 3600))}:${pad(Math.floor((t % 3600) / 60))}:${pad(t % 60)}`;
  }
  function renderHome() {
    const d = home.daily;
    if(d) $('#launchDaily').textContent = d.state === 'done' ? d.result.points+' puan · Tamamlandı' : d.state === 'inProgress' ? 'Yarışmaya devam et' : '10 soru · Tek hak';
    if (d) {
      const left = Math.max(0, d.resetsInMs - (Date.now() - home.doneAt));
      const fire = d.streak > 0 ? `<span class="flame" aria-hidden="true">🔥</span> <b>${d.streak}</b> günlük seri` : 'Seri başlatmak için bugün oyna';
      $('#homeDaily').innerHTML = d.state === 'done'
        ? `<h3>📅 Bugün tamam ✓</h3><p class="big-num">${d.result.points} <small>puan</small></p><p class="muted">Yeni sorulara <b class="tick">${countdownText(left)}</b></p><p>${fire}</p>`
        : `<h3>📅 Günün 10 Sorusu</h3><p class="big-num">${d.state === 'inProgress' ? 'Yarım kaldı!' : 'Hazır'}</p><p class="muted">Günün bitmesine <b class="tick">${countdownText(left)}</b> · bugün ${d.players} kişi oynadı</p><p>${fire}</p>`;
    }
    const m = home.me;
    if (m) {
      const s = m.stats;
      $('#homeMe').innerHTML = `<div class="avatar" aria-hidden="true">${esc((state.username || '?').slice(0, 1).toLocaleUpperCase('tr'))}</div>
        <div class="pt-info"><b class="pt-name">${esc(state.username || '')}</b><span class="league-badge">${m.leagueIcon} ${esc(m.league)}</span></div>
        <div class="pt-elo"><small>Elo</small><b>${s.elo}</b></div>
        <p class="muted pt-line">${s.wins} galibiyet · ${s.matches} maç · %${s.answered ? Math.round((s.correct / s.answered) * 100) : 0} isabet</p>`;
    }
    const t = home.team;
    if (!t) {
      $('#homeDuel').innerHTML = '<h3>🛡️ Takım</h3><p class="big-num">Takımsız</p><p class="muted">Takım kur ya da açık takımlara katılma isteği gönder.</p>';
    } else {
      const open = home.duels.find((x) => x.status === 'pending' || x.status === 'scheduled');
      const body = !open
        ? `<p class="muted">Aktif düello yok.${t.isOwner ? ' 🎯 Rakip bul ile hemen başlat.' : ''}</p>`
        : open.status === 'pending'
          ? `<p class="muted">${esc(open.a.teamId === t.id ? open.b.name + ' yanıt bekleniyor' : open.a.name + ' düello istiyor')}</p>`
          : `<p class="muted">${esc(open.a.name)} – ${esc(open.b.name)} · ${dayLabel(open.day)}</p>`;
      $('#homeDuel').innerHTML = `<h3>🛡️ ${esc(t.name)}</h3><p class="big-num">${t.leagueIcon} ${t.elo} <small>takım ELO</small></p>${body}`;
    }
    $('#quickActions [data-qa=rival]').classList.toggle('hidden', !(t && t.isOwner && !home.duels.some((x) => x.status === 'pending' || x.status === 'scheduled')));
    $('#quickActions [data-qa=daily] span').textContent = d && d.state === 'done' ? 'Sonucum' : d && d.state === 'inProgress' ? 'Devam et' : 'Günlük sorular';
  }
  setInterval(() => {
    if (home.daily && !$('#view-lobby').classList.contains('hidden')) {
      const left = Math.max(0, home.daily.resetsInMs - (Date.now() - home.doneAt));
      document.querySelectorAll('#homeDaily .tick').forEach((e) => (e.textContent = countdownText(left)));
    }
  }, 1000);
  $('#quickActions').addEventListener('click', (e) => {
    const b = e.target.closest('[data-qa]');
    if (!b) return;
    sfx.play('click');
    const go = (id) => uxNavigate(id);
    if (b.dataset.qa === 'daily') {uxNavigate('dailyCard');$('#dailyBtn').click();}
    else if (b.dataset.qa === 'quick') { uxSelectMode('classic');go('playCard'); $('#quickForm button, #quickForm select')?.focus(); }
    else if (b.dataset.qa === 'rival') teamAction('/api/teams/find-rival', {});
    else go('teamCard');
  });

  // ---------- Tema: otomatik → koyu → açık ----------
  const THEMES = ['auto', 'dark', 'light'];
  const themeIcon = { auto: '🌗', dark: '🌙', light: '☀️' };
  function applyTheme(t) {
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    const meta = document.querySelector('meta[name="theme-color"]');
    const light = t === 'light' || (t === 'auto' && window.matchMedia('(prefers-color-scheme: light)').matches);
    if (meta) meta.content = light ? '#f3f5ff' : '#0f1226';
    $('#themeBtn').textContent = themeIcon[t];
    $('#themeBtn').title = `Tema: ${{ auto: 'otomatik', dark: 'koyu', light: 'açık' }[t]}`;
  }
  let theme = localStorage.getItem('oyunbilgi.theme');
  if (!THEMES.includes(theme)) theme = 'auto';
  applyTheme(theme);
  $('#themeBtn').addEventListener('click', () => {
    theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
    localStorage.setItem('oyunbilgi.theme', theme);
    applyTheme(theme);
  });

  // ---------- Oyuncu profili, lig merdiveni, başarılar ----------
  function eloChart(h) {
    if (h.length < 2) return '<p class="muted">Grafik için en az 2 dereceli maç gerekir. 2v2 ve üzeri maçlar ELO\'yu değiştirir.</p>';
    const W = 320, H = 130, pad = 14;
    const ys = h.map((x) => x.elo);
    const lo = Math.min(...ys) - 10, hi = Math.max(...ys) + 10;
    const pts = h.map((x, i) => [pad + (i / (h.length - 1)) * (W - 2 * pad), H - pad - ((x.elo - lo) / (hi - lo)) * (H - 2 * pad)]);
    const line = pts.map((p) => p.join(',')).join(' ');
    const last = pts[pts.length - 1];
    return `<svg viewBox="0 0 ${W} ${H}" class="elo-chart" role="img" aria-label="ELO geçmişi"><polyline points="${line}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${last[0]}" cy="${last[1]}" r="5" fill="var(--accent)"/><text x="${pad}" y="12" fill="var(--muted)" font-size="11">${hi - 10}</text><text x="${pad}" y="${H - 2}" fill="var(--muted)" font-size="11">${lo + 10}</text></svg>`;
  }
  // Tek kahraman seviyesi: profil ve Arena paneli aynı özeti gösterir (src/hero.js).
  function heroLevelHtml(h) {
    if (!h) return '';
    const next = h.max ? 'En yüksek seviye' : `Sonraki seviyeye ${h.needed - h.current} XP`;
    return `<span class="hero-level"><b>Seviye ${h.level}</b> · ${esc(h.title)}</span><progress class="hero-xp" max="${h.max ? 1 : h.needed}" value="${h.max ? 1 : h.current}" aria-label="Seviye ilerlemesi"></progress><small class="muted">${h.xp} XP · ${next}</small>`;
  }
  // Kahramanım sekmeleri: Kahraman, İstatistikler, Hazine, Koleksiyon tek sayfada.
  function heroTab(name, { focus = false } = {}) {
    for (const b of document.querySelectorAll('[data-hero-tab]')) {
      const on = b.dataset.heroTab === name;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus({ preventScroll: true });
    }
    for (const panel of document.querySelectorAll('[data-hero-panel]')) panel.classList.toggle('tab-off', panel.dataset.heroPanel !== name);
    if (name === 'stats') openProfile();
    if (name === 'treasure') loadShop();
    window.ArenaEight?.lobby();
  }
  $('#heroTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-hero-tab]'); if (b) { sfx.play('click'); heroTab(b.dataset.heroTab); } });
  $('#heroTabs').addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const tabs = [...document.querySelectorAll('[data-hero-tab]')];
    const i = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    e.preventDefault();
    heroTab(tabs[next].dataset.heroTab, { focus: true });
  });
  function loadCampaign() {
    window.ArenaCampaign?.load(api, async (realm, stage) => { await emit('room:create', { mode: 'solo', campaign: { realm, stage } }); });
  }
  function loadShop() { window.ArenaShop?.load(api, () => window.ArenaHero?.load(api, { avatar: state.avatar, username: state.username })); }
  async function openProfile() {
    try {
      const p = await api('/api/profile');
      $('#pfName').textContent = p.username;
      $('#pfHero').innerHTML = `<div class="avatar big-avatar">${esc(p.username.slice(0, 1).toLocaleUpperCase('tr'))}</div>
        <div class="pf-info"><b>${esc(p.username)}</b><span class="league-badge">${p.leagueIcon} ${esc(p.league)}</span>
        ${heroLevelHtml(p.hero)}</div>
        <div class="pt-elo"><small>Elo</small><b>${p.elo}</b></div>
        <div class="pf-stats"><div><b>${p.stats.matches}</b>Maç</div><div><b>${p.stats.wins}</b>Galibiyet</div><div><b>${p.stats.answered ? Math.round((p.stats.correct / p.stats.answered) * 100) : 0}%</b>İsabet</div><div><b>${p.stats.bestWinStreak}</b>En iyi seri</div><div><b>${p.stats.dailyBest}</b>Günlük seri</div></div>`;
      if (state.avatar != null || window.ArenaShowcase) window.ArenaShowcase?.portrait($('#pfHero .big-avatar'), p.username, state.avatar ?? null);
      renderExpeditionTitle(p.expedition);
      const idx = p.ladder.steps.findIndex((l) => l.name === p.ladder.current);
      $('#pfLadder').innerHTML = p.ladder.steps.map((l, i) => `<div class="rung ${i < idx ? 'passed' : i === idx ? 'current' : ''}"><span>${l.icon}</span><b>${esc(l.name)}</b><small>${l.min ? l.min + '+' : 'başlangıç'}</small></div>`).join('');
      $('#pfLadderBar').style.width = `${p.ladder.progress * 100}%`;
      $('#pfNext').textContent = p.ladder.next ? `${p.ladder.next.icon} ${p.ladder.next.name} için ${p.ladder.next.remaining} ELO kaldı.` : 'En üst ligdesin. Tebrikler, şampiyon!';
      $('#pfChart').innerHTML = eloChart(p.eloHistory);
      $('#pfCats').innerHTML = p.categories.length
        ? p.categories.map((c) => `<div class="cat-row"><span>${esc(c.name)}</span><div class="share-bar"><i style="width:${c.accuracy}%"></i></div><b>%${c.accuracy}</b></div>`).join('')
        : '<p class="muted">Canlı maç oynadıkça kategori isabetin burada görünür.</p>';
      $('#pfEarned').textContent = `(${p.earned}/${p.achievements.length})`;
      $('#pfBadges').innerHTML = p.achievements.map((a) => `<div class="badge-tile ${a.done ? 'done' : 'locked'}" title="${esc(a.desc)}"><span class="bt-icon">${a.icon}</span><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></div>`).join('');
    } catch (err) { $('#pfHero').textContent = err.message; }
  }
  document.addEventListener('click', (e) => { if (e.target.closest('[data-open="profile"]')) { sfx.play('click'); if (document.body.dataset.view !== 'lobby') show('lobby'); uxNavigate('heroTabs'); heroTab('stats'); } });

  // ---------- Mobil alt gezinme ----------
  for (const nav of [$('#bottomNav'), $('#sideNav')]) {
    nav.addEventListener('click', (e) => {
      const b = e.target.closest('[data-goto]');
      if (!b) return;
      uxNavigate(b.dataset.goto,{focus:true});
    });
  }
  const modeCards = [...document.querySelectorAll('#modeCards [data-variant]')];
  const modeNames = new Map(modeCards.map(button => [button.dataset.variant, (button.getAttribute('aria-label') || button.querySelector('b').textContent)]));
  const modeDetails = {
    classic: ['15 soru · 15 sn / soru', 'Beş turda farklı oyun kategorilerinde yarış.'],
    sprint: ['9 soru · 8 sn / soru', 'Hızlı karar ver ve cevap sürenle ek puan kazan.'],
    marathon: ['30 soru · 20 sn / soru', 'Altı tur boyunca oyun bilgini ve dayanıklılığını sına.'],
    conquest: ['15 soru · 15 sn / soru', 'Doğru cevaplarla bölgeleri ele geçir ve haritada üstünlük kur.'],
    royale: ['2–10 oyuncu · 2 can', 'Oda aç, rakiplerini davet et ve son ayakta kalan oyuncu ol.'],
    boss: ['Tek oyuncu · 900 HP', 'Ejderhanı seç. Doğru cevaplarla saldır, seriyi koruyarak kritik vuruş yap.'],
    media: ['18 soru · 20 sn / soru', 'Görsel, ses ve harita ipuçlarından oyunu tanı.'],
  };
  let sceneTransition;

  $('#bossChoice').addEventListener('change', updateBossRule);
  function updateBossRule() {
    $('#bossRule').textContent = {
      flame: 'Son 300 HP’de zırh kuşanır. Üçüncü seri vuruşun zırhı deler.',
      frost: 'Buz kalkanını kırmak için art arda iki doğru cevap ver.',
      shadow: 'Yanlış cevap mühür bırakır. Sonraki doğru cevap mührü siler ve yarım hasar verir.',
    }[$('#bossChoice').value];
  }

  function uxSelectMode(variant) {
    const card = modeCards.find(button => button.dataset.variant === variant);
    if (!card) return;
    const stage = $('#modeStage');
    const changed = stage.dataset.selectedMode !== variant;
    const [facts, description] = modeDetails[variant];
    const special = variant === 'royale' || variant === 'boss';
    $('#variant').value = variant;
    $('#bossPicker').classList.toggle('hidden', variant !== 'boss');
    if (variant === 'boss') updateBossRule();
    $('#deckTeamSizes').classList.toggle('hidden', special);
    $('#customRoomForm').classList.toggle('hidden', special);
    $('.size-row .mode.solo').textContent = variant === 'royale' ? 'Battle Royale odası aç' : variant === 'boss' ? 'Boss Rush başlat' : 'Tek başına oyna';
    $('#uxSelectedMode').textContent = modeNames.get(variant);
    $('#uxModeFacts').textContent = facts;
    $('#uxModeHint').textContent = description;
    $('#quickForm').hidden = special;
    $('#uxQuickHint').textContent = special ? 'Bu mod özel oda ile başlar. Mod panelindeki başlat düğmesini kullan.' : 'Takım boyutunu seç. Sistem uygun rakibi arar.';
    for (const button of modeCards) {
      button.classList.toggle('selected', button === card);
      button.setAttribute('aria-pressed', String(button === card));
    }
    stage.dataset.selectedMode = variant;
    if (changed) {
      sceneTransition?.cancel();
      if (!reduceMotion() && document.documentElement.dataset.graphics !== 'low') {
        sceneTransition = stage.querySelector('.mode-stage-art').animate(
          [{ opacity: .35, transform: 'scale(1.045)' }, { opacity: 1, transform: 'none' }],
          { duration: 420, easing: 'cubic-bezier(.2,.65,.3,1)' }
        );
      }
    }
    const rail = $('#modeCards');
    const bounds = rail.getBoundingClientRect();
    const selected = card.getBoundingClientRect();
    if (bounds.width && (selected.left < bounds.left || selected.right > bounds.right)) {
      rail.scrollLeft += selected.x - bounds.x - (bounds.width - selected.width) / 2;
    }
  }

  function openMode(variant) {
    uxNavigate('modesSection');
    uxSelectMode(variant);
    $('#uxSelectedMode').focus({ preventScroll: true });
  }

  function renderExpeditionTitle(item) {
    const info = $('#pfHero .pf-info');
    if (!info) return;
    info.querySelector('.expedition-banner')?.remove();
    if (item) info.append(window.ArenaExpedition.banner(item));
  }

  window.ArenaExpedition.init(api, id => {
    if (document.body.dataset.view !== 'lobby') show('lobby');
    $('#bossChoice').value = id;
    openMode('boss');
  }, renderExpeditionTitle);

  document.addEventListener('click', (event) => {
    const featured = event.target.closest('[data-feature-mode]');
    if (featured) { sfx.play('click'); openMode(featured.dataset.featureMode); }
  });
  $('#modeCards').addEventListener('click', (event) => {
    const button = event.target.closest('[data-variant]');
    if (button) { sfx.play('click'); uxSelectMode(button.dataset.variant); }
  });
  $('#modeCards').addEventListener('keydown', (event) => {
    const index = modeCards.indexOf(event.target);
    const last = modeCards.length - 1;
    const destinations = { ArrowLeft: Math.max(0, index - 1), ArrowRight: Math.min(last, index + 1), Home: 0, End: last };
    if (index === -1 || !Object.hasOwn(destinations, event.key)) return;
    event.preventDefault();
    const button = modeCards[destinations[event.key]];
    uxSelectMode(button.dataset.variant);
    button.focus({ preventScroll: true });
  });
  function openHeroTab(tab){
    uxNavigate('heroTabs');
    heroTab(tab,{focus:true});
    sfx.play('click');
  }
  $('#launchClass').onclick=()=>openHeroTab('hero');
  $('#launchChest').onclick=()=>openHeroTab('treasure');
  $('#heroPlay').addEventListener('click', () => { sfx.play('click'); openMode('classic'); });
  $('#createToggle').addEventListener('click', () => {
    $('#modeStage').scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'nearest' });
    $('#uxSelectedMode').focus({ preventScroll: true });
  });
  $('#joinToggle').addEventListener('click',()=>{uxNavigate('playCard',{scroll:false});$('#joinForm').scrollIntoView({behavior:reduceMotion()?'auto':'smooth',block:'center'});$('#joinForm input').focus({preventScroll:true});});

  async function api(path, body) {
    const res = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'İstek başarısız.');
    if (data && data.xpGrant) window.OyunXP?.show(data.xpGrant); // her eylemin XP ödülü
    return data;
  }

  function emit(event, payload = {}) {
    return new Promise((resolve, reject) => {
      if(!state.socket?.connected)return reject(new Error('Bağlantı kurulamadı. Biraz sonra tekrar dene.'));
      state.socket.timeout(10000).emit(event,payload,(err,res)=>err?reject(new Error('Sunucu yanıt vermedi. Oda durumunu kontrol et.')):res&&res.ok?resolve(res):reject(new Error(res?.error||'İşlem başarısız.')));
    });
  }

  const modeText = (mode) => {
    if (mode === 'royale') return 'Battle Royale';
    if (mode === 'solo') return 'Tek Başına';
    const custom = /^(\d+)v(\d+)$/.exec(String(mode));
    return custom ? `${custom[1]}vs${custom[2]}` : `${mode}vs${mode}`;
  };

  // ---------- Günün 10 Sorusu ----------
  const fmtLeft = (ms) => {
    const m = Math.max(0, Math.floor(ms / 60000));
    return m >= 60 ? `${Math.floor(m / 60)} sa ${m % 60} dk` : `${m} dk`;
  };
  const squaresOf = (answers) => answers.map((a) => (a.choice === null ? '⬛' : a.correct ? '🟩' : '🟥')).join('');

  async function refreshDaily() {
    try {
      const [st, board] = await Promise.all([api('/api/daily'), api('/api/daily/leaderboard')]);
      state.today = st.day;
      state.daily = st;
      home.daily = st; home.doneAt = Date.now(); renderHome();
      const btn = $('#dailyBtn');
      $('#dailyStreak').textContent = `🔥 ${st.streak} günlük seri`;
      $('#dailyStreak').classList.toggle('hidden', st.streak < 1);
      if (st.state === 'done') {
        $('#dailyText').textContent = `Bugünkü hakkını kullandın: ${squaresOf(st.result.answers)} ${st.result.points} puan. Yeni sorulara ${fmtLeft(st.resetsInMs)} var.`;
        btn.textContent = 'Sonucumu gör';
        btn.classList.add('ghost');
      } else {
        $('#dailyText').textContent = st.state === 'inProgress'
          ? 'Yarım kalan sorun var, süre işliyor!'
          : `Her gün herkese aynı 10 soru, günde yalnızca 1 hak. Bugün ${st.players} kişi oynadı.`;
        btn.textContent = st.state === 'inProgress' ? 'Devam et' : 'Başla';
        btn.classList.remove('ghost');
      }
      $('#dailyBoard').innerHTML = board.length
        ? board.slice(0, 10).map((r) => `<li class="${r.username === state.username ? 'me' : ''}"><span>${esc(r.username)}</span><b>${r.points}</b></li>`).join('')
        : '<li class="muted">Henüz kimse oynamadı, ilk sen ol!</li>';
    } catch (_) { /* oturum hatası refreshLobby'de ele alınıyor */ }
  }

  $('#dailyBtn').addEventListener('click', async () => {
    sfx.play('click');
    try {
      const st = state.daily && state.daily.state === 'done' ? state.daily : await api('/api/daily/start', {});
      if (st.state === 'done') return showDailyResult(st.result);
      showDailyQuestion(st.question);
    } catch (err) {
      $('#dailyText').textContent = err.message;
    }
  });

  let dailyTimeout = null;
  function showDailyQuestion(q) {
    clearTimeout(dailyTimeout);
    show('daily');
    state.answered = false;
    state.dailyNumber = q.number; // cevapta gönderilecek soru numarası (metinden ayrıştırma 10. soruda "0" okuyordu)
    if (q.number === 1 || !state.dailyMarks) state.dailyMarks = [];
    stagePips($('#dPips'), q.total, q.number - 1, state.dailyMarks);
    $('#dStageTitle').textContent = q.category;
    $('#dStageRound').textContent = `Soru ${q.number} / ${q.total}`;
    delete $('#dStage').dataset.fx;
    $('#dCategory').textContent = q.category;
    renderTrack($('#dTrack'), q.number, q.total);
    $('#dProgress').textContent = `Günlük soru ${q.number}/${q.total}`;
    $('#dText').textContent = q.text;
    $('#dFeedback').textContent = '';
    $('#dAnswerCard').className = 'answer-card hidden';
    if (q.number === 1) { combo.n = 0; $('#dCombo').classList.add('hidden'); }
    $('#dOptions').innerHTML = q.options.map((o, i) => optionHtml(i, o, false)).join('');
    sfx.play('question');
    startTimer(q.durationMs, q.remainingMs, '#dTimerBar');
    // Süre dolarsa istemci "cevapsız" bildirir (sunucu zaten kendi saatine göre karar verir).
    dailyTimeout = setTimeout(() => submitDaily(null, q.number), q.remainingMs + 300);
  }

  async function submitDaily(choice, number) {
    if (state.answered) return;
    state.answered = true;
    clearTimeout(dailyTimeout);
    cancelAnimationFrame(state.timerRaf);
    document.querySelectorAll('#dOptions .option').forEach((b) => (b.disabled = true));
    try {
      const r = await api('/api/daily/answer', { choice, number });
      document.querySelectorAll('#dOptions .option').forEach((b) => {
        const i = Number(b.dataset.choice);
        if (i === r.correctAnswer) b.classList.add('correct');
        else if (i === choice) b.classList.add('wrong');
      });
      if (r.correct) sfx.play('correct'); else sfx.play('wrong');
      $('#dFeedback').textContent = '';
      const correctBtn = document.querySelector(`#dOptions [data-choice="${r.correctAnswer}"]`);
      answerFx({ correct: r.correct, points: r.points, timedOut: r.timedOut, picked: document.querySelector(`#dOptions [data-choice="${choice}"]`) || correctBtn, answerText: optText(correctBtn), cardSel: '#dAnswerCard', boxSel: '.daily-q', comboSel: '#dCombo' });
      if (number) state.dailyMarks[number - 1] = r.correct;
      stagePips($('#dPips'), $('#dPips').childElementCount || 10, -1, state.dailyMarks);
      stageFx($('#dStage'), r.correct, r.correct ? `+${r.points}` : r.timedOut ? 'SÜRE DOLDU' : 'YANLIŞ');
      await new Promise((res) => setTimeout(res, 1600));
      if (r.done) return showDailyResult(r.result);
      showDailyQuestion(r.next);
    } catch (err) {
      $('#dFeedback').textContent = err.message;
      // Oturum sunucuda ilerlediyse ekranı oradaki duruma eşitle (takılı kalmasın).
      try {
        const st = await api('/api/daily');
        await new Promise((res) => setTimeout(res, 1200));
        if (st.state === 'done') return showDailyResult(st.result);
        if (st.question) showDailyQuestion(st.question);
      } catch {}
    }
  }

  $('#dOptions').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-choice]');
    if (!btn || btn.disabled) return;
    sfx.play('click');
    submitDaily(Number(btn.dataset.choice), state.dailyNumber);
  });

  // ---------- Sonuç ekranı yardımcıları ----------
  function countUp(el, to, suffix = '', ms = 900) {
    if (reduceMotion()) { el.textContent = `${to}${suffix}`; return; }
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      el.textContent = `${Math.round(to * (1 - Math.pow(1 - k, 3)))}${suffix}`;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  const LEAGUE_STEPS = [['Bronz', '🥉', 0], ['Gümüş', '🥈', 1100], ['Altın', '🥇', 1250], ['Platin', '🔷', 1400], ['Elmas', '💎', 1550], ['Şampiyon', '👑', 1750]];
  const leagueIdx = (elo) => LEAGUE_STEPS.reduce((n, l, i) => (elo >= l[2] ? i : n), 0);
  function leagueProgress(elo) {
    const i = leagueIdx(elo);
    const next = LEAGUE_STEPS[i + 1];
    return next ? Math.max(0, Math.min(1, (elo - LEAGUE_STEPS[i][2]) / (next[2] - LEAGUE_STEPS[i][2]))) : 1;
  }
  /** Paylaşılabilir sonuç görseli (canvas → PNG). Paylaşım destekleniyorsa paylaşır, değilse indirir. */
  async function shareImage({ title, big, lines }) {
    const c = document.createElement('canvas');
    c.width = 1080; c.height = 1080;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 1080, 1080);
    bg.addColorStop(0, '#1c2250'); bg.addColorStop(1, '#0b1020');
    g.fillStyle = bg; g.fillRect(0, 0, 1080, 1080);
    g.textAlign = 'center';
    g.fillStyle = '#ffb703'; g.font = '700 54px system-ui, sans-serif'; g.fillText('OYUNBİLGİ · ARENA', 540, 130);
    g.fillStyle = '#eef0ff'; g.font = '800 76px system-ui, sans-serif'; g.fillText(title, 540, 330);
    g.fillStyle = '#ffb703'; g.font = '800 190px system-ui, sans-serif'; g.fillText(big, 540, 600);
    g.fillStyle = '#b8c4e0'; g.font = '600 52px system-ui, sans-serif';
    lines.forEach((l, i) => g.fillText(l, 540, 720 + i * 78));
    g.font = '500 40px system-ui, sans-serif'; g.fillText('oyun.oyunradari.com', 540, 1020);
    const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
    const file = new File([blob], 'oyunbilgi-sonuc.png', { type: 'image/png' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file], title: 'Oyunbilgi' });
    } catch (_) { /* paylaşım iptal edildi */ }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function showDailyResult(r) {
    show('dailyresult');
    $('#drSquares').textContent = squaresOf(r.answers);
    countUp($('#drPoints'), r.points, ' puan');
    $('#drMeta').textContent = `${r.correct}/${r.total || 10} doğru · Yeni sorular gece yarısı (Türkiye saati) geliyor.`;
    $('#drReviewBox').classList.toggle('hidden', !r.review);
    $('#drReviewBox').open = false;
    $('#drReview').innerHTML = (r.review || []).map((q, i) => {
      const a = r.answers[i];
      const mine = a.choice === null ? 'Süre doldu' : q.options[a.choice];
      return `<li class="${a.correct ? 'good' : 'bad'}"><b>${esc(q.text)}</b><br>${a.correct ? '✅' : '❌'} ${a.correct ? esc(mine) : `Senin cevabın: ${esc(mine)} · Doğru: <b>${esc(q.options[a.correctAnswer])}</b>`}</li>`;
    }).join('');
    state.dailyImage = { title: 'Günün 10 Sorusu', big: String(r.points), lines: [`${r.correct}/${r.total || 10} doğru`, squaresOf(r.answers), state.today || ''] };
    state.shareText = `Oyunbilgi Günün 10 Sorusu ${state.today || ''}\n${squaresOf(r.answers)} ${r.points} puan`;
    sfx.play(r.correct >= 2 ? 'win' : 'round');
    if (r.correct === 3) confetti();
  }

  $('#drShare').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(state.shareText); $('#drShare').textContent = 'Kopyalandı ✓'; } catch (_) { $('#drShare').textContent = state.shareText; }
    setTimeout(() => ($('#drShare').textContent = 'Sonucu kopyala'), 2500);
  });
  $('#drImage').addEventListener('click', () => shareImage(state.dailyImage));
  $('#drBack').addEventListener('click', () => { show('lobby'); refreshLobby(); });

  // ---------- Takımlar ve düellolar ----------
  const teamErr = (err) => ($('#teamError').textContent = err.message);
  const dayLabel = (day) => (!day ? '' : day === state.today ? 'Bugün' : 'Yarın');

  async function refreshTeam() {
    try {
      renderTeam(await api('/api/teams/mine'));
    } catch (_) { /* sessiz */ }
  }

  function renderTeam({ team, duels, requests, invites }) {
    $('#teamNone').classList.toggle('hidden', !!team);
    $('#teamInfo').classList.toggle('hidden', !team);
    $('#teamDirCard').classList.toggle('hidden', !!team);
    if (!team) {
      home.team = null; home.duels = []; renderHome();
      loadDirectory();
      if (requests) renderMyRequests({ requests, invites });
      else refreshMyRequests();
      return;
    }
    renderOwnerBox(team);
    state.team = team;
    home.team = team; home.duels = duels || []; renderHome();
    $('#teamName').textContent = team.name;
    $('#teamLeague').textContent = `${team.leagueIcon} ${team.league} · ${team.elo}`;
    $('#teamMeta').textContent = `${team.size}/${team.maxSize} kişi · ${team.wins} galibiyet, ${team.losses} mağlubiyet, ${team.draws} beraberlik`;
    $('#teamCode').value = team.id;
    $('#teamMembers').innerHTML = team.members.map((m) => `<li><div>${esc(m.username)}${m.username === team.owner ? ' 👑' : ''}<span class="sub ${m.played ? 'ok' : 'wait'}">${m.played ? `✓ ${m.points} puan` : m.started ? 'oynuyor…' : 'henüz oynamadı'}</span></div>${team.isOwner && m.username !== state.username ? `<span class="btns"><button class="ghost" data-member="transfer" data-user="${esc(m.username)}">Kaptan yap</button><button class="ghost" data-member="kick" data-user="${esc(m.username)}">Çıkar</button></span>` : ''}</li>`).join('');
    $('#duelForm').classList.toggle('hidden', !team.isOwner);
    loadChat();
    loadNotifications();
    $('#duelList').innerHTML = duels.length ? duels.map((d) => duelRow(team, d)).join('') : '<li class="muted">Henüz düello yok. Kaptan başka bir takıma düello isteyebilir (takımlar aynı büyüklükte olmalı).</li>';
  }

  function duelRow(team, d) {
    const label = `${d.size}vs${d.size}`;
    const mineIsA = d.a.teamId === team.id;
    if (d.status === 'pending') {
      return mineIsA
        ? `<li><span>${label} · ${esc(d.b.name)}'ın yanıtı bekleniyor</span>${team.isOwner ? `<button class="small ghost" data-duel="cancel" data-id="${d.id}">İptal</button>` : ''}</li>`
        : `<li><span>${label} · <b>${esc(d.a.name)}</b> düello istiyor</span>${team.isOwner ? `<span class="duel-actions"><button class="small" data-duel="accept" data-id="${d.id}">Kabul</button><button class="small ghost" data-duel="decline" data-id="${d.id}">Reddet</button></span>` : ''}</li>`;
    }
    if (d.status === 'scheduled' || d.status === 'finished') {
      const played = (s) => s.members.filter((m) => m.played).length;
      const done = d.status === 'finished';
      const outcome = !done ? `${dayLabel(d.day)} · ${played(d.a) + played(d.b)}/${d.size * 2} oynadı` : d.result.winner === 'draw' ? 'Berabere' : d.result.winner === team.id ? 'Kazandınız 🏆' : 'Kaybettiniz';
      return `<li><span>${esc(d.a.name)} <b>${d.a.score}</b> – <b>${d.b.score}</b> ${esc(d.b.name)}</span><span class="muted">${outcome}</span></li>`;
    }
    return `<li class="muted"><span>${esc(d.a.name)} – ${esc(d.b.name)}</span><span>${d.status === 'declined' ? 'reddedildi' : 'iptal edildi'}</span></li>`;
  }

  // ----- Takım sohbeti, bildirimler, rakip bul -----
  async function loadChat() {
    if (!state.team) return;
    try {
      const { messages } = await api('/api/teams/chat');
      const log = $('#tChatLog');
      const atBottom = log.scrollTop + log.clientHeight >= log.scrollHeight - 30;
      log.innerHTML = messages.length
        ? messages.map((m) => m.system ? `<li class="sys">${esc(m.text)}</li>` : `<li class="${m.user === state.username ? 'mine' : ''}"><b>${esc(m.user)}</b> ${esc(m.text)}<span class="muted">${new Date(m.at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</span></li>`).join('')
        : '<li class="sys">Henüz mesaj yok. İlk mesajı sen yaz!</li>';
      if (atBottom) log.scrollTop = log.scrollHeight;
      $('#tChatBadge').classList.add('hidden');
    } catch (_) { /* sessiz */ }
  }
  $('#tChatForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = new FormData(e.target).get('text');
    e.target.reset();
    try { await api('/api/teams/chat', { text }); loadChat(); } catch (err) { $('#tChatLog').insertAdjacentHTML('beforeend', `<li class="sys error">${esc(err.message)}</li>`); }
  });
  $('#findRivalBtn').addEventListener('click', () => teamAction('/api/teams/find-rival', {}));

  async function loadNotifications() {
    try {
      const { count, items } = await api('/api/notifications');
      $('#notifCard').classList.toggle('hidden', !count);
      $('#notifList').innerHTML = items.map((i) => `<li>${{ invite: '✉️', request: '🙋', duel: '⚔️', play: '⏰', chat: '💬' }[i.kind] || '•'} ${esc(i.text)}</li>`).join('');
    } catch (_) { /* sessiz */ }
  }
  setInterval(() => {
    if (!state.token || $('#view-lobby').classList.contains('hidden')) return;
    loadChat();
    loadNotifications();
  }, 6000);

  // ----- Takım bulma: dizin, istekler, davetler, ayarlar -----
  const joinModeText = { open: 'Herkes katılabilir', request: 'İstekle', closed: 'Kapalı' };

  async function loadDirectory(q = '') {
    try {
      const list = await api(`/api/teams/directory?q=${encodeURIComponent(q)}`);
      $('#teamDir').innerHTML = list.length
        ? list.map((t) => `<li><div><b>${esc(t.name)}</b> ${t.leagueIcon} ${esc(t.league)} · ${t.elo}
            <span class="sub">${t.size}/5 üye · ${t.free} boş yer · ${esc(joinModeText[t.joinMode])} · kaptan ${esc(t.owner)}</span>
            ${t.description ? `<span class="sub">“${esc(t.description)}”</span>` : ''}</div>
            <span class="btns"><button data-dir="${esc(t.id)}" ${t.requested ? 'disabled' : ''}>${t.requested ? 'İstek gönderildi' : t.joinMode === 'open' ? 'Katıl' : 'İstek gönder'}</button></span></li>`).join('')
        : `<li class="muted">${q ? 'Aramana uyan takım yok.' : 'Şu an boş yeri olan takım yok. Kendi takımını kur, arkadaşlarını davet et!'}</li>`;
    } catch (_) { /* sessiz */ }
  }

  function renderMyRequests({ requests, invites }) {
    $('#myRequestsBox').classList.toggle('hidden', !requests.length && !invites.length);
    $('#myInvites').innerHTML = invites.length
      ? invites.map((i) => `<li><div><b>${esc(i.teamName)}</b> seni davet etti<span class="sub">${i.size}/5 üye · ${i.leagueIcon} ${esc(i.league)} · kaptan ${esc(i.owner)}</span></div><span class="btns"><button data-req="accept" data-id="${i.id}">Kabul</button><button class="ghost" data-req="decline" data-id="${i.id}">Reddet</button></span></li>`).join('')
      : '<li class="muted">Bekleyen davet yok.</li>';
    $('#myRequests').innerHTML = requests.length
      ? requests.map((r) => `<li><div><b>${esc(r.teamName)}</b><span class="sub">kaptanın yanıtı bekleniyor</span></div><span class="btns"><button class="ghost" data-req="cancel" data-id="${r.id}">İptal</button></span></li>`).join('')
      : '<li class="muted">Bekleyen isteğin yok.</li>';
  }

  async function refreshMyRequests() {
    try { renderMyRequests(await api('/api/requests/mine')); } catch (_) { /* sessiz */ }
  }

  function renderOwnerBox(team) {
    $('#teamOwnerBox').classList.toggle('hidden', !team.isOwner);
    if (!team.isOwner) return;
    $('#teamSettingsForm [name=joinMode]').value = team.joinMode;
    if (document.activeElement !== $('#teamSettingsForm [name=description]')) $('#teamSettingsForm [name=description]').value = team.description;
    $('#reqBadge').textContent = team.requests.length;
    $('#reqBadge').classList.toggle('hidden', !team.requests.length);
    $('#teamRequests').innerHTML = team.requests.length
      ? team.requests.map((r) => `<li><div><b>${esc(r.username)}</b> ${r.leagueIcon || ''} ${esc(r.league || '')} · ELO ${r.elo ?? '-'}
          <span class="sub">${r.matches ?? 0} maç · ${r.wins ?? 0} galibiyet${r.streak ? ` · 🔥 ${r.streak} gün seri` : ''}</span>
          ${r.message ? `<span class="sub">“${esc(r.message)}”</span>` : ''}</div>
          <span class="btns"><button data-req="accept" data-id="${r.id}">Kabul</button><button class="ghost" data-req="decline" data-id="${r.id}">Reddet</button></span></li>`).join('')
      : `<li class="muted">${team.free ? 'Bekleyen istek yok.' : 'Takımın dolu.'}</li>`;
    $('#teamInvitesSent').innerHTML = team.invites.map((i) => `<li><span>${esc(i.username)} davet edildi</span><span class="btns"><button class="ghost" data-req="cancel" data-id="${i.id}">Geri çek</button></span></li>`).join('');
  }

  $('#teamDir').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-dir]');
    if (!b || b.disabled) return;
    $('#teamError').textContent = '';
    try {
      const res = await api(`/api/teams/${b.dataset.dir}/request`, { message: $('#reqNote').value });
      $('#reqNote').value = '';
      if (res.joined) { sfx.play('win'); await refreshTeam(); } else { sfx.play('click'); loadDirectory($('#teamSearchForm [name=q]').value); refreshMyRequests(); }
    } catch (err) { $('#teamError').textContent = err.message; }
  });
  $('#teamSearchForm').addEventListener('submit', (e) => { e.preventDefault(); loadDirectory(new FormData(e.target).get('q')); });

  async function reqAction(e) {
    const b = e.target.closest('[data-req]');
    if (!b) return;
    $('#teamError').textContent = '';
    try {
      renderTeam(await api(`/api/requests/${b.dataset.id}/${b.dataset.req}`, {}));
      refreshDaily();
    } catch (err) { teamErr(err); refreshTeam(); }
  }
  ['#teamRequests', '#teamInvitesSent', '#myInvites', '#myRequests'].forEach((s) => $(s).addEventListener('click', reqAction));

  $('#teamMembers').addEventListener('click', (e) => {
    const b = e.target.closest('[data-member]');
    if (b) teamAction(`/api/teams/${b.dataset.member}`, { username: b.dataset.user });
  });
  $('#teamSettingsForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    teamAction('/api/teams/settings', { joinMode: f.get('joinMode'), description: f.get('description') });
  });
  $('#inviteForm').addEventListener('submit', (e) => { e.preventDefault(); teamAction('/api/teams/invite', { username: new FormData(e.target).get('username') }); e.target.reset(); });

  async function teamAction(path, body) {
    $('#teamError').textContent = '';
    try { renderTeam(await api(path, body || {})); refreshDaily(); } catch (err) { teamErr(err); }
  }
  $('#teamCreateForm').addEventListener('submit', (e) => { e.preventDefault(); teamAction('/api/teams', { name: new FormData(e.target).get('name') }); e.target.reset(); });
  $('#teamJoinForm').addEventListener('submit', (e) => { e.preventDefault(); teamAction('/api/teams/join', { code: new FormData(e.target).get('code') }); e.target.reset(); });
  $('#duelForm').addEventListener('submit', (e) => { e.preventDefault(); teamAction('/api/duels', { opponentCode: new FormData(e.target).get('opponentCode') }); e.target.reset(); });
  $('#duelList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-duel]');
    if (b) teamAction(`/api/duels/${b.dataset.id}/${b.dataset.duel}`);
  });
  $('#teamLeaveBtn').addEventListener('click', async () => {
    $('#teamError').textContent = '';
    try { await api('/api/teams/leave', {}); renderTeam({ team: null }); } catch (err) { teamErr(err); }
  });
  $('#copyTeamCode').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#teamCode').value); $('#copyTeamCode').textContent = 'Kopyalandı ✓'; } catch (_) { $('#teamCode').select(); }
    setTimeout(() => ($('#copyTeamCode').textContent = 'Kodu kopyala'), 2000);
  });

  // ---------- Ses ----------
  const renderMute = () => {$('#muteBtn').textContent=sfx.muted?'🔇':'🔊';window.ArenaAtmosphere.setMuted(sfx.muted);};
  $('#atmosphereBtn').addEventListener('click',async()=>{const b=$('#atmosphereBtn');b.disabled=true;try{const on=await window.ArenaAtmosphere.toggle();b.setAttribute('aria-pressed',String(on));b.textContent=on?'Atmosfer açık':'Atmosfer kapalı';}finally{b.disabled=false;}});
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

  let teamPick = []; // karşılaştırma için seçilen takım kimlikleri
  function renderTeamBoard(board) {
    $('#boardHead').innerHTML = '<tr><th>#</th><th>Takım</th><th>Lig</th><th>ELO</th><th>Bugün ⌀</th><th>Hafta ⌀</th><th>G-M-B</th></tr>';
    $('#leaderboard').innerHTML = board.length
      ? board.map((t, i) => `<tr class="team-row ${teamPick.includes(t.id) ? 'me' : ''}" data-team="${esc(t.id)}"><td>${i + 1}</td><td>${esc(t.name)} <span class="muted">(${t.size})</span></td><td>${t.leagueIcon} ${esc(t.league)}</td><td>${t.elo}</td><td>${t.todayAvg}</td><td>${t.weekAvg}</td><td>${t.wins}-${t.losses}-${t.draws}</td></tr>`).join('')
      : '<tr><td colspan="7" class="muted">Henüz takım yok.</td></tr>';
    if (!$('#teamCompare').innerHTML) $('#teamCompare').innerHTML = '<p class="muted">Bir takıma tıkla: profilini gör. İkinci bir takıma da tıklarsan yan yana karşılaştırılır.</p>';
  }

  async function showTeamPanel() {
    const box = $('#teamCompare');
    try {
      if (teamPick.length === 2) {
        const c = await api(`/api/teams/compare?a=${encodeURIComponent(teamPick[0])}&b=${encodeURIComponent(teamPick[1])}`);
        const mark = (m, side) => (m.winner === side ? ' class="win"' : '');
        box.innerHTML = `<h3>${esc(c.a.name)} ⚔️ ${esc(c.b.name)}</h3>
          <table class="table compare"><thead><tr><th></th><th>${esc(c.a.name)}</th><th>${esc(c.b.name)}</th></tr></thead><tbody>
          ${c.metrics.map((m) => `<tr><td>${m.label}</td><td${mark(m, 'a')}>${m.a}</td><td${mark(m, 'b')}>${m.b}</td></tr>`).join('')}
          <tr><td>Aralarındaki düellolar</td><td colspan="2">${c.headToHead.a} - ${c.headToHead.draws} - ${c.headToHead.b} <span class="muted">(G-B-G)</span></td></tr></tbody></table>`;
      } else if (teamPick.length === 1) {
        const t = await api(`/api/teams/${encodeURIComponent(teamPick[0])}/profile`);
        box.innerHTML = `<h3>${t.leagueIcon} ${esc(t.name)}</h3>
          <p class="muted">${esc(t.description || 'Açıklama yok.')} · Kaptan: ${esc(t.owner)} · ${t.size}/5 üye${t.free ? ` · ${t.free} boş yer` : ''}</p>
          <p>ELO <b>${t.elo}</b> · ${t.wins}G ${t.losses}M ${t.draws}B · Galibiyet %${t.winRate} · Bugün ⌀ ${t.todayAvg} · Hafta ⌀ ${t.weekAvg}</p>
          <ul class="list">${t.members.map((m) => `<li><span>${m.owner ? '👑 ' : ''}${esc(m.username)} <span class="muted">${m.leagueIcon || ''} ${m.elo || ''}</span></span><span class="muted">bugün ${m.today} · hafta ${m.weeklyPoints}</span></li>`).join('')}</ul>
          <p class="muted">Karşılaştırmak için başka bir takıma tıkla.</p>`;
      } else box.innerHTML = '';
    } catch (err) { box.textContent = err.message; }
  }

  $('#leaderboard').addEventListener('click', (e) => {
    const row = e.target.closest('tr[data-team]');
    if (!row || boardPeriod !== 'teams') return;
    const id = row.dataset.team;
    teamPick = teamPick.includes(id) ? teamPick.filter((x) => x !== id) : [...teamPick, id].slice(-2);
    row.parentElement.querySelectorAll('tr').forEach((r) => r.classList.toggle('me', teamPick.includes(r.dataset.team)));
    showTeamPanel();
  });

  function renderBoard(board) {
    if (boardPeriod === 'teams') return renderTeamBoard(board);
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

  // ---------- Arena ----------
  async function refreshArena(){
    refreshCups();
    try{
      const a=await api('/api/arena'),p=a.profile;
      $('#arenaProfile').innerHTML='<div class="arena-rank">'+esc(p.rank)+' · '+p.rating+' Elo</div>'+heroLevelHtml(p.hero)+'<p>'+p.badges.map(esc).join(' · ')+'</p>';
      $('#arenaCoach').innerHTML=a.coaching.length?a.coaching.map(c=>'<p>'+esc(c.category)+' · %'+c.accuracy+'</p>').join(''):'İlk maçından sonra öneriler burada.';
      $('#arenaFriends').innerHTML=p.friends.length?p.friends.map(f=>'<div class="friend"><span class="avatar sm">'+esc(f.slice(0,1).toLocaleUpperCase('tr'))+'</span><b>'+esc(f)+'</b></div>').join(''):'<p class="muted">Henüz arkadaşın yok. Aşağıdan istek gönder.</p>';
      $('#arenaRequests').replaceChildren(...a.requests.map(r=>{const b=document.createElement('button');b.textContent=r.from+' · Kabul et';b.onclick=async()=>{try{await api('/api/arena/accept',{id:r.id});await refreshArena();}catch(e){$('#arenaStatus').textContent=e.message;}};return b;}));
    }catch(e){$('#arenaStatus').textContent=e.message;}
  }
  $('#friendForm').addEventListener('submit',async e=>{e.preventDefault();try{await api('/api/arena/friends',{username:new FormData(e.target).get('username')});$('#arenaStatus').textContent='İstek gönderildi.';e.target.reset();}catch(err){$('#arenaStatus').textContent=err.message;}});
  if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});


  async function refreshCups() {
    try {
      const cups = await api('/api/tournaments');
      $('#cups').replaceChildren(...cups.map(cup => {
        const card = makeEl('article', undefined, 'cup-item');
        const status = cup.champion ? 'Şampiyon · ' + cup.champion
          : cup.status === 'open' ? cup.players.length + ' / ' + cup.size + ' oyuncu' : 'Turnuva sürüyor';
        card.append(makeEl('h3', cup.name), makeEl('p', status, 'muted'));
        if (cup.rounds.length) {
          const bracket = makeEl('div', undefined, 'cup-bracket');
          for (const [i, round] of cup.rounds.entries()) {
            const column = makeEl('details', undefined, 'cup-round');
            column.open = true;
            column.append(makeEl('summary', round.length === 1 ? 'Final' : (i + 1) + '. tur'));
            column.dataset.round=String(i+1);
            for (const match of round) {
              const box = makeEl('div', undefined, 'cup-match');
              box.dataset.status=match.winner?'complete':'pending';
              for (const name of match.players) {
                box.append(makeEl('div', (match.winner === name ? '✓ ' : '') + name, match.winner === name ? 'champ' : ''));
              }
              column.append(box);
            }
            bracket.append(column);
          }
          card.append(bracket);
        }
        const join = cup.status === 'open' && !cup.players.includes(state.username);
        const play = cup.status === 'playing' && cup.rounds.at(-1).some(match => !match.winner && match.players.includes(state.username));
        if (join || play) {
          const button = makeEl('button', join ? 'Katıl' : 'Maçı oyna');
          button.onclick = async () => {
            button.disabled = true;
            $('#cupStatus').textContent = '';
            try {
              if (join) {
                await api('/api/tournaments/join', { id: cup.id });
                await refreshCups();
                $('#cupStatus').textContent = 'Turnuvaya katıldın.';
              } else await emit('tournament:play', { id: cup.id });
            } catch (error) { $('#cupStatus').textContent = error.message; }
            finally { button.disabled = false; }
          };
          card.append(button);
        }
        return card;
      }));
    } catch (error) { $('#cupStatus').textContent = error.message; }
  }
  $('#cupForm').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target);try{await api('/api/tournaments',{name:f.get('name'),size:f.get('size')});e.target.reset();await refreshCups();}catch(err){$('#cupStatus').textContent=err.message;}});
  async function refreshClanCup() {
    const list = $('#clanRanks');
    const user = state.username;
    try {
      const cup = await api('/api/teams/weekly-cup');
      if (user !== state.username) return;
      const date = day => new Date(day).toLocaleDateString('tr-TR', {day:'numeric',month:'long',timeZone:'UTC'});
      $('#clanDates').textContent = date(cup.monday) + ' – ' + date(cup.sunday) + ' · Türkiye saati';
      list.replaceChildren(...cup.leaders.map(row => {
        const li = document.createElement('li');
        li.classList.toggle('mine',row.mine);
        li.append(makeEl('b',row.rank+'. '+row.name),makeEl('small',row.played+' maç'),makeEl('strong',row.points+' puan'));
        return li;
      }));
      if (!cup.leaders.length) list.append(makeEl('li','İlk düelloyu tamamla, haftanın sıralamasını başlat.'));
      $('#clanChampions').textContent = cup.previous.length ? 'Geçen haftanın zirvesi · '+cup.previous.map(row=>row.name).join(', ')+(cup.championCount>3?' ve '+(cup.championCount-3)+' takım daha':'') : '';
    } catch {
      list.replaceChildren(makeEl('li','Kupa sıralaması alınamadı.'));
      $('#clanChampions').textContent='';
    }
  }

  async function refreshLobby() {
    if (uxArea==='compete') refreshClanCup();
    refreshArena();
    refreshSeason();
    refreshRadarTopics().then(refreshPersonal);
    loadCampaign();
    try {
      const [me, board, history] = await Promise.all([api('/api/me'), api(boardPeriod === 'teams' ? '/api/teams/leaderboard' : `/api/leaderboard?period=${boardPeriod}`), api('/api/history')]);
      home.me = me; renderHome();
      const s = me.stats;
      $('#myStats').innerHTML = `
        <div><b>${me.leagueIcon}</b>${esc(me.league)} · ${s.elo}</div>
        <div><b>${s.points}</b>Puan</div>
        <div><b>${s.matches}</b>Maç</div>
        <div><b>${s.wins}</b>Galibiyet</div>
        <div><b>${s.answered ? Math.round((s.correct / s.answered) * 100) : 0}%</b>İsabet</div>`;
      renderBoard(board);
      refreshDaily();
      refreshTeam();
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

  async function refreshSeason(){try{const s=await api('/api/season');$('#seasonTitle').textContent=s.name;$('#seasonMeta').textContent=`${s.me.points} sezon puanı · ${s.me.matches} maç · ${s.endsAt.slice(0,10)} tarihine kadar`;$('#seasonBoard').replaceChildren(...s.leaders.slice(0,5).map((r,i)=>{const li=document.createElement('li');li.textContent=`${i+1}. ${r.username} · ${r.points} puan`;return li;}));}catch(e){$('#seasonMeta').textContent='Sezon bilgisi alınamadı.';}}
  const radarRequested=new URLSearchParams(location.search).get('game');
  let radarLoaded=false;
  async function refreshRadarTopics(){if(radarLoaded)return;try{const topics=await api('/api/radar/topics');const select=$('#radarTopic');for(const t of topics){const o=document.createElement('option');o.value=t.id;o.textContent=t.title+' · '+t.questions+' soru';select.append(o);}if(topics.some(t=>t.id===radarRequested))select.value=radarRequested;$('#radarPlay').disabled=!select.value;radarLoaded=true;}catch{ $('#radarStatus').textContent='Oyun konuları alınamadı.'; }}
  $('#radarTopic').addEventListener('change',()=>{$('#radarPlay').disabled=!$('#radarTopic').value;});
  $('#radarPlay').addEventListener('click',async()=>{try{await emit('room:create',{mode:'solo',variant:'classic',topic:$('#radarTopic').value});}catch(e){$('#radarStatus').textContent=e.message;}});
  const makeEl=(tag,txt,cls)=>{const el=document.createElement(tag);if(txt!==undefined)el.textContent=txt;if(cls)el.className=cls;return el;};
  let personalChoices=null,personalBusy=false,personalVersion=0,personalUser=null;
  async function refreshPersonal(){
    if(personalUser!==state.username){personalUser=state.username;personalChoices=null;$('#favoriteChoices').replaceChildren();}
    if(personalBusy)return;const v=++personalVersion;
    try{const p=await api('/api/personalization');if(v!==personalVersion)return;renderPersonal(p);state.avatar=p.profile?.avatar;window.ArenaHero?.load(api,{avatar:p.profile?.avatar,username:state.username});}catch(e){$('#personalStatus').textContent='Kişisel alan yüklenemedi.';}
  }
  function renderPersonal(p){
    const task=p.missions.find(m=>m.value<m.target);
    $('#launchMission').textContent=task?task.name+' · '+task.value+'/'+task.target:'Görevler tamamlandı';
    const bar=$('#launchBar');
    bar.hidden=!task;
    if(task){bar.max=task.target;bar.value=task.value;}
    const topics=[...$('#radarTopic').options].filter(o=>o.value);
    const strongest=p.skills.filter(s=>s.total>0).sort((a,b)=>b.correct-a.correct)[0];
    $('#personalTitle').textContent='Hoş geldin, '+state.username;
    $('#personalSummary').textContent=p.rank+' sezon ligi · '+(strongest?'En güçlü alanın: '+strongest.name:'İlk maçınla uzmanlığını keşfet');
    $('#favoriteGames').replaceChildren(...p.favorites.map(id=>{const b=makeEl('button',topics.find(o=>o.value===id)?.textContent.split(' · ')[0]||id,'ghost');b.onclick=async()=>{try{await emit('room:create',{mode:'solo',variant:'classic',topic:id});}catch(e){$('#personalStatus').textContent=e.message;}};return b;}));
    if(!personalChoices||!$('#favoriteChoices').children.length){personalChoices=new Set(p.favorites);$('#favoriteChoices').replaceChildren(...topics.map(o=>{const l=makeEl('label',undefined,'favorite-choice');const x=document.createElement('input');x.type='checkbox';x.value=o.value;x.checked=personalChoices.has(o.value);x.onchange=()=>{if(x.checked&&personalChoices.size>=5){x.checked=false;return;}if(x.checked)personalChoices.add(o.value);else personalChoices.delete(o.value);};l.append(x,document.createTextNode(o.textContent.split(' · ')[0]));return l;}));}
    window.ArenaShowcase.profile($('#playerShowcase'),p);
    window.ArenaShowcase.collection($('#avatarCollection'),p.profile?.avatar,savePersonal);
    window.ArenaWorld.mastery($('#skillTree'),p.skills,state.username);
    $('#recentGames').replaceChildren(...p.recent.map(r=>makeEl('span',r.outcome+' · '+r.points+' puan · '+r.variant,'recent-chip')));
    window.ArenaBattle.pass($('#battlePass'),p.pass);
    $('#seasonMissions').replaceChildren(...p.missions.map(m=>{const a=makeEl('div',undefined,'mission');a.append(makeEl('span',m.name+' · '+Math.min(m.value,m.target)+'/'+m.target));const bar=document.createElement('progress');bar.max=m.target;bar.value=m.value;a.append(bar);return a;}));
    const inventory = $('#seasonRewards');
    const focused = inventory.contains(document.activeElement) ? document.activeElement.dataset.cosmetic : null;
    $('#rewardInventoryStatus').textContent = p.rewards.filter(item => item.unlocked).length + ' / ' + p.rewards.length + ' görünüm açık';
    inventory.replaceChildren(...p.rewards.map(item => {
      const button = makeEl('button', undefined, 'inventory-item');
      button.type = 'button';
      button.dataset.cosmetic = item.id;
      button.disabled = !item.unlocked;
      const selected = item.id === p.equipped;
      button.setAttribute('aria-pressed', String(selected));
      button.append(makeEl('span', undefined, 'inventory-frame'), makeEl('b', item.name),
        makeEl('small', selected ? 'Kuşanıldı' : item.unlocked ? 'Kuşan' : item.points + ' sezon puanı'));
      button.onclick = () => savePersonal({ equipped: item.id });
      return button;
    }));
    if (focused) [...inventory.children].find(button => button.dataset.cosmetic === focused)?.focus({ preventScroll: true });
    $('#homeMe').dataset.cosmetic=p.equipped;
  }
  async function savePersonal(data){if(personalBusy)return;personalBusy=true;++personalVersion;try{const p=await api('/api/personalization',data);personalChoices=null;renderPersonal(p);$('#personalStatus').textContent='Kaydedildi.';}catch(e){$('#personalStatus').textContent=e.message;}finally{personalBusy=false;}}
  $('#favoriteSave').addEventListener('click',()=>savePersonal({favorites:[...(personalChoices||[])]}));
  $('#fullGame').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else $('#feedback').textContent='Bu tarayıcı tam ekranı desteklemiyor.';}catch{$('#feedback').textContent='Tam ekran açılamadı.';}});
  let haptic=localStorage.getItem('oyunbilgi.haptic')==='1';
  function paintHaptic(){const b=$('#hapticToggle');b.textContent=haptic?'Titreşim açık':'Titreşim kapalı';b.setAttribute('aria-pressed',String(haptic));}
  function vibrate(pattern){if(haptic&&navigator.vibrate)navigator.vibrate(pattern);}
  $('#hapticToggle').addEventListener('click',()=>{haptic=!haptic;localStorage.setItem('oyunbilgi.haptic',haptic?'1':'0');paintHaptic();vibrate(25);});paintHaptic();
  $('#sessionLeave').before(document.querySelector('.mobile-game-tools')); // oyun kontrolleri sahnenin üstündeki HUD şeridinde
  function matchPlayer(member, { host, showRecord = false } = {}) {
    const player = makeEl('li', undefined, 'match-player');
    const portrait = makeEl('span', undefined, 'match-portrait');
    player.dataset.cosmetic = member.card?.cosmetic || 'bronze';
    const identity = makeEl('div', undefined, 'match-player-identity');
    const mine = member.username === state.username;
    player.classList.toggle('is-local', mine);
    window.ArenaShowcase.portrait(portrait, member.username, member.card?.avatar);
    identity.append(makeEl('b', member.username));
    if (member.card?.elo != null) {
      identity.append(makeEl('small', [member.card.league, member.card.elo + ' Elo'].filter(Boolean).join(' · ')));
    }
    if (showRecord && member.card?.winRate != null) {
      identity.append(makeEl('small', '%' + member.card.winRate + ' galibiyet'));
    }
    player.append(portrait, identity);
    const roles = [mine && 'Sen', member.username === host && 'Oda sahibi'].filter(Boolean);
    if (roles.length) player.append(makeEl('span', roles.join(' · '), 'match-player-role'));
    return player;
  }

  function showIntro({ teams, mode, ms }) {
    const root = $('#introPlayers');
    root.replaceChildren();
    const royale = mode === 'royale';
    root.classList.toggle('solo-room', royale);
    $('#introMode').textContent = modeNames.get(state.lastVariant) || 'Oyunbilgi Arena';
    $('#view-intro').style.setProperty('--intro-duration', ms + 'ms');
    if (royale) {
      const roster = makeEl('ul', undefined, 'royale-roster');
      roster.append(...teams.flatMap(team => team.members.map(member => matchPlayer(member, { showRecord: true }))));
      root.append(roster);
    } else {
      for (const team of teams) {
        if (root.childElementCount) root.append(makeEl('span', 'VS', 'match-versus'));
        const group = makeEl('section', undefined, 'team match-team');
        group.dataset.side = team.id;
        const roster = makeEl('ul');
        roster.append(...team.members.map(member => matchPlayer(member, { showRecord: true })));
        group.append(makeEl('h3', team.name), roster);
        root.append(group);
      }
    }
    show('intro');
    $('#introTitle').focus({ preventScroll: true });
  }
  let lastRooms = [];
  function renderRooms(rooms) {
    if (rooms) lastRooms = rooms;
    const q = $('#roomSearch').value.trim().toLocaleLowerCase('tr');
    const list = lastRooms.filter((r) => !q || `${r.host} ${r.modeLabel} ${r.code}`.toLocaleLowerCase('tr').includes(q));
    $('#roomList').innerHTML = list.length
      ? list.map((r) => `<tr><td><b>${esc(r.host)}</b> odası <span class="muted">#${esc(r.code)}</span></td><td>${esc(r.modeLabel)}</td><td>${r.players} / ${r.capacity}</td>
          <td><button class="join-btn" data-join="${esc(r.code)}" ${r.players >= r.capacity ? 'disabled' : ''}>Katıl ›</button></td></tr>`).join('')
      : `<tr><td colspan="4" class="muted">${q ? 'Aramana uyan oda yok.' : 'Açık oda yok. Yukarıdan yeni bir tane kur!'}</td></tr>`;
  }
  $('#roomSearch').addEventListener('input', () => renderRooms());

  $('#roomList').addEventListener('click', (e) => {
    const code = e.target.dataset.join;
    if (code) joinRoom(code);
  });

  let uxJoining=false;
  async function uxRoomAction(action){if(uxJoining)return;uxJoining=true;const buttons=[...document.querySelectorAll('.mode,#quickForm button,#joinForm button,#heroPlay')];buttons.forEach(b=>b.disabled=true);$('#lobbyError').textContent='Bağlanıyor…';try{await action();$('#lobbyError').textContent='';}catch(err){$('#lobbyError').textContent=err.message;uxNavigate('playCard');}finally{uxJoining=false;buttons.forEach(b=>b.disabled=false);}}
  document.querySelectorAll('.mode').forEach((b) =>
    b.addEventListener('click', async () => {
      await uxRoomAction(()=>emit('room:create',{mode:$('#variant').value==='royale'?'royale':b.dataset.mode,variant:$('#variant').value,bossId:$('#bossChoice').value}));
    })
  );

  // Özel oda: iki takımın boyutu farklı olabilir (1vs5, 3vs300...). Sınırı sunucu denetler.
  $('#customRoomForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const a = Math.trunc(Number($('#customA').value)), b = Math.trunc(Number($('#customB').value));
    await uxRoomAction(() => emit('room:create', { mode: `${a}v${b}`, variant: $('#variant').value }));
  });

  $('#quickForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await uxRoomAction(()=>emit('room:quick',{mode:$('#quickMode').value,variant:$('#variant').value}));
  });

  $('#joinForm').addEventListener('submit', (e) => {
    e.preventDefault();
    joinRoom(new FormData(e.target).get('code'));
    e.target.reset();
  });

  async function joinRoom(code) {
    await uxRoomAction(()=>emit('room:join',{code}));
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
    const link = $('#inviteLink');
    try {
      await navigator.clipboard.writeText(link.value);
      $('#roomCopyStatus').textContent = 'Davet linki kopyalandı.';
    } catch (_) {
      $('#inviteDetails').open = true;
      link.focus();
      link.select();
      $('#roomCopyStatus').textContent = 'Davet bağlantısı seçildi. Kopyalayabilirsin.';
    }
  });

  // ---------- Bekleme odası ----------
  function renderRoom(room) {
    const entering = document.body.dataset.view !== 'room';
    const newRoom = state.room?.code !== room.code;
    const pendingSelection = document.activeElement?.closest('#teams [data-team]')?.dataset.team;
    state.room = room;
    state.lastMode = room.mode;
    state.lastVariant = room.variant;
    state.lastTopic = room.topic||null;
    if (room.status !== 'lobby') return;

    const royale = room.mode === 'royale';
    const teams = $('#teams');
    const modeName = modeNames.get(room.variant);
    $('#roomMode').textContent = modeName && modeName !== room.modeLabel ? modeName + ' · ' + room.modeLabel : room.modeLabel;
    $('#roomCode').textContent = room.code;
    $('#roomPopulation').textContent = room.players + ' / ' + room.capacity + ' oyuncu';
    $('#inviteLink').value = `${location.origin}/?oda=${room.code}`;
    if (newRoom) {
      $('#inviteDetails').open = false;
      $('#roomError').textContent = '';
      $('#roomCopyStatus').textContent = '';
    }

    let restoreFocus;
    teams.replaceChildren();
    teams.classList.toggle('solo-room', room.teams.length < 2 || royale);
    if (royale) {
      const box = makeEl('section', undefined, 'team match-team royale-team');
      const roster = makeEl('ul', undefined, 'royale-roster');
      roster.append(...room.teams.flatMap(team => team.members.map(member => matchPlayer(member, { host: room.host }))));
      box.append(makeEl('h3', 'Yarışmacılar'), roster);
      teams.append(box);
    } else {
      const selectedTeam = room.teams.find(team => team.members.some(member => member.username === state.username));
      for (const team of room.teams) {
        if (teams.childElementCount) teams.append(makeEl('span', 'VS', 'match-versus'));
        const group = makeEl('section', undefined, 'team match-team');
        group.dataset.side = team.id;
        const heading = makeEl('h3', team.name);
        heading.tabIndex = -1;
        const header = makeEl('div', undefined, 'match-team-head');
        const teamSize = team.size ?? room.teamSize;
        header.append(heading, makeEl('span', team.members.length + ' / ' + teamSize, 'match-team-count'));
        const roster = makeEl('ul');
        roster.append(...team.members.map(member => matchPlayer(member, { host: room.host })));
        const openSlots = teamSize - team.members.length;
        // Büyük özel odalarda yüzlerce boş satır çizme: birkaçını göster, kalanını tek satırda say.
        const shownSlots = openSlots > 6 ? 5 : openSlots;
        for (let i = 0; i < shownSlots; i++) roster.append(makeEl('li', 'Boş yer', 'slot'));
        if (openSlots > shownSlots) roster.append(makeEl('li', '+' + (openSlots - shownSlots) + ' boş yer', 'slot slot-more'));
        group.append(header, roster);
        if (room.teams.length === 2) {
          const selected = team.id === selectedTeam?.id;
          const action = makeEl('button', selected ? 'Takımın' : openSlots > 0 ? 'Takıma geç' : 'Takım dolu', 'team-pick ghost');
          action.type = 'button';
          action.dataset.team = team.id;
          action.disabled = selected || openSlots === 0;
          action.setAttribute('aria-label', team.name + ' · ' + action.textContent);
          group.append(action);
          if (team.id === pendingSelection) restoreFocus = action.disabled ? heading : action;
        }
        teams.append(group);
      }
    }

    restoreFocus?.focus({ preventScroll: true });
    const isHost = room.host === state.username;
    $('#startBtn').classList.toggle('hidden', !isHost);
    $('#startBtn').disabled = !room.canStart;
    const hint = room.quick
      ? room.players < room.capacity ? 'Oda dolunca maç otomatik başlayacak.' : 'Oda doldu. Maç başlıyor…'
      : isHost
        ? room.canStart ? 'Başlamaya hazır.' : royale ? 'En az iki oyuncu gerekiyor.' : 'Her takımda en az bir oyuncu gerekiyor.'
        : 'Oda sahibinin maçı başlatması bekleniyor.';
    if ($('#startHint').textContent !== hint) $('#startHint').textContent = hint;
    if (entering) {
      show('room');
      $('#roomTitle').focus({ preventScroll: true });
    }
  }

  $('#teams').addEventListener('click', async (e) => {
    const button = e.target.closest('button[data-team]');
    if (!button || button.disabled) return;
    $('#roomError').textContent = '';
    try { await emit('room:team', { team: button.dataset.team }); } catch (err) { $('#roomError').textContent = err.message; }
  });
  $('#startBtn').addEventListener('click', async () => {
    try { await emit('room:start'); } catch (err) { $('#roomError').textContent = err.message; }
  });
  async function leaveSession(button, notice) {
    button.disabled = true;
    notice.textContent = '';
    try {
      if (document.body.dataset.view !== 'daily') await emit('room:leave');
      cancelAnimationFrame(state.timerRaf);
      state.room = null;
      lastScores = null;
      show('lobby');
      uxNavigate('lobbyTop', { focus: true });
      refreshLobby();
    } catch (error) {
      notice.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }

  $('#leaveBtn').addEventListener('click', () => leaveSession($('#leaveBtn'), $('#roomError')));
  $('#sessionLeave').addEventListener('click', () => {
    if (document.body.dataset.view === 'daily' || state.lastMode === 'solo') {
      leaveSession($('#sessionLeave'), $('#sessionNotice'));
    } else {
      const dialog = $('#leaveMatchDialog');
      dialog.returnValue = 'cancel';
      dialog.showModal();
    }
  });
  $('#leaveMatchDialog').addEventListener('close', (event) => {
    if (event.target.returnValue === 'leave') leaveSession($('#sessionLeave'), $('#sessionNotice'));
  });

  // ---------- Oyun ----------
  function renderScores(el, teams, { showAnswered = false } = {}) {
    if(el.id==='scoreboard'){const player=teams.flatMap(t=>t.members).find(m=>m.username===state.username);$('#qPlayerScore').textContent=player?.points??0;}
    const total = teams.reduce((n, t) => n + (t.score || 0), 0);
    el.innerHTML = teams.map((t) => `<div class="score-team ${t.id}">
      <div class="head"><span>${esc(t.name)}</span><span>${t.territories===undefined?t.score:t.territories+' bölge · '+t.score+' puan'}</span></div>
      ${teams.length > 1 ? `<div class="share-bar"><i style="width:${total ? Math.round((t.score / total) * 100) : 50}%"></i></div>` : ''}
      <ul>${t.members.map((m) => `<li><span>${esc(m.username)}${showAnswered && state.answeredBy.has(m.username) ? ' <span class="done">✓</span>' : ''}</span><span>${m.points}${m.lives===undefined?'':` · ${m.eliminated?'Elendi':m.lives+' can'}`}</span></li>`).join('')}</ul>
    </div>`).join('');
  }

  let lastScores = null;

  function scoresFromRoom() {
    if (lastScores) return lastScores;
    return (state.room ? state.room.teams : []).map((t) => ({ ...t, score: 0, members: t.members.map((m) => ({ username: m.username, points: 0 })) }));
  }

  // Keyboard shortcuts only on active question screens, never while typing.
  document.addEventListener('keydown',e=>{if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,textarea,select,[contenteditable]'))return;const view=document.body.dataset.view;if(view!=='game'&&view!=='daily')return;const i='1234'.indexOf(e.key);if(i<0||e.key.length!==1)return;const root=view==='game'?'#options':'#dOptions';const b=document.querySelector(root+' [data-choice="'+i+'"]');if(b&&!b.disabled&&!b.classList.contains('eliminated')){e.preventDefault();b.click();}});
  // ---------- Soru ekranı efektleri ----------
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function burst(el) {
    if (!el || reduceMotion()) return;
    const r = el.getBoundingClientRect();
    const colors = ['#ffb703', '#06d6a0', '#3a86ff', '#ef476f', '#ffd166'];
    for (let i = 0; i < 18; i++) {
      const p = document.createElement('i');
      p.className = 'confetti-bit';
      const a = (Math.PI * 2 * i) / 18 + Math.random() * 0.4;
      const d = 60 + Math.random() * 70;
      p.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;background:${colors[i % colors.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 30}px;--rot:${Math.random() * 540}deg`;
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 900);
    }
  }
  function shake(sel) {
    const el = $(sel);
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }
  function floatPoints(el, text) {
    if (!el) return;
    const r = el.getBoundingClientRect();
    const f = document.createElement('b');
    f.className = 'float-points';
    f.textContent = text;
    f.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top}px`;
    document.body.appendChild(f);
    setTimeout(() => f.remove(), 1100);
  }
  const combo = { n: 0 };
  function setCombo(sel, correct) {
    combo.n = correct ? combo.n + 1 : 0;
    const el = $(sel);
    el.classList.toggle('hidden', combo.n < 2);
    if (combo.n >= 2) {
      el.textContent = `🔥 x${combo.n} combo`;
      el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    }
  }
  /** Cevap sonrası: efekt + "doğru cevap" kartı. */
  function answerFx({ correct, points, timedOut, picked, answerText, cardSel, boxSel, comboSel, localMotion = true }) {
    setCombo(comboSel, correct);
    if (localMotion) {
      if (correct) { burst(picked); floatPoints(picked, `+${points}`); }
      else shake(boxSel);
    }
    const card = $(cardSel);
    card.className = `answer-card ${correct ? 'good' : 'bad'}`;
    card.innerHTML = correct
      ? `✅ <b>Doğru!</b> ${points ? `+${points} puan` : ''}${combo.n >= 2 ? ` · 🔥 ${combo.n} seri` : ''}`
      : `${timedOut ? '⏰ <b>Süre doldu.</b>' : '❌ <b>Yanlış.</b>'} Doğru cevap: <b>${esc(answerText || '')}</b>`;
  }

  function startTimer(durationMs, remainingMs, barSel = '#timerBar') {
    cancelAnimationFrame(state.timerRaf);
    const bar = $(barSel);
    const ring = $(barSel === '#timerBar' ? '#ring' : '#dRing');
    const end = performance.now() + remainingMs;
    let lastSecond = Infinity;
    const tick = () => {
      const left = Math.max(0, end - performance.now());
      const frac = left / durationMs;
      bar.style.width = `${frac * 100}%`;
      bar.style.background = `hsl(${Math.round(frac * 120)}, 85%, 52%)`; // yeşil → sarı → kırmızı
      if (ring) {
        ring.querySelector('.ring-fg').style.strokeDashoffset = String((1 - frac) * 100.53);
        ring.querySelector('b').textContent = Math.ceil(left / 1000);
        ring.style.color = `hsl(${Math.round(frac * 120)}, 85%, 52%)`;
      }
      const urgent = left < 5000 && left > 0;
      bar.classList.toggle('urgent', urgent);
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
    renderSkills();
  }

  // Kahraman yetenekleri (yalnızca Boss Rush). Sunucu kullanımı doğrular; burada düğme durumları tutulur.
  state.skills = { list: [], available: {}, armed: new Set() };
  function renderSkills() {
    const bar = $('#skillBar');
    if (!state.skills.list.length || $('#view-game').dataset.variant !== 'boss') { bar.classList.add('hidden'); return; }
    window.ArenaHero?.matchBar(bar, state.skills.list, { ...state.skills, answered: state.answered }, useSkill);
  }
  async function useSkill(type, btn) {
    try {
      await emit('game:skill', { type });
      state.skills.available[type] = false;
      if (type !== 'time') state.skills.armed.add(type);
      sfx.play('joker');
      vibrate(24);
      window.ArenaAtmosphere?.effect($('#bossWorld'), 'hit', (window.ArenaHero?.names[type] || type).toLocaleUpperCase('tr') + '!');
      renderSkills();
      $('#skillBar [data-skill="' + type + '"]')?.classList.add('cast');
    } catch (err) { $('#feedback').textContent = err.message; }
  }
  function resetSkills() {
    const me = state.room?.teams.flatMap((t) => t.members).find((m) => m.username === state.username);
    const list = me?.card?.hero?.skills || [];
    state.skills = { list, available: Object.fromEntries(list.map((id) => [id, true])), armed: new Set() };
  }

  document.querySelector('#jokers').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-joker]');
    if (!btn || btn.disabled) return;
    const type = btn.dataset.joker;
    try {
      const res = await emit('game:joker', { type });
      state.jokers[type] = false;
      sfx.play('joker');
      btn.classList.add('burst'); setTimeout(() => btn.classList.remove('burst'), 600);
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

  function optionHtml(i, text, disabled) {
    return `<button class="option" data-choice="${i}" ${disabled ? 'disabled' : ''}><span class="opt-letter">${String.fromCharCode(65 + i)}</span><span class="opt-text">${esc(text)}</span></button>`;
  }
  const optText = (b) => (b && (b.querySelector('.opt-text') || b).textContent) || '';

  function hideOptions(hidden) {
    (hidden || []).forEach((i) => {
      const b = document.querySelector(`.option[data-choice="${i}"]`);
      if (b) b.classList.add('eliminated');
    });
  }

  $('#qAudioPlay').addEventListener('click',()=>{if(!state.audioCue)return;window.ArenaMedia?.play(state.audioCue)?.catch(()=>{$('#feedback').textContent='Ses oynatılamadı.';});});
  function renderConquest(data){const team=state.room?.teams.find(t=>t.members.some(m=>m.username===state.username))?.id;window.ArenaWorld.conquest($('#empireMap'),data,{team,select:id=>emit('game:conquest:select',{id,questionId:state.questionId})});}
  function bossObjective(boss) {
    const hp = 'Boss · ' + boss.hp + '/' + boss.maxHP + ' HP';
    if (boss.shield?.active) return hp + ' · Kalkan ' + boss.shield.charge + '/' + boss.shield.needed;
    if (boss.marked) return hp + ' · Gölge mührü';
    return boss.armored ? hp + ' · Zırhlı' : hp;
  }

  const rivals = {classic:'altin',sprint:'buz',marathon:'kristal',media:'golge'};
  function placeChampion(stage,variant,hasMedia) {
    const scene=$('#arenaStage .clash');
    scene.hidden=stage!=='arena'||hasMedia||!Object.hasOwn(rivals,variant);
    if(scene.hidden && stage!=='boss')return;
    const id=$('#heroHub').dataset.heroClass || 'buyucu';
    const source='/arena-7/cast-'+encodeURIComponent(id)+'.webp';
    if(stage==='boss'){
      const ground=$('#bossWorld .boss-stage');
      if(!ground)return;
      let player=ground.querySelector('.champion');
      if(!player){
        player=document.createElement('img');
        player.className='champion';player.alt='';
        ground.prepend(player);
      }
      player.src=source;
    }else{
      scene.querySelector('.champion').src=source;
      scene.querySelector('.guardian').src='/arena-7/rival-'+rivals[variant]+'.webp';
    }
  }
  function onQuestion(q) {
    window.ArenaMedia?.stop();
    state.questionId=q.questionId;
    const variant=q.variant||'classic';
    $('#view-game').dataset.variant=variant;
    show('game');
    window.ArenaAtmosphere.scene('game',variant);
    $('#royaleWorld').classList.toggle('hidden',!q.royaleScores);
    if(q.royaleScores){lastScores=q.royaleScores;window.ArenaShowcase.royale($('#royaleWorld'),q.royaleScores,state.username);}
    $('#bossWorld').classList.toggle('hidden',!q.boss);
    if (q.boss) {
      state.lastBoss = q.boss.id;
      const member = state.room?.teams.flatMap(team => team.members).find(player => player.username === state.username);
      window.ArenaBattle.boss($('#bossWorld'), q.boss, false, member?.card?.expedition);
    }
    $('#enemyWorld').classList.toggle('hidden',!q.enemy);
    if(q.enemy)window.ArenaCampaign?.enemy($('#enemyWorld'),q.enemy,false);
    $('#duelWorld').classList.toggle('hidden',!q.duel);
    if(q.duel)window.ArenaDuel?.render($('#duelWorld'),q.duel,{me:myTeamId()});
    $('#empireMap').classList.toggle('hidden',!q.conquest);
    $('#view-game').classList.toggle('empire-mode',!!q.conquest);
    if(q.conquest)renderConquest(q.conquest);
    const stage = q.conquest ? '' : q.boss ? 'boss' : q.enemy ? 'enemy' : q.duel ? 'duel' : q.royaleScores ? 'royale' : 'arena';
    $('#view-game').dataset.stage = stage;
    placeChampion(stage,variant,Boolean(q.image || q.media || q.audio));
    window.ArenaEight.question(stage,Boolean(q.image || q.media || q.audio));
    delete $('#arenaStage').dataset.series;
    $('#view-game').dataset.solo = String(state.lastMode === 'solo');
    if (q.enemy) $('#sessionMode').textContent = 'Macera';
    $('#arenaStage').classList.toggle('hidden', stage !== 'arena');
    if (stage === 'arena') {
      delete $('#arenaStage').dataset.fx;
      $('#asMode').textContent = (modeNames.get(variant) || 'Arena').toLocaleUpperCase('tr');
      $('#asCategory').textContent = q.category;
      $('#asRound').textContent = `Tur ${q.round} / ${q.roundCount}`;
      if (q.question === 1) state.roundMarks = [];
      stagePips($('#asPips'), q.perRound, q.question - 1, state.roundMarks || []);
    }
    // Görsel/sesli soru: sahne modunda görsel sahnenin ortasında, panelde değil.
    const imageHome = stage === 'arena' ? $('#asCenter') : $('#qText');
    if (stage === 'arena') { if ($('#qImageBox').parentElement !== imageHome) imageHome.prepend($('#qImageBox')); }
    else if ($('#qImageBox').previousElementSibling !== imageHome) imageHome.after($('#qImageBox'));
    requestAnimationFrame(fitStage);
    state.answeredBy = new Set(q.answered || []);
    state.myChoice = null;
    state.answered = state.answeredBy.has(state.username);
    $('#qCategory').textContent = q.category;
    renderTrack($('#qTrack'), q.question, q.perRound);
    $('#qProgress').textContent = `Tur ${q.round}/${q.roundCount} · Soru ${q.question}/${q.perRound}`;
    $('#qText').textContent = q.text;
    const img = $('#qImage');
    $('#qImageFail').classList.add('hidden');
    $('#qImageBox').classList.toggle('hidden', !q.image);
    if (q.image) {
      img.classList.remove('hidden');
      img.onerror = () => { img.classList.add('hidden'); $('#qImageFail').classList.remove('hidden'); };
      img.src = q.image;
    } else img.removeAttribute('src');
    $('#feedback').textContent = '';
    $('#answerCard').className = 'answer-card hidden';
    const eliminated=(q.eliminated||[]).includes(state.username);
    const alreadyAnswered = state.answeredBy.has(state.username)||eliminated;
    state.answered=alreadyAnswered;
    $('#arenaObjective').classList.toggle('hidden',q.bossHP==null&&q.variant!=='royale');
    $('#arenaObjective').textContent=q.boss?bossObjective(q.boss):q.variant==='royale'?(eliminated?'Elendin · maçı izliyorsun':'Battle Royale · iki canını koru'):'';
    $('#qAudioBox').classList.toggle('hidden',!q.audio);
    state.audioCue=q.audio||null;
    $('#qAudioPlay').textContent=q.audio?'▶ Sesli ipucunu dinle':'';
    if(q.variant==='royale'||q.variant==='boss')state.jokers={fifty:false,time:false,skip:false};
    $('#options').innerHTML = q.options.map((o, i) => optionHtml(i, o, alreadyAnswered)).join('');
    if (alreadyAnswered) $('#feedback').textContent = eliminated?'Seyirci modundasın.':'Cevabın alındı, diğerleri bekleniyor…';
    sfx.play('question');
    startTimer(q.durationMs, q.remainingMs);
    renderJokers();
    renderScores($('#scoreboard'), scoresFromRoom(), { showAnswered: true });
  }

  $('#options').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-choice]');
    if (!btn || btn.disabled) return;
    const choice = Number(btn.dataset.choice);
    vibrate(18);
    sfx.play('click');
    document.querySelectorAll('.option').forEach((b) => (b.disabled = true));
    btn.classList.add('picked');
    state.myChoice = choice;
    state.answered = true;
    renderJokers();
    $('#feedback').textContent = 'Cevabın alındı, diğerleri bekleniyor…';
    const questionId = state.questionId;
    try { await emit('game:answer', { choice, questionId }); } catch (err) {
      $('#feedback').textContent = err.message;
      // Oda artık yoksa (maç bitti ya da uzun süre bağlantı yoktu) soru ekranında takılı kalma.
      if (/Bir odada değilsin/.test(err.message)) {
        $('#feedback').textContent = 'Bu maç sona erdi. Lobiden yeni bir maç başlatabilirsin.';
        show('lobby');
        refreshLobby();
        return;
      }
      // Geçici bir hata olduysa (bağlantı koptu vb.) aynı soru sürerken yeniden seçebilsin.
      if (state.questionId === questionId) {
        state.answered = false;
        state.myChoice = null;
        btn.classList.remove('picked');
        document.querySelectorAll('.option:not(.eliminated)').forEach((b) => (b.disabled = false));
        renderJokers();
      }
    }
  });

  function onAnswered({ username }) {
    state.answeredBy.add(username);
    renderScores($('#scoreboard'), scoresFromRoom(), { showAnswered: true });
  }

  function myTeamId(){return state.room?.teams.find(t=>t.members.some(m=>m.username===state.username))?.id;}
  function onReveal({ answer, results, scores, eliminated, conquest, boss, duel, enemy }) {
    if (enemy) window.ArenaCampaign?.enemy($('#enemyWorld'), enemy, true);
    if (duel) window.ArenaDuel?.render($('#duelWorld'), duel, { me: myTeamId(), animate: true });
    if (boss && state.skills.armed.size) {
      const mine = results?.find((r) => r.username === state.username);
      for (const id of mine?.correct ? ['crit', 'pierce'] : ['guard']) state.skills.armed.delete(id);
    }
    if (boss) {
      const arena = $('#bossWorld');
      window.ArenaBattle.boss(arena, boss, true);
      const stage = arena.querySelector('.boss-stage').getBoundingClientRect();
      if (stage.bottom <= 0 || stage.top >= window.innerHeight) {
        const label = boss.impact === 'block' ? 'KALKAN!' : boss.impact === 'shatter' ? 'KALKAN KIRILDI!'
          : boss.impact === 'armor' ? 'ZIRH! −' + boss.damage + ' HP'
          : boss.impact === 'dispel' ? 'MÜHÜR SİLİNDİ!'
          : boss.damage ? 'VURUŞ! −' + boss.damage + ' HP' : 'KARŞI SALDIRI!';
        window.ArenaAtmosphere.effect($('#view-game .question-card'), boss.damage || boss.impact ? 'hit' : 'miss', label);
      }
    }
    if(conquest)renderConquest(conquest);
    window.ArenaMedia?.stop();
    state.audioCue=null;
    $('#qAudioBox').classList.add('hidden');
    if (boss) $('#arenaObjective').textContent = bossObjective(boss);
    if(eliminated?.includes(state.username))$('#arenaObjective').textContent='Elendin · maçı izliyorsun';
    cancelAnimationFrame(state.timerRaf);
    lastScores = scores;
    if(!$('#royaleWorld').classList.contains('hidden'))window.ArenaShowcase.royale($('#royaleWorld'),scores,state.username);
    document.querySelectorAll('.option').forEach((b) => {
      b.disabled = true;
      const i = Number(b.dataset.choice);
      if (i === answer) b.classList.add('correct');
      else if (i === state.myChoice) b.classList.add('wrong');
    });
    const mine = results.find((r) => r.username === state.username);
    const stage = $('#view-game').dataset.stage;
    if (stage === 'arena' && mine) {
      const qn = $('#asPips').querySelector('.now');
      const idx = qn ? [...qn.parentElement.children].indexOf(qn) : -1;
      if (idx >= 0) (state.roundMarks ||= [])[idx] = !!mine.correct;
      stagePips($('#asPips'), $('#asPips').childElementCount, -1, state.roundMarks || []);
      $('#arenaStage').dataset.series=mine.skipped?'skip':mine.correct && combo.n>=1?'combo':'single';
      stageFx($('#arenaStage'), mine.correct || mine.skipped, mine.skipped ? `PAS +${mine.points}` : mine.correct ? `+${mine.points} PUAN` : mine.choice === null ? 'SÜRE DOLDU' : 'YANLIŞ');
    }
    if(mine&&!mine.skipped)window.ArenaEight.answer(mine.correct);
    if(mine&&!mine.skipped){vibrate(mine.correct?35:[35,45,35]);if(stage==='royale')window.ArenaAtmosphere.effect($('#royaleWorld'),mine.correct?'hit':'miss',mine.correct?'+'+mine.points+' PUAN':'CAN KAYBI');else if(conquest)window.ArenaAtmosphere.effect(document.querySelector('.question-card'),mine.correct?'hit':'miss',mine.correct?'+'+mine.points+' PUAN':'SAVUNMA BAŞARISIZ');}
    state.answered = true;
    renderJokers();
    if (mine && mine.correct) { sfx.play('correct'); bump(); } else if (mine && !mine.skipped) sfx.play('wrong');
    if (mine && !mine.skipped) {
      const ab = document.querySelector(`#options [data-choice="${answer}"]`);
      answerFx({ correct: mine.correct, points: mine.points, timedOut: mine.choice === null, picked: document.querySelector(`#options [data-choice="${state.myChoice}"]`) || ab, answerText: optText(ab), cardSel: '#answerCard', boxSel: '.question-card', comboSel: '#combo', localMotion: !boss });
    }
    $('#feedback').textContent = mine && mine.skipped ? `Pas geçtin, +${mine.points} puan.` : !mine || mine.choice === null ? 'Süre doldu!' : mine.correct ? `Doğru! +${mine.points} puan` : 'Yanlış cevap.';
    if (mine && !mine.skipped) $('#feedback').textContent = '';
    if(eliminated?.includes(state.username))$('#feedback').textContent='Elendin. Kalan oyuncuları izleyebilirsin.';
    renderScores($('#scoreboard'), scores);
  }

  function bump() {
    const el = $('#feedback');
    el.classList.remove('pop');
    void el.offsetWidth; // animasyonu yeniden başlat
    el.classList.add('pop');
  }

  function confetti() {
    if (reduceMotion() || document.documentElement.dataset.graphics === 'low') return;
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
    $('#royaleResult').classList.toggle('hidden',summary.mode!=='royale');
    if(summary.mode==='royale')window.ArenaShowcase.royale($('#royaleResult'),summary.teams,state.username,summary.winner);
    $('#empireResult').classList.toggle('hidden',!summary.conquest);
    if(summary.conquest)window.ArenaWorld.conquest($('#empireResult'),summary.conquest);
    const mine = summary.teams.find((t) => t.members.some((m) => m.username === state.username));
    const boss = summary.variant === 'boss';
    const solo = summary.winner === null;
    const draw = summary.winner === 'draw';
    const winningTeam = summary.teams.find(team => team.id === summary.winner);
    const adventure = Boolean(summary.enemy);
    const won = boss ? summary.bossDefeated : adventure ? summary.enemyDefeated : Boolean(winningTeam && winningTeam === mine);
    const outcome = won ? 'win' : draw ? 'draw' : solo && !boss && !adventure ? 'solo' : 'loss';
    const titles = { win: 'Zafer!', draw: 'Berabere', solo: 'Antrenman tamamlandı', loss: 'Mağlubiyet' };
    const title = boss ? won ? 'Boss yenildi!' : 'Boss direndi' : adventure ? (won ? summary.enemy.name + ' yenildi!' : summary.enemy.name + ' direndi') : titles[outcome];
    $('#resultTitle').textContent = title;
    $('#winnerLabel').textContent = adventure ? 'Macera' : modeNames.get(summary.variant) || 'Maç sonucu';
    $('#resultSubtitle').textContent = winningTeam
      ? (summary.mode === 'royale' ? 'Arena şampiyonu · ' : 'Kazanan takım · ') + winningTeam.name
      : summary.totalQuestions + ' soru oynandı';
    $('#winnerBanner').dataset.outcome = outcome;
    window.ArenaEight.end(outcome);
    const duelLine = window.ArenaDuel?.verdict(summary.duel, summary.winner) || '';
    $('#duelVerdict').textContent = duelLine;
    $('#duelVerdict').classList.toggle('hidden', !duelLine);
    state.resultTournament = summary.tournamentId;
    state.resultCampaign = summary.campaign || null;
    $('#rematchBtn').textContent = summary.campaign ? 'Macera haritasına dön' : summary.tournamentId ? 'Turnuvaya dön' : solo ? 'Tekrar oyna' : 'Rövanş odası aç';

    const everyone = summary.teams.flatMap((team) => team.members.map((member) => ({ ...member, team: team.name })));
    const mvp = everyone.slice().sort((a, b) => b.points - a.points || b.correct - a.correct)[0];
    const highlight = $('#mvpCard');
    highlight.replaceChildren();
    highlight.classList.toggle('hidden', !mvp);
    if (mvp) {
      const portrait = makeEl('span', undefined, 'match-portrait');
      window.ArenaShowcase.portrait(portrait, mvp.username, mvp.avatar);
      const info = makeEl('div', undefined, 'result-highlight');
      info.append(makeEl('h3', 'En çok puan alan'), makeEl('b', mvp.username),
        makeEl('span', mvp.points + ' puan · ' + mvp.correct + ' doğru'));
      highlight.append(portrait, info);
    }
    const meNow = everyone.find(member => member.username === state.username);
    const loot = meNow?.expedition;
    const diaryUpdate = loot?.firstVictory || loot?.rewards.length;
    $('#expeditionResult').classList.toggle('hidden', !diaryUpdate);
    $('#expeditionResultText').textContent = !diaryUpdate ? '' : [
      loot.firstVictory ? 'İlk zafer yaratık günlüğüne işlendi.' : '',
      loot.rewards.length ? 'Yeni unvan ve sancak · ' + loot.rewards.join(', ') : '',
    ].filter(Boolean).join(' ');
    const xpGain = meNow?.xp?.xp ?? 0; // sunucunun verdiği gerçek XP (azalan getiri dahil)
    if (meNow?.xp) window.OyunXP?.show(meNow.xp);
    const correct=meNow?.correct??0;
    const total=summary.totalQuestions;
    const hitRate=total?Math.round(100*correct/total):0;
    $('#resultAccuracy').value = hitRate;
    $('#resultInsight').textContent=!total?'':hitRate+'% isabet · '+(correct===total?'Kusursuz maç!':(total-correct)+' soruda puan fırsatı kaldı');
    $('#claimChest').classList.toggle('hidden',!meNow?.reward?.chest);
    $('#resultPoints').textContent = meNow?.points ?? 0;
    $('#resultCorrect').textContent = (meNow?.correct ?? 0) + '/' + summary.totalQuestions;
    $('#xpNum').textContent = '+' + xpGain;
    sfx.play(won || (summary.winner === null && summary.variant!=='boss') ? 'win' : summary.winner === 'draw' ? 'round' : 'lose');
    if (won) {confetti();window.ArenaAtmosphere.effect($('#winnerBanner'),'victory','ZAFER!');}
    renderScores($('#resultScores'), summary.teams);
    const me = mine && mine.members.find((m) => m.username === state.username);
    window.ArenaShop?.rewardLine($('#resultReward'), me?.reward);
    window.ArenaCampaign?.verdict($('#campaignVerdict'), summary.campaign ? me?.campaign : null);
    if (me && me.elo && summary.winner !== null && summary.mode!=='royale' && !summary.asymmetric) {
      const d = me.elo.after - me.elo.before;
      $('#resultElo').innerHTML = `ELO ${me.elo.before} → <b class="elo-num">${me.elo.after}</b> <span class="${d >= 0 ? 'up' : 'down'}">(${d >= 0 ? '+' : ''}${d})</span> · ${esc(me.elo.league)}`;
      const bar = $('#leagueBar');
      bar.classList.remove('hidden');
      const fill = bar.firstElementChild;
      fill.style.transition = 'none';
      fill.style.width = `${leagueProgress(me.elo.before) * 100}%`;
      void fill.offsetWidth;
      fill.style.transition = '';
      fill.style.width = `${leagueProgress(me.elo.after) * 100}%`;
      const up = $('#leagueUp');
      const [bi, ai] = [leagueIdx(me.elo.before), leagueIdx(me.elo.after)];
      up.classList.toggle('hidden', ai === bi);
      if (ai !== bi) {
        const L = LEAGUE_STEPS[ai];
        up.textContent = ai > bi ? `🎉 Lig atladın: ${L[1]} ${L[0]}!` : `Lig değişti: ${L[1]} ${L[0]}. Geri dönebilirsin!`;
        if (ai > bi) { confetti(); sfx.play('win'); }
      }
    } else {
      $('#leagueBar').classList.add('hidden');
      $('#leagueUp').classList.add('hidden');
      $('#resultElo').textContent = summary.variant==='boss'?`Boss HP: ${summary.bossHP}/900 · ELO değişmez.`:summary.mode==='royale'?'Battle Royale · sezon puanı kazanılır, ELO değişmez.':summary.asymmetric?'Özel oda (farklı takım boyutları) · ELO değişmez.':summary.winner===null?'Antrenman maçı, ELO değişmez.':'';
    }
    state.resultImage = { title: title.replace(/ 🏆/, ''), big: String(mine ? mine.score : 0), lines: [me && me.elo && summary.winner !== null && !summary.asymmetric ? `ELO ${me.elo.after} · ${me.elo.league}` : 'Antrenman', mine ? mine.name || '' : ''].filter(Boolean) };
    state.room = null;
    lastScores = null;
    $('#resultTitle').focus({ preventScroll: true });
  }

  $('#resultImage').addEventListener('click', () => shareImage(state.resultImage));
  $('#rematchBtn').addEventListener('click', async () => {
    if (state.resultCampaign) {
      show('lobby');
      uxNavigate('campaignHub', { focus: true });
      loadCampaign();
      return;
    }
    if (state.resultTournament) {
      show('lobby');
      uxNavigate('cupCard', { focus: true });
      refreshCups();
      return;
    }
    try { await emit('room:create', { mode: state.lastMode || 'solo', variant: state.lastMode==='royale'?'royale':(state.lastVariant||'classic'), topic:state.lastTopic||null, bossId:state.lastBoss }); } catch (err) { $('#resultElo').textContent = err.message; }
  });
  $('#claimChest').onclick=()=>{
    show('lobby');
    openHeroTab('treasure');
    refreshLobby();
  };
  $('#backBtn').addEventListener('click', () => {
    show('lobby');
    uxNavigate('lobbyTop', { focus: true });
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
    socket.on('game:start', () => { combo.n=0; $('#combo').classList.add('hidden'); lastScores = null; state.jokers = { fifty: true, time: true, skip: true }; resetSkills(); });
    socket.on('game:jokers', ({ jokers, hidden, skills, armed }) => { state.jokers = jokers; if (skills) { resetSkills(); state.skills.available = skills; state.skills.armed = new Set(armed || []); } hideOptions(hidden); renderJokers(); });
    socket.on('game:extended', ({ by, remainingMs, durationMs }) => {
      startTimer(durationMs, remainingMs);
      if (by !== state.username) $('#feedback').textContent = `${by} süre jokerini kullandı: +5 saniye.`;
    });
    socket.on('game:intro', showIntro);
    socket.on('game:conquest', renderConquest);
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

  // Lobi açıkken günlük durum ve düello sonuçları kendiliğinden tazelensin.
  setInterval(() => { if (state.token && !$('#view-lobby').classList.contains('hidden') && uxArea !== 'personal') refreshLobby(); }, 30000);

  boot();
})();
