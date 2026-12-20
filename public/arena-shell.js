'use strict';
// Oyun kabuğu: sitenin her ekranını bir oyun menüsü gibi gösterir.
// - Arkada sürekli yaşayan bir dünya (bölgeye göre değişen boyalı sahne, sis, kıvılcım, imleçle hafif derinlik)
// - Üstte oyuncu HUD'u (portre, seviye, XP, altın, lig), dişli simgeli ayarlar
// - Emoji yerine çizilmiş menü simgeleri, bölümler arası ekran geçişi
// Oyun mantığına dokunmaz: yalnızca mevcut DOM'u süsler ve /api/profile ile /api/shop'tan okur.
(()=>{
const $=s=>document.querySelector(s);
const NS='http://www.w3.org/2000/svg';
const REDUCED=matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Menü simgeleri (özgün, tek renk, currentColor) ---------- */
const P={
  home:'M12 3 2.5 11h2.8v9.5h5.2v-6h3v6h5.2V11h2.8z',
  play:'M7 4.5v15l12.5-7.5z',
  map:'M3 5.5 8.5 3l7 2.5L21 3v15.5L15.5 21l-7-2.5L3 21zM8.5 3v15.5M15.5 5.5V21',
  daily:'M5 4h14a1.5 1.5 0 0 1 1.5 1.5v14A1.5 1.5 0 0 1 19 21H5a1.5 1.5 0 0 1-1.5-1.5v-14A1.5 1.5 0 0 1 5 4zM3.5 9h17M8 2v4M16 2v4M8.5 15.5l2.3 2.2 4.7-4.7',
  cup:'M7 3h10v5a5 5 0 0 1-10 0zM7 5H3.5v1.5A3.5 3.5 0 0 0 7 10M17 5h3.5v1.5A3.5 3.5 0 0 1 17 10M12 13v4M8 21h8l-1-4H9z',
  social:'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.5-4 3-6 6.5-6s6 2 6.5 6M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14c2 .7 3.2 2.7 3.5 6',
  hero:'M12 2.5l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6-4.5-4.1 6-.7z',
  compass:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z',
  bolt:'M13 2 4.5 13.5H11L10 22l8.5-11.5H12z',
  gear:'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM19.4 13.5l1.6 1.2-1.8 3.1-1.9-.6a7 7 0 0 1-1.7 1l-.4 2h-3.6l-.4-2a7 7 0 0 1-1.7-1l-1.9.6-1.8-3.1 1.6-1.2a7 7 0 0 1 0-2l-1.6-1.2 1.8-3.1 1.9.6a7 7 0 0 1 1.7-1l.4-2h3.6l.4 2a7 7 0 0 1 1.7 1l1.9-.6 1.8 3.1-1.6 1.2a7 7 0 0 1 0 2z',
  shield:'M12 2.5 4 5.5v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10v-6z',
  key:'M14.5 9.5a4.5 4.5 0 1 1-1.3-3.2M13.2 6.3 21 14v3h-3v-2h-2v-2l-2.8-2.8',
  plus:'M12 4v16M4 12h16',
  book:'M4 4.5c3-1 5.5-.5 8 1.5v14c-2.5-2-5-2.5-8-1.5zM20 4.5c-3-1-5.5-.5-8 1.5v14c2.5-2 5-2.5 8-1.5z',
  target:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 12.5a.5.5 0 1 0 0-1 .5.5 0 0 0 0 1z',
  sword:'M20.5 3.5 10 14M20.5 3.5h-4L7.5 12.5M20.5 3.5v4L11.5 16.5M6 13l5 5M8.5 15.5 4 20M3.5 19l1.5 1.5',
  coin:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v10M9.5 9.5c0-1.2 1.1-2 2.5-2s2.5.8 2.5 2-1.1 1.7-2.5 2-2.5.8-2.5 2 1.1 2 2.5 2 2.5-.8 2.5-2',
};
function icon(name,cls='gs-icon'){
  const s=document.createElementNS(NS,'svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('class',cls);s.setAttribute('aria-hidden','true');s.setAttribute('focusable','false');
  const p=document.createElementNS(NS,'path');p.setAttribute('d',P[name]);s.append(p);return s;
}
// Hedef bölüme göre simge
const NAV_ICON={lobbyTop:'home',modesSection:'play',campaignHub:'map',dailyCard:'daily',seasonCard:'cup',teamCard:'social',heroTabs:'hero',radarCard:'compass',playCard:'bolt'};
function swapIcon(btn,name){
  if(!name||btn.querySelector('.gs-icon'))return;
  const old=btn.querySelector(':scope > span[aria-hidden], :scope > .ux-tile-icon');
  const ic=icon(name);
  if(old){old.replaceChildren(ic);old.classList.add('gs-icon-slot');}
  else{
    // Metnin başındaki emojiyi at, simgeyi başa koy
    const first=btn.firstChild;if(first&&first.nodeType===3)first.textContent=first.textContent.replace(/^[^\p{L}\p{N}]+/u,'');
    const slot=document.createElement('span');slot.className='gs-icon-slot';slot.setAttribute('aria-hidden','true');slot.append(ic);btn.prepend(slot);
  }
}
function decorateNav(){
  const fold=$('#navFold');
  const menu=$('#view-lobby');
  const setFold=collapsed=>{
    menu.classList.toggle('compact-nav',collapsed);
    fold.setAttribute('aria-expanded',String(!collapsed));
    fold.setAttribute('aria-label',collapsed?'Menüyü genişlet':'Menüyü daralt');
  };
  for(const button of document.querySelectorAll('#sideNav button:not(#navFold)')){
    button.title ||= button.textContent.trim();
  }
  setFold(localStorage.getItem('arena.compact')==='1');
  fold.onclick=()=>{
    const compact=!menu.classList.contains('compact-nav');
    setFold(compact);
    localStorage.setItem('arena.compact',compact?'1':'0');
  };
  const tabs={hero:'sword',stats:'target',treasure:'coin',collection:'book'};
  for(const b of document.querySelectorAll('#heroTabs [data-hero-tab]'))swapIcon(b,tabs[b.dataset.heroTab]);
  for(const [id,mark] of Object.entries({dailyCard:'daily',teamCard:'shield',teamDirCard:'compass',friendsCard:'social',cupCard:'cup',roomsCard:'play',playCard:'bolt'})){
    const heading=document.querySelector('#'+id+' h2');
    if(heading)swapIcon(heading,mark);
  }
  for(const b of document.querySelectorAll('#sideNav [data-goto],#bottomNav [data-goto],.ux-mobile-more [data-ux-go]'))swapIcon(b,NAV_ICON[b.dataset.goto||b.dataset.uxGo]);
  for(const b of document.querySelectorAll('.ux-home-actions [data-ux-go]'))swapIcon(b,NAV_ICON[b.dataset.uxGo]==='hero'?'target':NAV_ICON[b.dataset.uxGo]);
  // Hikâye modu: gezilebilir 2D RPG ayrı sayfada açılır
  for(const b of document.querySelectorAll('[data-story-mode]'))swapIcon(b,'book'); // tıklama index.html'de, JS'e bağlı değil
  for(const b of document.querySelectorAll('[data-avci-mode]'))swapIcon(b,'sword'); // 3D RPG: Gölge Avcısı
  const qa={daily:'daily',quick:'bolt',rival:'target',team:'shield'};
  for(const b of document.querySelectorAll('#quickActions [data-qa]'))swapIcon(b,qa[b.dataset.qa]);
  const join=$('#joinToggle'),create=$('#createToggle');
  if(join){join.textContent=join.textContent.replace(/^[^\p{L}]+/u,'');swapIcon(join,'key');}
  if(create){create.textContent=create.textContent.replace(/\s*＋\s*$/,'');swapIcon(create,'plus');}
  // Telefonda alt menü: Oyna ortada büyük durur
  const bn=$('#bottomNav');
  bn?.querySelector('[data-goto=modesSection]')?.classList.add('gs-dock-play');
  const brand=$('#sideNav .brand');
  if(brand&&!brand.querySelector('.gs-crest')){const c=icon('shield','gs-crest');brand.querySelector('.crown')?.replaceWith(c);}
}

/* ---------- Yaşayan dünya ---------- */
// Her bölüm kendi yerinde geçer: ana menü kale manzarası, macera haritası, arena salonu…
// dawn ve dawn-small: Oyunbilgi için OpenAI ile üretilen özgün şövalye ve kale resmi, WebP.
const SCENES={
  auth:'dawn',home:'hero',play:'match-hall',adventure:'expedition-road',daily:'deck-classic',
  compete:'royale',social:'hall',personal:'hall',discover:'mastery',
  room:'match-hall',result:'match-results',dailyresult:'deck-classic',break:'match-hall',
};
const SMALL=matchMedia('(max-width: 720px)').matches;
const HAS_SMALL=new Set(['dawn','hero','match-hall','expedition-road','deck-classic','match-results']);
let world,layers=[],front=0,current='';
function buildWorld(){
  world=document.createElement('div');world.id='gameWorld';world.setAttribute('aria-hidden','true');
  for(let i=0;i<2;i++){const l=document.createElement('div');l.className='gw-layer';world.append(l);layers.push(l);}
  for(const c of ['gw-mist','gw-mist gw-mist-2','gw-motes','gw-vignette']){const d=document.createElement('div');d.className=c;world.append(d);}
  const motes=world.querySelector('.gw-motes');
  for(let i=0;i<(REDUCED?0:SMALL?10:18);i++){const m=document.createElement('i');m.style.setProperty('--x',(Math.random()*100).toFixed(1)+'%');m.style.setProperty('--d',(9+Math.random()*12).toFixed(1)+'s');m.style.setProperty('--delay',(-Math.random()*20).toFixed(1)+'s');m.style.setProperty('--s',(2+Math.random()*3).toFixed(1)+'px');motes.append(m);}
  document.body.prepend(world);
  if(!REDUCED&&matchMedia('(pointer: fine)').matches){
    let raf=0;
    addEventListener('pointermove',e=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;world.style.setProperty('--px',((e.clientX/innerWidth)-.5).toFixed(3));world.style.setProperty('--py',((e.clientY/innerHeight)-.5).toFixed(3));});},{passive:true});
  }
}
function scene(key){
  const name=SCENES[key]||'hero';if(name===current)return;current=name;
  const file='/arena-6/'+name+(SMALL&&HAS_SMALL.has(name)?'-small':'')+'.webp';
  const next=layers[1-front];
  const img=new Image();img.decoding='async';img.src=file;
  const swap=()=>{if(current!==name)return;next.style.backgroundImage='url("'+file+'")';next.classList.add('on');layers[front].classList.remove('on');front=1-front;world.dataset.scene=name;};
  (img.decode?img.decode():Promise.resolve()).then(swap,swap);
}

/* ---------- Oyuncu HUD'u ---------- */
let hud,hudData={};
function buildHud(){
  const box=$('#userbox');if(!box||$('#gameHud'))return;
  hud=document.createElement('div');hud.id='gameHud';hud.className='game-hud';
  hud.innerHTML='<button type="button" class="gh-player" data-open="profile" aria-label="Kahramanım">'+
    '<span class="gh-portrait"><span class="gh-initial"></span><b class="gh-level" title="Seviye">1</b></span>'+
    '<span class="gh-id"><b class="gh-name"></b><small class="gh-title">Çırak</small><span class="gh-xp" role="progressbar" aria-label="Seviye ilerlemesi" aria-valuemin="0" aria-valuemax="100"><i></i></span></span></button>'+
    '<div class="gh-res"><span class="gh-pill gh-gold" title="Altın"></span><span class="gh-pill gh-elo" title="Elo"></span></div>';
  hud.querySelector('.gh-gold').append(icon('coin','gh-coin'),Object.assign(document.createElement('b'),{className:'gh-gold-n',textContent:'–'}));
  hud.querySelector('.gh-elo').append(icon('cup','gh-cup'),Object.assign(document.createElement('b'),{className:'gh-elo-n',textContent:'–'}));
  box.prepend(hud);
  // Ayarlar: dişli simgesi, çıkış da menünün içinde
  const sum=box.querySelector('.arena-settings summary');
  if(sum&&!sum.querySelector('.gs-icon')){sum.setAttribute('aria-label','Ayarlar');sum.title='Ayarlar';sum.replaceChildren(icon('gear'));}
  const panel=box.querySelector('.arena-settings-panel'),out=$('#logoutBtn');
  if(panel&&out&&out.parentElement!==panel)panel.append(out);
}
function setHud(d){
  if(!hud)return;Object.assign(hudData,d);const h=hudData;
  if(h.username){hud.querySelector('.gh-name').textContent=h.username;hud.querySelector('.gh-initial').textContent=h.username.slice(0,1).toLocaleUpperCase('tr');}
  if(h.hero){
    hud.querySelector('.gh-level').textContent=h.hero.level;
    hud.querySelector('.gh-title').textContent=h.hero.title||'';
    const pct=h.hero.max?100:Math.round(100*h.hero.current/Math.max(1,h.hero.needed));
    hud.querySelector('.gh-xp i').style.width=pct+'%';hud.querySelector('.gh-xp').setAttribute('aria-valuenow',String(pct));
  }
  if(h.elo!=null)countTo(hud.querySelector('.gh-elo-n'),h.elo);
  if(h.gold!=null)countTo(hud.querySelector('.gh-gold-n'),h.gold);
  if(h.league)hud.querySelector('.gh-elo').title='Elo · '+h.league;
}
// Sayılar sıçrayarak değişir (altın kazanınca görülsün)
function countTo(node,to){
  const from=Number(node.dataset.v);node.dataset.v=String(to);
  if(!Number.isFinite(from)||from===to||REDUCED){node.textContent=to.toLocaleString('tr-TR');return;}
  const t0=performance.now(),ms=700;node.parentElement.classList.add('gh-bump');
  const step=t=>{const p=Math.min(1,(t-t0)/ms),v=Math.round(from+(to-from)*(1-Math.pow(1-p,3)));node.textContent=v.toLocaleString('tr-TR');if(p<1)requestAnimationFrame(step);else node.parentElement.classList.remove('gh-bump');};
  requestAnimationFrame(step);
}
let loading=false;
async function refreshHud(){
  const token=localStorage.getItem('oyunbilgi.token');if(!token||loading)return;loading=true;
  const get=u=>fetch(u,{headers:{Authorization:'Bearer '+token}}).then(r=>r.ok?r.json():null).catch(()=>null);
  try{
    const [p,s]=await Promise.all([get('/api/profile'),get('/api/shop')]);
    if(p)setHud({username:p.username,hero:p.hero,elo:p.elo??p.stats?.elo,league:p.league});
    if(s&&s.gold!=null){
      setHud({gold:s.gold});
      $('#launchReward').textContent=s.chests?s.chests+' sandık hazır':'Sandığa '+(s.perChest-s.progress)+' maç';
    }
    const avatar=hud?.querySelector('.gh-portrait');
    if(p&&avatar&&window.ArenaShowcase?.portrait&&!avatar.dataset.drawn){
      const slot=document.createElement('span');slot.className='gh-face';avatar.prepend(slot);
      try{window.ArenaShowcase.portrait(slot,p.username,p.avatar??null);avatar.dataset.drawn='1';}catch(_){slot.remove();}
    }
  }finally{loading=false;}
}

/* ---------- Ekran geçişleri ---------- */
function transition(area){
  const center=$('#lobbyTop');if(!center||REDUCED)return;
  center.classList.remove('gs-enter');void center.offsetWidth;center.classList.add('gs-enter');
  document.body.dataset.area=area;
}
function viewKey(){
  const v=document.body.dataset.view||'auth';
  if(v==='lobby')return $('#view-lobby')?.dataset.uxActive||'home';
  return v;
}
function sync(){
  const v=document.body.dataset.view||'auth';
  document.body.classList.add('game-shell');
  scene(viewKey());
  if(v==='lobby')refreshHud();
}

function init(){
  document.documentElement.classList.add('game-shell-root');
  buildWorld();buildHud();decorateNav();
  // Görünüm ve bölüm değişimini izle
  new MutationObserver(()=>sync()).observe(document.body,{attributes:true,attributeFilter:['data-view']});
  const lobby=$('#view-lobby');
  if(lobby)new MutationObserver(()=>{transition(lobby.dataset.uxActive);sync();}).observe(lobby,{attributes:true,attributeFilter:['data-ux-active']});
  document.body.dataset.area=lobby?.dataset.uxActive||'home';
  sync();
  // Ödül, satın alma ve maç sonrası altın/XP güncellensin
  document.addEventListener('click',e=>{if(e.target.closest('.shop-buy, [data-chest], .chest-open, #shopRoot button'))setTimeout(refreshHud,600);});
  setInterval(()=>{if(document.body.dataset.view==='lobby'&&!document.hidden)refreshHud();},30000);
  window.addEventListener('oyun:xp',()=>setTimeout(refreshHud,300)); // XP kazanılınca seviye çubuğu tazelenir
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
window.ArenaShell={refresh:refreshHud,scene};
})();
