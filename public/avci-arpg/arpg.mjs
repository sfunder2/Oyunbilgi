import { joystickVector, moveMessage, readHit } from './input.mjs';
import { clock, upgradeChoices } from './horde-ui.mjs';
import { readOffer, readLoadout, rarityLabel, gearArt } from './forge-ui.mjs';
import { createCombatAudio } from './combat-audio.mjs';
import { CLASSES, STORAGE_KEY, findClass, readClassList, savedClass } from './classes.mjs';
import { REGIONS, readRegion, regionSearch, bossPhaseText, bossSkillText } from './region-ui.mjs';
import { createBag } from './bag-ui.mjs';
import { readRecord, challengeFor, challengeProgress, recordRun } from './replay.mjs?v=1';
import { createGraphics } from './graphics.mjs?v=2';
import { UPGRADES, readUpgradeOffer, upgradeText, enemyWarning } from './upgrade-ui.mjs';
import { createRunBuild, classArt } from './run-build.mjs?v=1';
const HORDE = document.body.dataset.mode === 'horde';
const FORGE = document.body.dataset.forge === 'true';
const BUILD = FORGE ? '/unity/avci-forge/Build/avci-forge' : HORDE ? '/unity/avci-horde/Build/avci-horde' : '/unity/avci-arpg/Build/avci-arpg';
const $ = s => document.querySelector(s);
const canvas = $('#unity');
const BAG = FORGE ? createBag({ $, token: () => localStorage.getItem('oyunbilgi.token'), toast: (m, ms) => toast(m, ms) }) : null; // kalıcı çanta (sunucu)
let unity = null, ready = false, protocol = false, playing = false, focusFull = false;
// Set only when the Unity build reports its region; older builds keep the original texts.
let region = null;
const regional = () => FORGE && region && region.id !== 'mezarlik';
let touch = matchMedia('(any-pointer:coarse)').matches || navigator.maxTouchPoints > 0;
const reduceMotion = matchMedia('(prefers-reduced-motion:reduce)').matches;
const token = () => localStorage.getItem('oyunbilgi.token');
const send = (method, arg = '') => unity?.SendMessage('OyunBridge', method, arg);
const action = a => send('OnHtmlAction', a);
const upgradeOpen = () => HORDE && !$('#upgrade').hidden;
/* ---------- Sınıf seçimi: Unity "siniflar" olayını gönderirse görünür (eski derleme etkilenmez) ---------- */
let offeredClasses = [], pickedClass = null, activeClass = null;
let replayScope=null, replayChallenge=null;
const runBuild=FORGE?createRunBuild():null;
function renderRunBuild() {
  if(!runBuild)return;
  const entries=runBuild.entries(activeClass||findClass(pickedClass));
  for(const root of [$('#pauseBuild'),$('#endBuild')]){
    if(!root)continue;
    root.hidden=entries.length===0;
    const list=root.querySelector('.run-build-list'), summary=root.querySelector('summary');
    summary.textContent='Koşu yetenekleri · '+entries.length;
    list.replaceChildren(...entries.map(item=>{
      const row=el('div','run-build-item');row.dataset.kind=item.kind;row.dataset.id=item.id;
      row.append(el('span','',item.title),el('b','',item.rank+' / '+item.max));return row;
    }));
    const pairs=root.querySelector('.run-build-pairs');
    pairs.replaceChildren(...runBuild.activePairs().map(text=>el('p','',text)));
    pairs.hidden=pairs.childElementCount===0;
  }
}
function clearRunBuild(){
  runBuild?.reset();renderRunBuild();
  if(FORGE){$('#synergyHint').hidden=true;for(const root of [$('#pauseBuild'),$('#endBuild')])if(root)root.open=false;}
}
const replayStorage=()=>{try{return window.localStorage;}catch{return null;}};
function replayIntro(){
  if(!FORGE||!$('#replayIntro'))return;
  const record=readRecord(replayStorage(),region?.id,pickedClass||activeClass?.id);
  $('#replayIntro').textContent=(record?'Bu cihazdaki rekor: '+record.kills+' düşman · Seviye '+record.level+' · ':'')+challengeFor(record).label;
}
function startReplay(){
  if(!FORGE||!$('#runChallenge'))return;
  replayScope={region:region?.id,cls:pickedClass||activeClass?.id};
  replayChallenge=challengeFor(readRecord(replayStorage(),replayScope.region,replayScope.cls));
  $('#runChallenge').textContent=replayChallenge.label;$('#runChallenge').hidden=false;
}
function finishReplay(run){
  if(!replayScope||!FORGE)return;
  const result=recordRun(replayStorage(),replayScope.region,run.cls||replayScope.cls,run);
  replayScope=null;replayChallenge=null;$('#runChallenge').hidden=true;
  const box=$('#replayResult');box.hidden=!result;
  if(!result)return;
  const next=challengeFor(result.after);
  box.replaceChildren(el('strong','',result.achieved?'Kişisel hedef tamamlandı!':'Bir sonraki koşunun hedefi'),el('span','',result.persisted?next.label:'Kayıt yapılamadı · '+next.label));
}
// Sabit simgeler: DOM ile kurulur, HTML metni olarak yazılmaz.
const ICONS = {
  savasci: [['path',{d:'M12 3v12M8 11h8M12 15v6'}],['path',{d:'M5 5c0 7 3 11 7 13 4-2 7-6 7-13l-7-2z',opacity:'.55'}]],
  suikastci: [['path',{d:'M6 18 15 5l2 2L8 20z'}],['path',{d:'M18 18 9 5 7 7l9 13z',opacity:'.55'}]],
  buyucu: [['path',{d:'M7 21 16 8'}],['circle',{cx:'17.5',cy:'6.5',r:'3'}],['path',{d:'M5 6l1 2 2 1-2 1-1 2-1-2-2-1 2-1z'}]]
};
const SVG = 'http://www.w3.org/2000/svg';
function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
const sigil = id => drawIcon(ICONS[id]);
function drawIcon(shapes) {
  const wrap = el('span','sigil'), svg = document.createElementNS(SVG,'svg');
  svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
  for (const [tag, attrs] of shapes || []) {
    const n = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    svg.append(n);
  }
  wrap.append(svg); return wrap;
}
function pips(n) { const dd = el('dd'); for (let i = 0; i < 5; i++) dd.append(el('i', i < n ? 'on' : '')); return dd; }
function renderClassPick() {
  const box = $('#classPick'); if (!box) return;
  box.replaceChildren();
  const list = offeredClasses.map(findClass).filter(Boolean);
  box.hidden = list.length === 0;
  box.closest('.panel')?.classList.toggle('picking', list.length > 0);
  if (!list.length) return;
  if (!offeredClasses.includes(pickedClass)) pickedClass = savedClass(localStorage, offeredClasses);
  for (const c of list) {
    const b = el('button','class-card');
    b.type = 'button'; b.dataset.class = c.id;
    b.setAttribute('role','radio');
    const name = el('span','name'); name.append(el('span','weapon',c.weapon), el('strong','',c.title));
    const dl = el('dl');
    for (const [label, key] of [['Can','can'],['Hasar','hasar'],['Hız','hiz'],['Menzil','menzil']]) dl.append(el('dt','',label), pips(c.stats[key]));
    const skills = el('span','skills');
    for (const t of [c.primary, c.evade, c.special]) skills.append(el('span','',t));
    const art=el('img','class-portrait');art.alt='';art.width=384;art.height=448;art.decoding='async';
    art.src=classArt(c.id);art.addEventListener('error',()=>{art.hidden=true;},{once:true});
    b.append(art,sigil(c.id), name, el('p','',c.summary), dl, skills);
    b.setAttribute('aria-label', c.title+': '+c.summary);
    b.onclick = () => pickClass(c.id);
    box.append(b);
  }
  pickClass(pickedClass, false);
}
function pickClass(id, remember = true) {
  if (!offeredClasses.includes(id)) return;
  pickedClass = id;
  for (const b of $('#classPick').children) b.setAttribute('aria-checked', String(b.dataset.class === id));
  if (remember) { try { localStorage.setItem(STORAGE_KEY, id); } catch {} $('#classPick [aria-checked=true]')?.focus({preventScroll:true}); }
  applyClassLabels(findClass(id)); replayIntro();
}
// Giriş yapmış oyuncunun sınıfı hesaba yazılır (yetenek ağacı "Etkin" sınıfı buradan okur). Hata oyunu durdurmaz.
function saveClass(id) {
  const t = token(); if (!t) return;
  fetch('/api/avci/yetenek', { method:'POST', headers:{'Content-Type':'application/json',Authorization:'Bearer '+t}, body:JSON.stringify({islem:'sec',sinif:id}) }).catch(()=>{});
}
function applyClassLabels(c) {
  if (!FORGE || !c) return;
  document.body.dataset.class = c.id;
  $('#classTitle').textContent = c.title.toLocaleUpperCase('tr');
  $('#dodgeName').textContent = c.evade;
  $('#dodgeBtn').setAttribute('aria-label', c.evade);
  $('#desktopKeys').textContent = 'WASD / yön tuşları · Otomatik saldırı · Boşluk '+c.evade.toLocaleLowerCase('tr')+' · H iksir · F Bilgi Vuruşu';
  const t = $('#controlHint');
  if (t && offeredClasses.length) t.textContent = (touch ? 'Sol başparmakla hareket et; ' : 'WASD ile hareket et; ') + c.primary.toLocaleLowerCase('tr') + ' otomatik. ' + c.evade + (touch ? ' düğmesi' : ' için Boşluk') + ' sınıfına özgü kaçınmadır.';
}
const lootOpen = () => FORGE && !$('#loot').hidden;
const canInput = () => !BAG?.isOpen() && !lootOpen() && !upgradeOpen() && ready && protocol && playing && $('#intro').hidden && $('#quiz').hidden && $('#paused').hidden && $('#end').hidden;
const graphics = FORGE && $('#introGraphics') ? createGraphics({ canvas, roots:[$('#introGraphics'),$('#pauseGraphics')], isTouch:()=>touch, isPlaying:()=>canInput() }) : null;
function setTouch(value) {
  touch = value;
  document.body.classList.toggle('touch-mode', touch);
  $('#touch').hidden = !touch || !canInput();
  graphics?.resize();
}
function fail(msg) {
  releaseInputs();
  playing = false; ready = false; setTouch(touch);
  $('#loader').hidden = false; $('#hud').hidden = true; $('#pauseBtn').hidden = true;
  $('#intro').hidden = true; $('#quiz').hidden = true; $('#paused').hidden = true; $('#end').hidden = true; if(HORDE) $('#upgrade').hidden=true; if(FORGE) resetLoot();
  $('#loadText').hidden = true; const f = $('#loadFail'); f.hidden = false; f.textContent = msg;
  if(FORGE&&$('#reloadGame'))$('#reloadGame').hidden=false;
}
function flash(node, className = 'on', ms = 900) {
  clearTimeout(node._timer); node.classList.remove(className); void node.offsetWidth;
  node.classList.add(className); node._timer = setTimeout(() => node.classList.remove(className), ms);
}
function toast(msg, ms = 1500) {
  const t = $('#toast'); t.textContent = msg; flash(t, 'on', ms);
}
function ratio(a,b) { return Math.max(0, Math.min(1, Number(a)/(Number(b)||1))); }
function bar(id, value) { $(id).style.transform = 'scaleX(' + ratio(value,1) + ')'; }
/* ---------- Özgün, sınırlı ses karışımı ---------- */
const SND = createCombatAudio({
  AudioContextClass: window.AudioContext || window.webkitAudioContext,
  isMuted: () => localStorage.getItem('oyunbilgi.muted') === '1'
});

/* ---------------- Unity events: real state only ---------------- */
function showHit(data) {
  const h = readHit(data); if (!h) return;
  const layer = $('#damage');
  while (layer.children.length >= 18) layer.firstElementChild.remove();
  const number = document.createElement('span');
  number.className = 'damage-number' + (h.heavy ? ' heavy' : '');
  number.textContent = (h.heavy ? 'AĞIR ' : '') + h.amount;
  number.style.left = (h.x * 100).toFixed(2) + '%';
  number.style.top = ((1 - h.y) * 100).toFixed(2) + '%';
  layer.append(number); setTimeout(() => number.remove(), reduceMotion ? 500 : 760);
}
function afterReady() {
  if (!ready || !unity) return;
  if (!protocol) { fail('Bu sayfa için yeni ARPG Unity derlemesi gerekli. Önceki sürümü kullanabilirsin.'); return; }
  releaseInputs(); playing = false; focusFull = false; document.body.classList.remove('focus-full');
  $('#end').hidden = true; $('#paused').hidden = true; $('#quiz').hidden = true; if(HORDE) $('#upgrade').hidden=true; if(FORGE) resetLoot();
  $('#damage').replaceChildren(); $('#boss').hidden = true;
  $('#loader').hidden = true; $('#hud').hidden = false; $('#pauseBtn').hidden = true; $('#intro').hidden = false;
  setTouch(touch); if (reduceMotion) action('az-hareket');
  $('#controlHint').textContent = HORDE
    ? (touch ? 'Sol başparmakla hareket et. Yakın düşmanlara otomatik saldırırsın; Atıl ile sürüleri aş.' : 'WASD ile hareket et; saldırılar otomatik. Boşluk ile atıl.')
    : touch
    ? 'Sol başparmakla hareket et. Saldır düğmesini basılı tutarak kombo yap. Kırmızı alandan Kaçın ile çık.'
    : 'WASD veya yön tuşlarıyla hareket et, tıkla veya J ile saldır. Boşluk ile kırmızı saldırı alanından kaçın.';
  if (FORGE && offeredClasses.length) { renderClassPick(); $('#classPick [aria-checked=true]')?.focus(); return; }
  replayIntro(); $('#begin').focus();
}
window.OyunUnity = {
  ready() { ready = true; afterReady(); },
  hud(json) {
    let h; try { h = JSON.parse(json); } catch { return; }
    bar('#hpBar', ratio(h.hp,h.maxHp)); $('#hpTxt').textContent = Math.max(0,h.hp)+' / '+h.maxHp;
    bar('#focBar', ratio(h.focus,100)); $('#focusTxt').textContent = Math.floor(h.focus)+'%';
    const full = h.focus >= 100;
    if (full && !focusFull && playing) toast('Bilgi Vuruşu hazır!');
    focusFull = full; document.body.classList.toggle('focus-full', full);
    $('#bilgiBtn').disabled = !full;
    if (FORGE) {
      const mana = Number(h.maxMana) > 0;
      $('#manaLabel').hidden = $('#manaWrap').hidden = !mana;
      document.body.dataset.mana = String(mana);
      if (mana) { bar('#manaBar', ratio(h.mana,h.maxMana)); $('#manaTxt').textContent = Math.floor(h.mana)+' / '+h.maxMana; }
      const c = findClass(h.cls);
      if (playing && c && c !== activeClass && offeredClasses.length) { activeClass = c; applyClassLabels(c); }
    }
    if (HORDE) {
      $('#level').textContent = h.level; $('#essence').textContent = h.essence+' / '+h.nextEssence;
      bar('#essenceBar', ratio(h.essence,h.nextEssence));
      const remaining=Math.max(0,(Number(h.duration)||180)-(Number(h.seconds)||0));
      $('#survivalTime').textContent=clock(remaining); bar('#runBar',ratio(h.seconds,h.duration));
      $('#objective').textContent=remaining<=0 ? (regional()?region.boss+' ile savaş!':'Muhafızı yen!') : h.bossDefeated ? 'Geceyi tamamla' : h.bossMax>0 ? (regional()?region.boss+' ortaya çıktı':'Muhafız ortaya çıktı') : 'Hayatta kal';
      $('#left').textContent=(h.left||0)+' düşman · '+(h.kills||0)+' yenildi';
      if(replayChallenge?.kind==='kills')$('#runChallenge').textContent=challengeProgress(replayChallenge,h.kills);
    } else {
    const seals = Math.min(3,Math.max(0,Number(h.seals)||0));
    $('#seals').setAttribute('aria-label','Kırılan mühürler: '+seals+' / 3');
    [...$('#seals').children].forEach((n,i)=>n.classList.toggle('complete', i<seals));
    $('#objective').textContent = seals === 3 ? 'Görev tamamlandı' : h.wave === 3 ? 'Muhafızı yen · 3/3' : 'Mührü koruyanları yen · '+Math.max(1,h.wave||1)+'/3';
    $('#left').textContent = h.left > 0 ? h.left+' düşman kaldı' : '';
    }
    $('#pot').textContent = h.potions; $('#potBtnCount').textContent = h.potions;
    $('#kills').textContent = h.kills;
    $('#potionBtn').disabled = h.potions <= 0 || h.hp >= h.maxHp;
    $('#dodgeBtn').disabled = h.dodge > .06;
    $('#dodgeTime').textContent = h.dodge > .06 ? Number(h.dodge).toFixed(1)+' sn' : 'Hazır';
    $('#boss').hidden = !(h.bossMax>0); bar('#bossBar',ratio(h.bossHp,h.bossMax));
  },
  ask(theme) { openQuiz(theme); },
  event(name,data) {
    switch(name) {
      case 'combat-revision': if(FORGE&&data==='9.2') document.documentElement.dataset.forgeRevision='9.2'; break;
      case 'sampiyon': if(FORGE&&data==='Güneş Muhafızı') toast('Şampiyon: Güneş Muhafızı · Efsanevi ganimet',2600); break;
      case 'sampiyon-yenildi': if(FORGE&&/^[123]$/.test(data)) toast('Şampiyon yenildi · Efsanevi ganimeti topla!',2400); break;
      case 'surum': protocol = FORGE ? data === 'horde-forge-1' : HORDE ? data === 'horde-survivor-1' : data === 'isometric-arpg-1'; break;
      case 'ses': SND.play(data); break;
      case 'hasar': showHit(data); break;
      case 'kombo': if (Number(data)>1) { const c=$('#combo'); c.textContent=Number(data)===3?'AĞIR KOMBO':'2× KOMBO'; flash(c,'on',1000); } break;
      case 'yara': flash($('#hurtVeil'),'on',330); break;
      case 'hedef': if (Number(data)>1) toast(Number(data)===3?'Son mühür · Muhafız yaklaşıyor':'Yeni mühür'); break;
      case 'dalga': if(HORDE) { if(Number(data)>1)toast('Sürü güçleniyor',1200); } else toast(data+' / 3 mühür kırıldı',1800); break;
      case 'siniflar': if(FORGE) { offeredClasses = readClassList(data); renderClassPick(); } break;
      case 'sinif': if(FORGE) { activeClass = findClass(data); applyClassLabels(activeClass); } break;
      case 'kritik': { const c=$('#combo'); c.textContent='ARKADAN KRİTİK'; flash(c,'on',900); } break;
      case 'karsi-saldiri': { const c=$('#combo'); c.textContent='KARŞI SALDIRI'; flash(c,'on',900); } break;
      case 'ekipman': if(FORGE) renderGear(data); break;
      case 'ganimet-dustu': if(FORGE) toast('Ganimet: '+data,1800); break;
      case 'ganimet': if(FORGE) queueMicrotask(()=>showLoot(data)); break;
      case 'ganimet-onay': if(FORGE) queueMicrotask(()=>closeLoot(data)); break;
      case 'gelisim': if(HORDE) queueMicrotask(()=>showUpgrade(data)); break;
      case 'gelisim-onay': if(HORDE) queueMicrotask(()=>closeUpgrade(data)); break;
      case 'elit': toast(regional()?region.boss+' ortaya çıktı!':HORDE?'Gece Muhafızı ortaya çıktı!':'Mezarlığın Muhafızı ortaya çıktı!',2000); break;
      case 'elit-yenildi': toast(regional()?region.boss+' yenildi!':'Muhafız yenildi!',1800); break;
      case 'bolge': if(FORGE) showRegion(data); break;
      case 'boss-yetenek': { const t=bossSkillText(data); if(t&&region) toast(region.boss+': '+t,1300); break; }
      case 'boss-faz': { const t=region&&bossPhaseText(region.boss,data); if(t) toast(t,2200); break; }
      case 'dusman': { const t=FORGE&&enemyWarning(data); if(t) toast(t,2600); break; }
      case 'hazirlaniyor': toast('Kahraman hazırlanıyor…',1600); break;
      case 'odak-az': toast('Odak dolmadı. Önce düşmanları vur.'); break;
      case 'bitti': showEnd(data); break;
      case 'hata': fail(data); break;
    }
  }
};

/* ---------------- Regions: chosen before load, built by Unity ---------------- */
function showRegion(data) {
  const r = readRegion(data); if (!r) return;
  region = r;
  document.body.dataset.region = r.id;
  $('#missionTitle').textContent = r.title;
  $('#bossName').textContent = r.boss;
  $('#introEyebrow').textContent = r.title;
  if (r.subtitle) $('#introText').textContent = r.subtitle + '. Üç dakika hayatta kal, ekipman topla ve ' + r.boss + ' ile yüzleş.';
  const pick = $('#regionPick');
  pick.replaceChildren(...REGIONS.map(item => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'region-card'; b.dataset.region = item.id;
    b.setAttribute('aria-pressed', String(item.id === r.id));
    const t = document.createElement('strong'); t.textContent = item.title;
    const boss = document.createElement('small'); boss.textContent = 'Boss: ' + item.boss;
    const p = document.createElement('span'); p.textContent = item.text;
    b.append(t, boss, p);
    b.onclick = () => {
      if (item.id === region?.id) return;
      // The world is generated at load: reload the same build with the chosen region.
      pick.querySelectorAll('button').forEach(n => { n.disabled = true; });
      location.assign(location.pathname + regionSearch(location.search, item.id));
    };
    return b;
  }));
  pick.hidden = false; replayIntro();
}

/* ---------------- Touch: pointer capture + release + heartbeat ---------------- */
let stickId = null, stick = {x:0,y:0}, attackId = null, lastMove = '';
const joy = $('#joystick'), knob = $('#stickKnob'), attackBtn = $('#attackBtn');
function sendMove(force=false) {
  const message = moveMessage(stick);
  if (force || message !== lastMove) { action(message); lastMove = message; }
}
function drawStick() {
  const extent = Math.min(joy.clientWidth,joy.clientHeight)*.33;
  knob.style.transform = 'translate('+ (stick.x*extent)+'px,'+(-stick.y*extent)+'px)';
}
function moveStick(e) {
  if (e.pointerId !== stickId || !canInput()) return;
  e.preventDefault();
  stick = joystickVector(e.clientX,e.clientY,joy.getBoundingClientRect());
  drawStick(); sendMove();
}
// Yüzen joystick: sol yarıda başparmak nereye basarsa merkez oraya taşınır.
function floatStick(e) {
  if (!canInput() || stickId!==null || e.clientX > innerWidth*.5 || e.clientY < innerHeight*.35) return false;
  const half = joy.offsetWidth/2, clamp = (v,max) => Math.max(half+4, Math.min(max-half-4, v));
  joy.style.left = (clamp(e.clientX, innerWidth)-half)+'px';
  joy.style.top = (clamp(e.clientY, innerHeight)-half)+'px';
  joy.style.bottom = 'auto';
  e.preventDefault(); SND.unlock(); stickId=e.pointerId; joy.setPointerCapture(e.pointerId);
  return true;
}
function releaseStick(e) {
  if (e && e.pointerId !== stickId) return;
  joy.style.left = joy.style.top = joy.style.bottom = '';
  const id=stickId; stickId=null; stick={x:0,y:0};
  if (id !== null && joy.hasPointerCapture?.(id)) joy.releasePointerCapture(id);
  drawStick(); sendMove(true);
}
function releaseAttack(e) {
  if (e && e.pointerId !== attackId) return;
  const id=attackId; attackId=null; attackBtn.classList.remove('held');
  if (id !== null && attackBtn.hasPointerCapture?.(id)) attackBtn.releasePointerCapture(id);
  action('saldir-bitir');
}
function releaseInputs() { releaseStick(); releaseAttack(); action('input-reset'); }
joy.addEventListener('pointerdown',e=>{
  if (!canInput() || stickId!==null) return;
  e.preventDefault(); stickId=e.pointerId; joy.setPointerCapture(e.pointerId); moveStick(e);
});
joy.addEventListener('pointermove',moveStick);
for(const type of ['pointerup','pointercancel','lostpointercapture']) joy.addEventListener(type,releaseStick);
attackBtn.addEventListener('pointerdown',e=>{
  if(!canInput() || attackId!==null) return;
  e.preventDefault(); SND.unlock(); if(HORDE){action('saldir');return;} attackId=e.pointerId; attackBtn.setPointerCapture(e.pointerId);
  attackBtn.classList.add('held'); action('saldir-basla');
});
for(const type of ['pointerup','pointercancel','lostpointercapture']) attackBtn.addEventListener(type,releaseAttack);
attackBtn.addEventListener('click',e=>{if(e.detail===0 && canInput()) action('saldir');});
for(const b of document.querySelectorAll('.action[data-act]')) {
  b.addEventListener('pointerdown', e=>{ activateAbility(e,b); });
  b.addEventListener('click', e=>{ if(e.detail===0 && canInput() && !b.disabled) action(b.dataset.act); });
}
function activateAbility(e,b) { if (!canInput() || b.disabled) return; e.preventDefault(); SND.unlock(); action(b.dataset.act); }
canvas.addEventListener('pointerdown',e=>{
  if (e.pointerType==='touch') { setTouch(true); floatStick(e); return; }
  if (canInput() && e.button===0) { e.preventDefault(); canvas.focus(); SND.unlock(); action('saldir'); }
});
setInterval(()=>{
  if (!canInput()) return;
  if (stickId!==null) sendMove(true);
  if (attackId!==null) action('saldir-basla');
},100); // refresh held control; Unity also expires it if the tab loses events
addEventListener('blur',releaseInputs);
addEventListener('pagehide',releaseInputs);
addEventListener('resize',drawStick);

/* ---------------- Quiz and authoritative server response ---------------- */
let quizEpoch=0;
const qz = { data:null,t0:0,timer:0,locked:false };
function clearQuiz() { ++quizEpoch; clearInterval(qz.timer); qz.data=null; qz.locked=true; }
async function openQuiz(theme) {
  releaseInputs(); const epoch=++quizEpoch;
  qz.data=null; qz.locked=true; clearInterval(qz.timer);
  $('#quiz').hidden=false; setTouch(touch); $('#qzText').textContent='Soru geliyor…'; $('#qzOpts').replaceChildren();
  $('#qzCat').textContent='Bilgi Vuruşu'; bar('#qzBar',1);
  let d=null;
  try { const r=await fetch('/api/avci/soru?tema='+encodeURIComponent(theme)); if(r.ok) d=await r.json(); } catch {}
  if(epoch!==quizEpoch) return;
  if(!d?.id || !Array.isArray(d.options)) {
    $('#qzText').textContent='Soru alınamadı. Bağlantını kontrol et.';
    setTimeout(()=>{if(epoch===quizEpoch)closeQuiz(false,0);},1250); return;
  }
  qz.data=d; qz.locked=false; qz.t0=performance.now();
  $('#qzCat').textContent='Bilgi Vuruşu · '+d.category; $('#qzText').textContent=d.text;
  d.options.forEach((option,i)=>{
    const b=document.createElement('button'); b.type='button';
    const k=document.createElement('kbd'); k.textContent=i+1; b.append(k,option); b.onclick=()=>pick(i); $('#qzOpts').append(b);
  });
  $('#qzOpts button')?.focus();
  const total=(d.seconds||20)*1000;
  qz.timer=setInterval(()=>{const left=1-(performance.now()-qz.t0)/total; bar('#qzBar',left); if(left<=0)pick(-1);},50);
}
async function pick(i) {
  if(qz.locked||!qz.data)return;
  qz.locked=true; clearInterval(qz.timer); const d=qz.data,epoch=quizEpoch;
  const speed=ratio(1-(performance.now()-qz.t0)/1000/(d.seconds||20),1);
  for(const b of $('#qzOpts').children)b.disabled=true;
  let res={correct:false,answer:-1};
  try {
    const headers={'Content-Type':'application/json'},t=token(); if(t)headers.Authorization='Bearer '+t;
    const r=await fetch('/api/avci/cevap',{method:'POST',headers,body:JSON.stringify({id:d.id,choice:i})});
    if(r.ok) {const data=await r.json(); if(data&&typeof data==='object')res=data; }
    if(epoch===quizEpoch&&res.xpGrant)window.OyunXP?.show(res.xpGrant);
  } catch {}
  if(epoch!==quizEpoch)return;
  [...$('#qzOpts').children].forEach((b,k)=>{if(k===res.answer)b.classList.add('ok');else if(k===i)b.classList.add('no');});
  if(res.correct===true)SND.play('ok');
  setTimeout(()=>{if(epoch===quizEpoch)closeQuiz(res.correct===true,speed);},res.correct===true?650:1400);
}
function closeQuiz(correct,speed) {
  clearQuiz(); $('#quiz').hidden=true; releaseInputs();
  send('OnQuizResult',(correct?'1':'0')+'|'+speed.toFixed(2)); setTouch(touch); canvas.focus();
  if(document.hidden)pause(true);
}
addEventListener('keydown',e=>{
  if(!$('#quiz').hidden&&qz.data&&/^[1-4]$/.test(e.key)){e.preventDefault();pick(Number(e.key)-1);}
  else if(lootOpen()&&/^[12]$/.test(e.key)){e.preventDefault();chooseLoot(e.key==='1');}
  else if(upgradeOpen()&&/^[1-4]$/.test(e.key)){e.preventDefault();chooseUpgrade(Number(e.key)-1);}
  else if(e.key==='Escape'&&!lootOpen()&&!upgradeOpen()&&playing&&$('#quiz').hidden&&$('#end').hidden){e.preventDefault();pause($('#paused').hidden);}
});

/* ---------------- Run-only progression: Unity validates each selection ---------------- */
let choicePending=false;
function showUpgrade(data) {
  const cards=FORGE&&readUpgradeOffer(data); if(cards){
    if(!runBuild.open(cards))return; showCards(cards);return;
  }
  const offer=upgradeChoices(data); if(!offer)return; // Gece Hücumu ve kartsız eski Forge derlemesi
  releaseInputs(); choicePending=false; $('#upgrade').hidden=false; setTouch(touch);
  $('#upgradeTitle').textContent='Seviye '+offer.level;
  const cls=FORGE&&offeredClasses.length?activeClass:null;
  const choices=cls?offer.choices.map(([title,desc,rank],i)=>[cls.upgrades[i][0],i===1&&/azami can/.test(desc)?desc:cls.upgrades[i][1],rank]):offer.choices;
  $('#upgradeOpts').replaceChildren(); $('#upgradeOpts').classList.remove('cards');
  if(FORGE)$('#synergyHint').hidden=true;
  choices.forEach(([title,desc,rank],i)=>{
    const b=document.createElement('button'); b.type='button';
    const label=document.createElement('strong'); label.textContent=title;
    const details=document.createElement('span'); details.textContent=desc;
    const r=document.createElement('small'); r.textContent='Kademe '+rank+' → '+(rank+1);
    b.append(label,details,r); b.onclick=()=>chooseUpgrade(i); $('#upgradeOpts').append(b);
  });
  $('#upgradeOpts button')?.focus();
}
// Üç yetenek ve bir silah elementi; hepsi Unity'nin gönderdiği sırayla numaralanır.
function showCards(offer) {
  releaseInputs(); choicePending=false; $('#upgrade').hidden=false; setTouch(touch);
  $('#upgradeTitle').textContent='Seviye '+offer.level;
  const cls=offeredClasses.length?activeClass:null, box=$('#upgradeOpts');
  box.replaceChildren(); box.classList.add('cards');
  const hint=runBuild.suggested();$('#synergyHint').textContent=hint?'Birlikte kullanım: '+hint:'';$('#synergyHint').hidden=!hint;
  offer.options.forEach((o,i)=>{
    const t=upgradeText(o,cls), b=el('button','up-card');
    b.type='button'; b.dataset.kind=o.kind; b.dataset.id=o.id;
    const pipsRow=el('span','rank');
    if(o.max<=8) for(let k=0;k<o.max;k++) pipsRow.append(el('i',k<o.rank?'on':k===o.rank?'next':''));
    b.append(drawIcon(UPGRADES[o.id].icon), el('small','',o.kind==='element'?'Silah elementi':o.rank?'Yetenek geliştir':'Yeni yetenek'), el('strong','',t.title), el('span','desc',t.text), pipsRow, el('span','rank-label',o.rank===0?'Açılır · 1 / '+o.max:'Kademe '+o.rank+' → '+(o.rank+1)+' / '+o.max));
    b.setAttribute('aria-label',(o.kind==='element'?'Silah elementi: ':'Yetenek: ')+t.title+'. '+t.text+'. Kademe '+(o.rank+1));
    b.onclick=()=>chooseUpgrade(i); box.append(b);
  });
  box.firstElementChild.focus({preventScroll:true});
}
function chooseUpgrade(i) {
  if(!upgradeOpen()||choicePending||i<0||i>=$('#upgradeOpts').children.length)return;
  if(runBuild?.hasOffer()&&!runBuild.select(i))return;
  choicePending=true; for(const b of $('#upgradeOpts').children)b.disabled=true;
  action('gelisim|'+i);
}
function closeUpgrade(level) {
  if(!upgradeOpen())return;
  if(runBuild?.hasOffer()){if(!runBuild.confirm(level))return;renderRunBuild();}
  choicePending=false; $('#upgrade').hidden=true; releaseInputs(); setTouch(touch);
  toast('Seviye '+level,1200); canvas.focus(); if(document.hidden)pause(true);
}

/* ---------------- Actual loot offers (Unity is authoritative) ---------------- */
let lootOffer=null,lootPending=false;
function resetLoot(){
  $('#loot').hidden=true;lootOffer=null;lootPending=false;
}
function renderGear(data){
  const gear=readLoadout(data);if(!gear)return;
  for(const [id,key] of [['#gearWeapon','weapon'],['#gearArmor','armor'],['#gearCharm','charm']]){
    const node=$(id), g=gear[key];node.textContent=g.title;node.title=g.title+' · '+g.detail;node.dataset.rarity=g.rarity;
  }
}
function itemArt(node,item){
  const pos=gearArt(item.id);node.hidden=!pos;
  node.classList.toggle('legendary-art',item.rarity==='legendary'&&!!pos);
  if(pos)node.style.backgroundPosition=(pos[0]*50)+'% '+(pos[1]*100)+'%';
}
function showLoot(data){
  const offer=readOffer(data);if(!offer)return;
  releaseInputs();lootOffer=offer;lootPending=false;$('#loot').hidden=false;setTouch(touch);
  const a=offer.current,b=offer.offered;
  $('#lootRarity').textContent=rarityLabel(b.rarity)+' ganimet';
  $('#lootTitle').textContent=b.title;$('#currentName').textContent=a.title;$('#currentDetail').textContent=a.detail;
  $('#offeredName').textContent=b.title;$('#offeredDetail').textContent=b.detail;$('#offeredCard').dataset.rarity=b.rarity;
  itemArt($('#currentArt'),a);itemArt($('#offeredArt'),b);
  $('#equipLoot').disabled=$('#leaveLoot').disabled=false;$('#equipLoot').focus();
}
function chooseLoot(equip){
  if(!lootOpen()||lootPending||!lootOffer)return;
  lootPending=true;$('#equipLoot').disabled=$('#leaveLoot').disabled=true;
  action('ganimet|'+lootOffer.serial+'|'+(equip?'equip':'leave'));
}
function closeLoot(equipped){
  if(!lootOpen())return;
  const title=lootOffer?.offered.title;resetLoot();releaseInputs();setTouch(touch);canvas.focus();
  if(equipped==='1'&&title)toast(title+' kuşanıldı',1400);
  if(document.hidden)pause(true);
}
if(FORGE){$('#equipLoot').onclick=()=>chooseLoot(true);$('#leaveLoot').onclick=()=>chooseLoot(false);}

/* ---------------- Mission lifecycle ---------------- */
$('#begin').onclick=()=>{
  if (!ready || !protocol) return;
  SND.unlock(); releaseInputs(); $('#intro').hidden=true; playing=true; $('#pauseBtn').hidden=false;
  if (FORGE && offeredClasses.includes(pickedClass)) { action('sinif|'+pickedClass); saveClass(pickedClass); }
  clearRunBuild(); startReplay(); action('basla'); BAG?.start(); setTouch(touch); canvas.focus(); toast(HORDE?'Ruh cevherlerini topla':'Birinci mührü koruyanları yen');
};
function pause(on) {
  if (!playing || lootOpen() || upgradeOpen() || !$('#quiz').hidden || !$('#end').hidden) return;
  releaseInputs(); if(on)renderRunBuild(); $('#paused').hidden=!on; action(on?'durdur':'devam'); setTouch(touch);
  if(on)$('#resume').focus();else canvas.focus();
}
$('#pauseBtn').onclick=()=>pause(true); $('#resume').onclick=()=>{SND.unlock();pause(false);};
const audioToggle=$('#audioToggle');
if(audioToggle) {
  const updateAudioToggle=()=>{
    const enabled=localStorage.getItem('oyunbilgi.muted')!=='1';
    audioToggle.textContent=enabled?'Ses açık':'Ses kapalı';
    audioToggle.setAttribute('aria-pressed',String(enabled));
  };
  audioToggle.onclick=()=>{
    const enabled=localStorage.getItem('oyunbilgi.muted')!=='1';
    localStorage.setItem('oyunbilgi.muted',enabled?'1':'0');
    SND.refreshMute(); if(!enabled)SND.unlock(); updateAudioToggle();
  };
  updateAudioToggle();
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){releaseInputs();if(playing&&!lootOpen()&&!upgradeOpen()&&$('#quiz').hidden&&$('#end').hidden)pause(true);}});
function showEnd(json) {
  let s={};try{s=JSON.parse(json);}catch{}
  releaseInputs(); clearQuiz(); playing=false; $('#quiz').hidden=true; $('#paused').hidden=true; $('#pauseBtn').hidden=true;
  if(HORDE)$('#upgrade').hidden=true; if(FORGE)resetLoot();
  setTouch(touch); $('#endStatus').textContent=s.success?(HORDE?'Gece atlatıldı':'Görev tamamlandı'):(HORDE?'Koşu sona erdi':'Görev başarısız');
  const fallen=(FORGE&&offeredClasses.length&&findClass(s.cls)?.title)||'Avcı';
  $('#endTitle').textContent=s.success?(regional()?region.boss+' yenildi':HORDE?'Muhafız yenildi':'Mezarlık kurtarıldı'):fallen+' düştü';
  $('#endText').textContent=HORDE ? clock(s.seconds)+' hayatta kaldın · Seviye '+(s.level||1)+' · '+(s.kills||0)+' düşman yenildi' : (s.seals||0)+'/3 mühür kırıldı · '+(s.kills||0)+' düşman yenildi';
  finishReplay(s); renderRunBuild(); $('#end').hidden=false; $('#again').focus(); BAG?.finish(s);
}
$('#again').onclick=()=>{
  releaseInputs(); playing=false; ready=false; protocol=false; clearQuiz(); $('#end').hidden=true;
  offeredClasses=[]; activeClass=null; replayScope=null; replayChallenge=null; clearRunBuild(); if(FORGE&&$('#runChallenge'))$('#runChallenge').hidden=true;
  $('#hud').hidden=true; $('#loader').hidden=false; $('#loadFail').hidden=true; $('#loadText').hidden=false; $('#loadText').textContent='Görev yeniden hazırlanıyor…';
  action('yeniden');
};

/* ---------------- New build only: never use old Unity binary ---------------- */
async function boot() {
  setTouch(touch);
  if(!document.createElement('canvas').getContext('webgl2'))return fail('Tarayıcın bu Unity WebGL sürümünü desteklemiyor.');
  let ok=false;
  try{ok=(await fetch(BUILD+'.loader.js',{method:'HEAD'})).ok;}catch{}
  if(!ok)return fail(HORDE?'Gece Hücumu Unity derlemesi henüz hazır değil. Önceki sürüm etkilenmedi.':'İzometrik ARPG Unity derlemesi henüz hazır değil. Önceki sürüm etkilenmedi.');
  graphics?.resize();
  const script=document.createElement('script');script.src=BUILD+'.loader.js';
  script.onerror=()=>fail('Oyun dosyaları yüklenemedi.');
  script.onload=async()=>{
    try{
      unity=await window.createUnityInstance(canvas,{
        dataUrl:BUILD+'.data.br',frameworkUrl:BUILD+'.framework.js.br',codeUrl:BUILD+'.wasm.br',
        companyName:'Oyunbilgi',productName:FORGE?'Gölge Avcısı: Dövme':HORDE?'Gölge Avcısı: Gece Hücumu':'Gölge Avcısı 2.0',productVersion:FORGE?'3.2.0':HORDE?'3.0.0':'2.0.0',
        ...(graphics ? {matchWebGLToCanvasSize:false} : {devicePixelRatio:touch?Math.min(devicePixelRatio,1.15):Math.min(devicePixelRatio,1.7)})
      },p=>{
        bar('#loadBar',p);$('#loadText').textContent=p<.92?'Oyun yükleniyor… '+Math.round(p*100)+'%':'Sahne hazırlanıyor…';
        $('#loadBar').parentElement.setAttribute('aria-valuenow',Math.round(p*100));
      });
      window.__avciArpg=unity;graphics?.start();afterReady();
    }catch(e){fail('Oyun başlatılamadı: '+(e?.message||e));}
  };
  document.body.append(script);
}
if(FORGE&&$('#reloadGame'))$('#reloadGame').onclick=()=>location.reload();
if(FORGE)canvas.addEventListener('webglcontextlost',()=>{if(playing)action('durdur');fail('Grafik bağlamı kayboldu. Oyunu yeniden yükle ve Performans kalitesini seç.');});
boot();
