'use strict';
// Macera haritası ve macera savaşı sahnesi. İlerleme, kilitler ve düşman canı sunucudadır (/api/campaign).
(()=>{
const el=(tag,cls,t,p)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(t!==undefined)e.textContent=t;if(p)p.append(e);return e;};
const NS='http://www.w3.org/2000/svg';
const sv=(tag,attrs,parent)=>{const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(parent)parent.append(e);return e;};
// Diyarların harita üzerindeki yerleri (yüzde). Yol bu sırayla kıvrılır.
const SPOTS=[[14,26],[36,64],[56,30],[74,68],[88,36],[62,86]];
const ART={flame:'boss',frost:'boss-frost',shadow:'boss-shadow'};
let api=null,start=null,data=null,selected={realm:0,stage:0},busy=false;

function stars(n,max=3){return '★'.repeat(n)+'☆'.repeat(max-n);}
function starRow(n,parent){const row=el('small','stage-stars',undefined,parent);row.setAttribute('aria-label',n+' yıldız');for(let i=0;i<3;i++)el('i',i<n?'on':'','★',row);return row;}

function firstOpen(d){
  for(let r=d.realms.length-1;r>=0;r--){const realm=d.realms[r];if(!realm.unlocked)continue;const s=realm.stages.findIndex(st=>st.unlocked&&!st.stars);return {realm:r,stage:s===-1?realm.stages.length-1:s};}
  return {realm:0,stage:0};
}

function drawMap(root){
  const map=el('div','campaign-map',undefined,root);
  const svg=sv('svg',{viewBox:'0 0 100 100',preserveAspectRatio:'none',class:'campaign-path','aria-hidden':'true'},map);
  const d=SPOTS.map(([x,y],i)=>(i?'L':'M')+x+' '+y).join(' ');
  sv('path',{d,class:'path-bg'},svg);
  const done=data.realms.filter(r=>r.complete).length;
  if(done)sv('path',{d:SPOTS.slice(0,Math.min(SPOTS.length,done+1)).map(([x,y],i)=>(i?'L':'M')+x+' '+y).join(' '),class:'path-done'},svg);
  data.realms.forEach((realm,i)=>{
    const [x,y]=SPOTS[i];
    const b=el('button','realm-node'+(realm.unlocked?'':' locked')+(realm.complete?' complete':'')+(i===selected.realm?' selected':''),undefined,map);
    b.type='button';b.dataset.realm=String(i);b.style.left=x+'%';b.style.top=y+'%';b.style.setProperty('--realm',realm.color);
    b.setAttribute('aria-pressed',String(i===selected.realm));
    b.setAttribute('aria-label',realm.name+(realm.unlocked?', '+realm.stars+' yıldız':', kilitli'));
    el('span','realm-gem',realm.unlocked?(realm.complete?'✓':String(i+1)):'🔒',b);
    el('b','',realm.name,b);
    el('small','',realm.unlocked?realm.stars+'/15 ★':'Kilitli',b);
    b.onclick=()=>{selected={realm:i,stage:Math.max(0,realm.stages.findIndex(s=>s.unlocked&&!s.stars))};if(selected.stage<0)selected.stage=0;render();document.querySelector('[data-realm="'+i+'"]')?.focus({preventScroll:true});};
  });
}

function drawRealm(root){
  const realm=data.realms[selected.realm];
  const panel=el('section','realm-panel',undefined,root);
  panel.style.setProperty('--realm',realm.color);
  panel.style.setProperty('--backdrop','url(/arena-6/'+realm.backdrop+'-small.webp)');
  const head=el('div','realm-head',undefined,panel);
  el('span','eyebrow','DİYAR '+(selected.realm+1)+' · '+realm.themeName.toLocaleUpperCase('tr'),head);
  el('h3','',realm.name,head);
  el('p','realm-story',realm.unlocked?realm.story:'Bu diyar, önceki diyarın boss\'u yenilince açılır.',panel);
  const track=el('ol','stage-track',undefined,panel);
  track.setAttribute('aria-label',realm.name+' bölümleri');
  realm.stages.forEach((st,i)=>{
    const li=el('li','',undefined,track);
    const b=el('button','stage-node'+(st.boss?' boss':'')+(st.unlocked?'':' locked')+(st.stars?' cleared':'')+(i===selected.stage?' selected':''),undefined,li);
    b.type='button';b.dataset.stage=String(i);b.disabled=!st.unlocked;
    b.setAttribute('aria-pressed',String(i===selected.stage));
    el('span','stage-icon',st.boss?'☠':st.unlocked?'⚔':'🔒',b);
    el('b','',st.name,b);
    if(st.unlocked)starRow(st.stars,b);else el('small','stage-stars','Kilitli',b);
    b.onclick=()=>{selected.stage=i;render();document.querySelector('[data-stage="'+i+'"]')?.focus({preventScroll:true});};
  });
  const st=realm.stages[selected.stage];
  const go=el('div','realm-go',undefined,panel);
  el('p','',st.boss?'Diyar boss\'u: 15 soru, kahraman yeteneklerin bu savaşta açık.':'Soru savaşı: 5 soru. Doğru ve hızlı cevaplar '+st.name+' adlı düşmana hasar verir. Hatasız bitirirsen 3 yıldız.',go);
  const b=el('button','realm-start',st.boss?'Boss\'a meydan oku':'Savaşa gir',go);b.type='button';b.id='campaignStart';
  b.disabled=!realm.unlocked||!st.unlocked;
  b.onclick=async()=>{if(busy)return;busy=true;try{await start(selected.realm,selected.stage);}catch(e){status(e.message);}finally{busy=false;}};
}

function status(msg){const s=document.querySelector('#campaignStatus');if(s)s.textContent=msg;}

function render(){
  const root=document.getElementById('campaignHub');if(!root||!data)return;
  root.replaceChildren();
  const head=el('div','campaign-head',undefined,root);
  const t=el('div','',undefined,head);
  el('span','eyebrow','MACERA',t);el('h2','','Diyarlar Yolu',t);
  const total=el('div','campaign-total',undefined,head);el('b','',data.totalStars+' / '+data.maxStars,total);el('small','','yıldız',total);
  drawMap(root);
  drawRealm(root);
  const s=el('p','campaign-status','',root);s.id='campaignStatus';s.setAttribute('role','status');
}

async function load(fetcher,starter){
  api=fetcher;start=starter;
  const root=document.getElementById('campaignHub');if(!root)return;
  try{const first=!data;data=await api('/api/campaign');if(first)selected=firstOpen(data);render();}catch(e){root.textContent='Macera yüklenemedi.';}
}

/* Savaş sahnesi */
const cache=new WeakMap();
// Her diyarın kendi düşman çizimi var (/arena-7/enemy-<diyar>.svg). Parçaları canlandırabilmek için
// SVG sayfaya gömülür; dosya yüklenemezse eski ejderha resmi gösterilir.
const svgs=new Map();let copies=0;
function creature(box,e){
  const realm=e.realm;
  if(!svgs.has(realm))svgs.set(realm,fetch('/arena-7/enemy-'+encodeURIComponent(realm)+'.svg').then(r=>{if(!r.ok)throw Error(r.status);return r.text();}));
  svgs.get(realm).then(text=>{
    if(box.dataset.realm!==realm)return;
    // Aynı çizim sayfada iki kez bulunabilir (gizli sonuç ekranı gibi). Gizli kopyadaki degradeler
    // görünmediği için her kopyanın kimlikleri ayrı tutulur.
    const tag='-'+(++copies);
    text=text.replace(/id="([\w-]+)"/g,(m,id)=>'id="'+id+tag+'"').replace(/url\(#([\w-]+)\)/g,(m,id)=>'url(#'+id+tag+')');
    const doc=new DOMParser().parseFromString(text,'image/svg+xml');const svg=doc.documentElement;
    if(svg.nodeName!=='svg')throw Error('svg');
    svg.removeAttribute('width');svg.removeAttribute('height');svg.setAttribute('focusable','false');
    box.replaceChildren(document.importNode(svg,true));box.dataset.art='svg';
  }).catch(()=>{
    svgs.delete(realm);if(box.dataset.realm!==realm)return;
    const img=document.createElement('img');img.alt='';img.decoding='async';img.src='/arena-6/'+(ART[e.art]||'boss')+'-small.webp';
    box.replaceChildren(img);box.dataset.art='raster';
  });
}
function enemy(root,e,feedback){
  if(!root||!e)return;
  let v=cache.get(root);
  if(!v){
    root.replaceChildren();
    const head=el('div','enemy-head',undefined,root);
    el('small','empire-kicker','MACERA',head);
    const name=el('h2','','',head);
    const bar=el('div','enemy-health',undefined,head);const fill=el('div','enemy-fill',undefined,bar);const hp=el('strong','enemy-hp','',bar);
    const stage=el('div','enemy-stage',undefined,root);
    const hero=el('img','enemy-hero',undefined,stage);hero.alt='';hero.decoding='async';
    el('span','hero-shot',undefined,stage).setAttribute('aria-hidden','true');
    const img=el('div','enemy-creature',undefined,stage);img.setAttribute('aria-hidden','true');
    const word=el('strong','enemy-word','',stage);word.setAttribute('aria-hidden','true');
    const dmg=el('span','enemy-dmg','',stage);dmg.setAttribute('aria-hidden','true');
    const line=el('p','enemy-line','',root);line.setAttribute('role','status');
    v={name,fill,hp,stage,img,hero,word,dmg,line};cache.set(root,v);
  }
  root.dataset.realm=e.realm;root.style.setProperty('--realm',e.color);root.style.setProperty('--size',String(0.6+0.07*(e.stage||0)));
  v.stage.style.setProperty('--backdrop','url(/arena-6/'+e.backdrop+'-small.webp)');
  root.dataset.tier=String(e.stage||0);
  // Oyuncunun sınıf figürü düşmanın karşısında; sınıfa göre saldırı efekti CSS'te.
  if(e.hero){root.dataset.hero=e.hero;const src='/arena-7/cast-'+encodeURIComponent(e.hero)+'.webp';if(v.hero.getAttribute('src')!==src)v.hero.src=src;}
  else delete root.dataset.hero;
  if(v.img.dataset.realm!==e.realm){v.img.dataset.realm=e.realm;creature(v.img,e);}
  v.name.textContent=e.name;
  v.fill.style.width=Math.max(0,100*e.hp/e.maxHP)+'%';
  v.hp.textContent=e.hp+' / '+e.maxHP+' Can';
  root.toggleAttribute('data-defeated',e.hp===0);
  if(!feedback){root.removeAttribute('data-exchange');v.word.textContent='';v.dmg.textContent='';v.line.textContent='Doğru ve hızlı cevaplar '+e.name+' adlı düşmana hasar verir.';return;}
  const hit=e.damage>0;
  root.dataset.exchange='';void root.offsetWidth;
  root.dataset.exchange=hit?(e.hp===0?'finish':e.impact==='empowered'?'empowered':'strike'):'counter';
  v.word.textContent=hit?(e.hp===0?'ZAFER!':e.impact==='empowered'?'SINIF GÜCÜ!':'VURUŞ!'):'KARŞI SALDIRI!';
  v.dmg.textContent=hit?'−'+e.damage:'';
  v.line.textContent=hit?(e.hp===0?e.name+' yenildi!':e.name+' '+e.damage+' hasar aldı.'):e.name+' karşı saldırdı.';
}

/** Sonuç ekranı satırı. */
function verdict(node,info){
  if(!node)return;node.replaceChildren();node.classList.toggle('hidden',!info);
  if(!info)return;
  el('b','',info.won?stars(info.stars):'Düşman ayakta kaldı',node);
  if(info.won)el('span','',info.first?' · İlk zafer: +'+info.gold+' altın':' · En iyi: '+stars(info.best),node);
}

window.ArenaCampaign={load,render,enemy,verdict};
})();
