'use strict';
// Kahramanım: sınıf seçimi, seviye ve yetenek yuvaları. Boss Rush'ta yetenek düğmeleri.
// Veri sunucudan gelir (/api/hero); burada yalnızca çizilir ve seçim gönderilir.
(()=>{
const el=(tag,cls,t,p)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(t!==undefined)e.textContent=t;if(p)p.append(e);return e;};
const NS='http://www.w3.org/2000/svg';
// Sınıf ve yetenek amblemleri: 48×48 tuvalde sade vektör çizimler.
const ICONS={
  nisanci:'M24 6v8M24 34v8M6 24h8M34 24h8M24 14a10 10 0 1 0 .01 0M24 21v6M21 24h6',
  buyucu:'M14 42 32 14M32 14l4-8 2 9 8 2-9 3-2 8-3-8-8-2zM12 44l4-4',
  stratejist:'M12 42h24M15 42V22h18v20M15 22l-3-6h6l2 4h8l2-4h6l-3 6M22 42v-8h4v8',
  pilot:'M24 8a16 16 0 1 0 .01 0M24 18a6 6 0 1 0 .01 0M24 8v10M10 30l9-3M38 30l-9-3',
  avci:'M6 24s7-11 18-11 18 11 18 11-7 11-18 11S6 24 6 24zM24 18a6 6 0 1 0 .01 0M30 8a10 10 0 0 1 6 6',
  guard:'M24 6 38 11v11c0 10-6 17-14 20-8-3-14-10-14-20V11zM18 24l5 5 8-9',
  crit:'M26 4 12 28h11l-3 16 16-25H25z',
  time:'M24 10a16 16 0 1 0 .01 0M24 16v9l6 4M18 4h12',
  pierce:'M6 42 34 14M28 10h10v10M10 32l6 6M14 28l6 6',
};
function icon(name,cls){
  const svg=document.createElementNS(NS,'svg');svg.setAttribute('viewBox','0 0 48 48');svg.setAttribute('class',cls||'hero-icon');svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(NS,'path');path.setAttribute('d',ICONS[name]||'');svg.append(path);return svg;
}

let api=null,busy=false,current=null,avatar=null,username='';

// Özgün beş sınıf portresi OpenAI ile üretildi ve tek WebP dosyasına dönüştürüldü.
const panels=['nisanci','buyucu','stratejist','pilot','avci'];
function classArt(parent, name, id){
  const panel=el('span',name+' champion-art',undefined,parent);
  panel.setAttribute('aria-hidden','true');
  panel.style.setProperty('--panel-x',panels.indexOf(id)*25+'%');
}
function render(root,data){
  current=data;
  root.replaceChildren();
  const cls=data.classes.find(c=>c.id===data.class);
  root.style.setProperty('--hero-color',cls?cls.color:'#e8b45a');
  root.dataset.heroClass=data.class||'';
  // Arena için üretilen beş şeffaf WebP figür. Seçim yapılana kadar büyücü önizlemesi.
  const art=document.getElementById('launchArt');
  if(art){
    const id=cls?.id||'buyucu';
    if(art.dataset.cast!==id){
      art.dataset.cast=id;
      art.src='/arena-7/cast-'+id+'.webp';
    }
    document.getElementById('launchName').textContent=cls?.name||'Kahramanını seç';
    document.getElementById('launchClass').textContent=cls?'Sv. '+data.level+' · '+data.title+'  →':'Sınıfları incele →';
    document.getElementById('launch').style.setProperty('--aura',cls?.color||'#ff914f');
  }
  const look=data.cosmetics||{};
  window.ArenaEight.dress(cls?.id,look);
  for(const target of [document.getElementById('launch'),document.getElementById('view-game')]){
    target.dataset.cloak=look.cloak?.id||'';
    target.style.setProperty('--weapon',look.weapon?.color||'transparent');
    target.style.setProperty('--bolt',look.weapon?.color||'#ffe097');
  }
  if(look.ring){root.dataset.ring=look.ring.color==='prism'?'prism':'on';root.style.setProperty('--ring',look.ring.color);}else{delete root.dataset.ring;root.style.removeProperty('--ring');}
  const head=el('div','hero-head',undefined,root);
  el('span','eyebrow','KAHRAMANIM',head);
  el('h2','', cls?cls.name+' · '+data.title:'Sınıfını seç',head);

  const layout=el('div','hero-layout',undefined,root);
  const card=el('div','hero-card',undefined,layout);
  // Seçilen sınıfın tam boy figürü; oyuncunun portresi önünde madalyon olarak durur.
  let host=card;
  if(cls){
    host=el('div','hero-stage',undefined,card);
    const figure=el('img','hero-figure',undefined,host);figure.src='/arena-7/cast-'+cls.id+'.webp';figure.alt='';
  }
  const frame=el('div','hero-frame',undefined,host);
  const portrait=el('div','hero-portrait',undefined,frame);
  window.ArenaShowcase?.portrait(portrait,username||'oyuncu',avatar);
  if(cls){const badge=el('span','hero-badge',undefined,frame);badge.append(icon(cls.id));badge.title=cls.name;}
  const lvl=el('div','hero-level-ring',undefined,frame);el('b','',String(data.level),lvl);el('small','','SEVİYE',lvl);
  el('b','hero-title',data.title,card);
  if(cls){
    const tools=el('div','profile-rig-tools',undefined,card);
    const toggle=el('button','ghost profile-rig-toggle','3D görünüm',tools);toggle.type='button';toggle.onclick=()=>window.ArenaEight.toggle();
    for(const [txt,angle,label] of [['↶',-Math.PI/5,'Sola döndür'],['↷',Math.PI/5,'Sağa döndür']]){
      const rotate=el('button','ghost profile-rig-turn',txt,tools);rotate.type='button';rotate.setAttribute('aria-label',label);rotate.onclick=()=>window.ArenaEight.turn(angle);
    }
  }
  if(cls){const notice=el('small','profile-rig-notice','',card);notice.setAttribute('role','status');}
  const gear=el('div','equipped-kit',undefined,card);
  el('h3','','Kuşanılan ekipman',gear);
  for(const [slot,label] of [['weapon','Silah'],['cloak','Zırh'],['ring','Portre'],['fx','Efekt']]){
    const item=look[slot],part=el('div','kit-slot',undefined,gear);
    if(item&&['weapon','cloak'].includes(slot)){const img=el('img','kit-art',undefined,part);img.src='/arena-9/'+item.id+'.webp';img.alt='';}
    el('small','',label,part);el('b','',item?.name||'Varsayılan',part);
  }
  if(look.title){const t=el('span','hero-equipped-title',look.title.name,card);t.style.setProperty('--title',look.title.color);}
  const xp=el('progress','hero-xp',undefined,card);xp.max=data.max?1:data.needed;xp.value=data.max?1:data.current;xp.setAttribute('aria-label','Seviye ilerlemesi');
  el('small','muted',data.max?'En yüksek seviyedesin.':'Sonraki seviyeye '+(data.needed-data.current)+' XP',card);
  el('p','hero-perk',cls?cls.perk:'Sınıf, Boss Rush\'ta kendi dalındaki sorularda hasarını artırır. Puanını ve ELO\'nu etkilemez.',card);

  const side=el('div','hero-side',undefined,layout);
  el('h3','','Sınıf',side);
  const classes=el('div','hero-classes',undefined,side);
  classes.setAttribute('role','group');classes.setAttribute('aria-label','Sınıf seç');
  for(const c of data.classes){
    const b=el('button','hero-class',undefined,classes);b.type='button';b.dataset.heroClass=c.id;
    b.style.setProperty('--c',c.color);b.setAttribute('aria-pressed',String(c.id===data.class));
    classArt(b,'hero-class-figure',c.id);
    el('b','',c.name,b);el('small','',c.group,b);
    b.onclick=()=>save({class:c.id});
  }
  el('h3','','Yetenekler · '+data.equipped.length+'/'+data.maxEquipped+' kuşanıldı',side);
  const skills=el('div','hero-skills',undefined,side);
  for(const s of data.skills){
    const b=el('button','hero-skill'+(s.unlocked?'':' locked')+(s.equipped?' equipped':''),undefined,skills);b.type='button';b.dataset.heroSkill=s.id;
    b.disabled=!s.unlocked;b.setAttribute('aria-pressed',String(s.equipped));
    b.append(icon(s.id));
    const t=el('span','',undefined,b);el('b','',s.name,t);el('small','',s.unlocked?s.desc:'Seviye '+s.unlock+'\'de açılır',t);
    b.onclick=()=>{
      const next=s.equipped?data.equipped.filter(id=>id!==s.id):[...data.equipped,s.id];
      if(next.length>data.maxEquipped)next.shift();
      save({skills:next});
    };
  }
  el('p','muted hero-note','Yetenekler yalnızca Boss Rush\'ta, her maç bir kez kullanılır.',side);
  const status=el('p','hero-status','',root);status.id='heroStatus';status.setAttribute('role','status');
  window.ArenaEight.lobby();
}

async function save(body){
  const root=document.getElementById('heroHub');
  if(busy||!api||!root)return;busy=true;
  const focus=document.activeElement?.dataset;const key=focus?.heroClass?['heroClass',focus.heroClass]:focus?.heroSkill?['heroSkill',focus.heroSkill]:null;
  try{
    render(root,await api('/api/hero',body));
    (root.querySelector('.hero-stage')||root.querySelector('.hero-frame'))?.classList.add('pulse');
    if(key)root.querySelector('[data-'+(key[0]==='heroClass'?'hero-class':'hero-skill')+'="'+key[1]+'"]')?.focus({preventScroll:true});
    root.querySelector('#heroStatus').textContent='Kaydedildi.';
  }catch(e){const s=root.querySelector('#heroStatus');if(s)s.textContent=e.message;}
  finally{busy=false;}
}

async function load(fetcher,opts={}){
  api=fetcher;avatar=Number.isInteger(opts.avatar)?opts.avatar:null;username=opts.username||'';
  const root=document.getElementById('heroHub');if(!root)return;
  try{render(root,await api('/api/hero'));}catch(e){root.textContent='Kahraman yüklenemedi.';}
}

/* Boss Rush yetenek çubuğu */
const NAMES={guard:'Kalkan',crit:'Kritik Vuruş',time:'Zaman Bükücü',pierce:'Delici Vuruş'};
function matchBar(root,skills,state,onUse){
  if(!root)return;
  root.replaceChildren();
  root.classList.toggle('hidden',!skills.length);
  for(const id of skills){
    const b=el('button','skill-btn',undefined,root);b.type='button';b.dataset.skill=id;
    b.append(icon(id,'skill-icon'));el('span','',NAMES[id]||id,b);
    const armed=state.armed.has(id),used=!state.available[id];
    b.classList.toggle('armed',armed);
    b.disabled=used||armed||state.answered;
    b.setAttribute('aria-label',NAMES[id]+(armed?' (hazır)':used?' (kullanıldı)':''));
    b.onclick=()=>onUse(id,b);
  }
}

window.ArenaHero={load,render,matchBar,icon,names:NAMES};
})();
