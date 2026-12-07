'use strict';
(()=>{
const make=(tag,cls,t,parent)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(t!==undefined)e.textContent=t;if(parent)parent.append(e);return e;};
const cache=new WeakMap();
function buildBoss(root){
  root.replaceChildren();
  const heading=make('div','boss-heading',undefined,root);
  make('small','empire-kicker','BOSS RUSH',heading);
  const title=make('h2','','',heading);
  const bar=make('div','boss-health',undefined,heading);
  const fill=make('div','boss-fill',undefined,bar);
  const hp=make('strong','boss-hp','',bar);
  const shieldMeter=make('div','boss-shield-meter hidden',undefined,heading);
  const shieldText=make('span','',undefined,shieldMeter);
  const shieldProgress=make('progress','',undefined,shieldMeter);
  shieldProgress.setAttribute('aria-label','Buz kalkanını kırma ilerlemesi');

  const stage=make('div','boss-stage',undefined,root);
  const actor=make('div','boss-actor',undefined,stage);
  const creature=make('img','boss-creature',undefined,actor);
  creature.width=1440;
  creature.height=900;
  creature.sizes='(min-width: 1100px) 500px, (max-width: 640px) 600px, 1050px';
  const pounce=make('span','boss-pounce',undefined,actor);
  pounce.setAttribute('aria-hidden','true');
  const field=make('span','boss-shield-field',undefined,stage);
  field.setAttribute('aria-hidden','true');
  const player=make('span','boss-player-marker','Sen',stage);
  player.setAttribute('aria-hidden','true');
  const action=make('div','boss-action',undefined,stage);
  action.setAttribute('aria-hidden','true');
  make('span','boss-speed-lines',undefined,action);
  make('span','boss-trail',undefined,action);
  for(const kind of ['strike','counter']){
    const stamp=make('img','boss-swipe boss-swipe-'+kind,undefined,action);
    stamp.alt='';
    stamp.decoding='async';
    stamp.src='/arena-6/boss-fx-'+kind+'.webp';
  }
  const shatter=make('img','boss-swipe boss-swipe-shatter',undefined,action);
  shatter.alt='';
  shatter.decoding='async';
  const word=make('strong','boss-comic-word','',action);

  const footer=make('div','boss-footer',undefined,root);
  const phase=make('span','','',footer);
  const combo=make('span','','',footer);
  const damage=make('p','boss-damage','',root);
  damage.setAttribute('role','status');
  return {fill,hp,word,damage,phase,combo,title,creature,shatter,player,shieldMeter,shieldText,shieldProgress};
}

function boss(root,data,feedback,equipped){
  if(!data)return;
  let view=cache.get(root);
  if(!view){
    view=buildBoss(root);
    cache.set(root,view);
  }
  const id=['frost','shadow'].includes(data.id)?data.id:'flame';
  if(root.dataset.boss!==id){
    root.dataset.boss=id;
    const art=id==='flame'?'boss':'boss-'+id;
    view.title.textContent=data.name;
    view.creature.alt=data.name;
    view.creature.srcset='/arena-6/'+art+'-small.webp 600w, /arena-6/'+art+'.webp 1440w';
    view.creature.src='/arena-6/'+art+'.webp';
    if(id==='frost' && !view.shatter.hasAttribute('src')) view.shatter.src='/arena-6/boss-ice-shatter.webp';
  }
  view.fill.style.width=Math.max(0,data.hp/data.maxHP*100)+'%';
  view.hp.textContent=data.hp+' / '+data.maxHP+' HP';
  view.phase.textContent=['','I · Uyanış','II · Öfke','III · Son savunma','Zafer'][data.phase]||'';
  view.combo.textContent=data.streak+' kombo'+(data.marked?' · Gölge mührü':data.armored?' · Zırhlı':'');
  root.toggleAttribute('data-marked', Boolean(data.marked));
  root.toggleAttribute('data-armored', Boolean(data.armored));
  root.dataset.phase=data.phase;
  view.shieldMeter.classList.toggle('hidden', !data.shield);
  root.toggleAttribute('data-shielded', Boolean(data.shield?.active));
  if(data.shield){
    const { active, charge, needed } = data.shield;
    view.shieldText.textContent = active ? 'Kalkan · ' + charge + '/' + needed + ' seri doğru' : 'Buz kalkanı kırıldı';
    view.shieldProgress.max = needed;
    view.shieldProgress.value = charge;
  }
  if(!feedback){
    view.player.replaceChildren();
    if (equipped) view.player.append(window.ArenaExpedition.banner(equipped));
    else view.player.textContent='Sen';
    view.player.setAttribute('aria-hidden', String(!equipped));
    root.removeAttribute('data-exchange');
    view.word.textContent='';
    view.damage.textContent='';
    return;
  }

  if(data.impact==='block'){
    root.dataset.exchange='block';
    view.word.textContent='KALKAN!';
    view.damage.textContent='Doğru cevap! Kalkanı kırmak için bir doğru cevap daha ver.';
    return;
  }
  if(data.impact==='shatter'){
    root.dataset.exchange='shatter';
    view.word.textContent='KIRILDI!';
    view.damage.textContent='Buz kalkanı kırıldı. Bossa '+data.damage+' hasar verdin.';
    return;
  }

  if(data.impact==='armor' || data.impact==='dispel'){
    const armor=data.impact==='armor';
    root.dataset.exchange=data.hp===0?'finish':data.impact;
    view.word.textContent=data.hp===0?'SON DARBE!':armor?'ZIRH!':'MÜHÜR SİLİNDİ!';
    view.damage.textContent=(armor?'Zırh hasarı azalttı. ':'Gölge mührü silindi. ')+data.damage+' hasar verdin.';
    return;
  }

  if(data.impact==='guard'){
    root.dataset.exchange='guard';
    view.word.textContent='KALKAN TUTTU!';
    view.damage.textContent='Kalkan yeteneğin karşı saldırıyı durdurdu. Kombon korunuyor.';
    return;
  }
  if(data.impact==='pierce'||data.impact==='empowered'){
    const pierce=data.impact==='pierce';
    root.dataset.exchange=data.hp===0?'finish':'critical';
    view.word.textContent=data.hp===0?'SON DARBE!':pierce?'DELİCİ VURUŞ!':'SINIF GÜCÜ!';
    view.damage.textContent=(pierce?'Savunmayı deldin. ':'Sınıf bonusu işledi. ')+'Bossa '+data.damage+' hasar verdin.';
    return;
  }
  const hit=data.damage>0;
  const critical=hit&&data.streak%3===0;
  root.dataset.exchange=hit?(data.hp===0?'finish':critical?'critical':'strike'):'counter';
  view.word.textContent=hit?(data.hp===0?'SON DARBE!':critical?'KRİTİK!':'VURUŞ!'):({frost:'BUZ DALGASI!',shadow:'GÖLGE!',flame:'PENÇE!'})[id];
  view.damage.textContent=hit
    ? (critical?'Kritik vuruş! ':'')+'Bossa '+data.damage+' hasar verdin.'
    : data.name+' karşı saldırdı. '+(data.marked?'Gölge mührü işledi.':'Kombo sıfırlandı.');
}
function pass(root,data){if(!data)return;root.replaceChildren();const header=make('div','pass-heading',undefined,root);make('small','empire-kicker','SEZON YOLCULUĞU',header);make('h2','','Efsaneler Yolu',header);make('p','',data.level+' / 50 kademe · '+data.points+' sezon puanı',header);const bar=make('progress','pass-progress',undefined,header);bar.max=10000;bar.value=Math.min(10000,data.points);const track=make('div','pass-track',undefined,root);track.setAttribute('aria-label','50 sezon başarımı');for(const t of data.tiers){const card=make('button','pass-tier '+(t.unlocked?'unlocked':'locked'),undefined,track);card.type='button';make('small','','KADEME '+t.level,card);make('span','pass-icon',t.unlocked?(t.level%10===0?'♛':'✦'):'🔒',card);make('b','',t.name,card);make('small','',t.points+' puan',card);card.onclick=()=>{detail.textContent=t.unlocked?'✓ '+t.name+' açıldı. Bu sezonun başarı göstergesi.':t.name+' için '+Math.max(0,t.points-data.points)+' puan daha gerekli.';};}const detail=make('p','pass-detail',data.level===50?'Tüm sezon başarımları açıldı!':'Bir ödül düğümüne dokunarak ayrıntıları gör.',root);detail.setAttribute('role','status');}
window.ArenaBattle={boss,pass};
})();
