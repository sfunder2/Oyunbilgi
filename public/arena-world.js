'use strict';
(()=> {
const NS='http://www.w3.org/2000/svg';
function svg(tag,attrs={},parent){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(parent)parent.append(e);return e;}
function el(tag,cls,text,parent){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;if(parent)parent.append(e);return e;}
function label(p,x,y,t,cls){const e=svg('text',{x,y,class:cls,'text-anchor':'middle'},p);e.textContent=t;return e;}
function mapTools(controls, viewport, canvas, initial={scale:1,fit:false}){
 const tools=el('div','empire-zoom',undefined,controls);
 let {scale,fit}=initial;
 function applySize(){
  canvas.style.width=(scale*100)+'%';
  canvas.style.minWidth=fit?'0':'calc(var(--world-map-min) * '+scale+')';
 }
 function resize(next, reset=false){
  const {clientWidth,clientHeight,scrollLeft,scrollTop}=viewport;
  const x=scrollLeft+clientWidth/2, y=scrollTop+clientHeight/2;
  const width=canvas.getBoundingClientRect().width;
  scale=Math.max(1,Math.min(2,next));
  fit=reset;
  applySize();
  const ratio=width?canvas.getBoundingClientRect().width/width:1;
  viewport.scrollTo(reset?0:x*ratio-clientWidth/2, reset?0:y*ratio-clientHeight/2);
 }
 for(const [text,action] of [['−',()=>resize(scale-.25)],['+',()=>resize(scale+.25)],['Sığdır',()=>resize(1,true)]]){
  const button=el('button','empire-tool',text,tools);
  button.type='button';
  button.onclick=action;
 }
 applySize();
 let drag=null, suppressClick=false;
 viewport.addEventListener('pointerdown',event=>{
  suppressClick=false;
  if(event.pointerType!=='mouse'||event.button!==0||(viewport.scrollWidth<=viewport.clientWidth&&viewport.scrollHeight<=viewport.clientHeight))return;
  drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};
 });
 viewport.addEventListener('pointermove',event=>{
  if(drag?.id!==event.pointerId)return;
  if(!(event.buttons&1)){drag=null;return;}
  const x=event.clientX-drag.x, y=event.clientY-drag.y;
  if(!suppressClick&&Math.hypot(x,y)<5)return;
  if(!suppressClick){
   suppressClick=true;
   viewport.setPointerCapture(event.pointerId);
  }
  viewport.scrollTo(drag.left-x,drag.top-y);
 });
 for(const type of ['pointerup','pointercancel'])viewport.addEventListener(type,()=>{drag=null;});
 viewport.addEventListener('click',event=>{
  if(!suppressClick||event.detail===0)return;
  suppressClick=false;
  event.stopPropagation();
 },true);
 return {tools,snapshot:()=>({scale,fit})};
}

const realms=[
 {x:170,y:155,c:'#44bfff',icon:'❄',name:'BUZ KRALLIĞI'},
 {x:580,y:145,c:'#ff6668',icon:'♜',name:'EJDERHA DİYARI'},
 {x:150,y:405,c:'#bc79ff',icon:'☾',name:'GÖLGE ORMANI'},
 {x:385,y:275,c:'#f98e42',icon:'▲',name:'ATEŞ ÜLKESİ'},
 {x:450,y:465,c:'#efc45d',icon:'♛',name:'ALTIN VADİ'},
 {x:790,y:390,c:'#30d9c7',icon:'✦',name:'KRİSTAL ADALARI'}
];
// Five interlocking irregular polygons per continent, with shared edges.
const shapes=[
 [[-119,-47],[-80,-95],[-26,-80],[-8,-31],[-40,7],[-110,14]],
 [[-26,-80],[22,-106],[83,-80],[112,-24],[48,-9],[-8,-31]],
 [[-110,14],[-40,7],[-8,-31],[48,-9],[32,42],[-25,61],[-83,62]],
 [[48,-9],[112,-24],[125,32],[83,72],[32,42]],
 [[-83,62],[-25,61],[32,42],[83,72],[45,101],[-14,85],[-61,110]]
];
const centers=[[-68,-42],[47,-57],[-32,23],[82,25],[0,77]];
function points(shape){return shape.map(p=>p.join(',')).join(' ');}
function makeMap(root){
 const uid=root.id||'empire';
 root.replaceChildren();const top=el('div','empire-header',undefined,root);
 const title=el('div','',undefined,top);el('small','empire-kicker','ARENA · DÜNYA FETHİ',title);el('h2','','Bilgi İmparatorluğu',title);
 const stats=el('div','empire-stats',undefined,top);
 const controls=el('div','empire-controls',undefined,root);
 const status=el('strong','empire-status','Savaş alanı hazırlanıyor',controls);status.setAttribute('role','status');
 const viewport=el('div','empire-viewport',undefined,root);
 const canvas=svg('svg',{viewBox:'0 0 1000 600',class:'empire-svg',role:'group','aria-label':'Otuz bölgeli fantastik savaş haritası'},viewport);
 const {tools:zoom}=mapTools(controls,viewport,canvas);
 const defs=svg('defs',{},canvas);
 const sea=svg('radialGradient',{id:uid+'-sea'},defs);svg('stop',{offset:'0%','stop-color':'#20576c'},sea);svg('stop',{offset:'100%','stop-color':'#0a1d32'},sea);
 const pattern=svg('pattern',{id:uid+'-grid',width:52,height:52,patternUnits:'userSpaceOnUse'},defs);svg('path',{d:'M0 0L52 52M52 0L0 52',stroke:'#b1d1d6','stroke-opacity':'.09',fill:'none'},pattern);
 svg('rect',{width:1000,height:600,fill:'url(#'+uid+'-sea)'},canvas);
 svg('image',{class:'empire-terrain',href:'/arena-6/conquest.webp',width:1000,height:600,preserveAspectRatio:'xMidYMid slice','aria-hidden':'true','pointer-events':'none'},canvas);
 svg('rect',{width:1000,height:600,fill:'url(#'+uid+'-grid)'},canvas);
 const layer=svg('g',{},canvas);const paths=[], realmCounts=[];
 for(const [a,b] of [[0,1],[0,2],[0,3],[1,3],[1,5],[2,4],[3,4],[3,5],[4,5]])svg('path',{d:'M'+realms[a].x+' '+realms[a].y+' Q500 300 '+realms[b].x+' '+realms[b].y,fill:'none',stroke:'#e5d7aa','stroke-opacity':'.45','stroke-width':2,'stroke-dasharray':'6 9'},layer);
 realms.forEach((realm,c)=>{
 const g=svg('g',{transform:'translate('+realm.x+' '+realm.y+') rotate('+[-12,8,14,-9,11,-15][c]+') scale('+[.92,1,.95,.78,.83,1.02][c]+')'},layer);
 shapes.forEach((shape,i)=>{
 const id=c*5+i;const tile=svg('g',{class:'empire-tile',tabindex:0,role:'button','data-tile':id},g);
 const poly=svg('polygon',{points:points(shape),fill:realm.c,'fill-opacity':'.28',stroke:realm.c,'stroke-width':3,'stroke-linejoin':'round'},tile);
 const [x,y]=centers[i];
 const terrain=svg('g',{'pointer-events':'none',opacity:'.65',transform:'translate('+x+' '+(y-14)+')'},tile);
 if(c===0||c===1||c===3)svg('path',{d:'M-24 10L-11 -12L-3 0L9 -20L25 10Z',fill:'#081a29',stroke:realm.c,'stroke-width':1.2},terrain);
 else if(c===2||c===4)for(const xx of [-13,0,13])svg('path',{d:'M'+xx+' -14l-7 15h14z',fill:'#081a29',stroke:realm.c,'stroke-width':1},terrain);
 else svg('path',{d:'M-18 6l8-16 8 16 11-22 12 22z',fill:'#081a29',stroke:realm.c,'stroke-width':1},terrain);
 const mark=label(tile,x,y+6,i===0?'♜':'•','empire-marker');const tt=svg('title',{},tile);
 paths[id]={tile,poly,mark,tt,realm};
 tile.addEventListener('click',()=>inspect(id));tile.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();inspect(id);}});
 });
 label(g,c===4?29:0,-116,realm.name,'empire-realm-name');realmCounts[c]=label(g,c===3?-36:0,128,'0 / 5','empire-realm-name');
 });
 // Original decorative navigation compass, wave lines and mountains.
 const compass=svg('g',{transform:'translate(925 95)'},canvas);svg('circle',{r:39,fill:'#0b2337',stroke:'#bca87a','stroke-width':2},compass);svg('path',{d:'M0 -35L8 -8L35 0L8 8L0 35L-8 8L-35 0L-8 -8Z',fill:'#d9c795'},compass);label(compass,0,-46,'K','empire-realm-name');
 for(let i=0;i<8;i++)svg('path',{d:'M'+(20+i*120)+' 565q12 -8 24 0t24 0',fill:'none',stroke:'#a4d2dd','stroke-opacity':'.4','stroke-width':2},canvas);
 const detail=el('div','empire-detail',undefined,root);detail.setAttribute('aria-live','polite');
 const legend=el('div','empire-legend',undefined,root);for(const [color,t] of [['#35aaff','Mavi takım'],['#f65a6e','Kırmızı takım'],['#697b8c','Tarafsız'],['#ffe19a','Savaş hedefi']]){const item=el('span','',undefined,legend);const dot=el('i','',undefined,item);dot.style.background=color;item.append(document.createTextNode(t));}
 let data=null,selected=null,actions=null;
 const warLog=el('div','empire-warlog',undefined,root);
 function inspect(id){selected=id;const t=data?.tiles.find(t=>t.id===id);if(!t)return;detail.replaceChildren();el('b','',t.name+(t.capital?' · Başkent':''),detail);el('span','',t.continent+' · '+(t.owner==='A'?'Mavi takım':t.owner==='B'?'Kırmızı takım':'Tarafsız')+(data.active===id?' · Bu sorunun hedefi':''),detail);paths.forEach((p,i)=>{p.tile.classList.toggle('inspected',i===id);p.tile.setAttribute('aria-pressed',String(i===id));});
 if(actions?.team===data.attackTeam&&data.legalTargets?.includes(id)&&!data.locked){const button=el('button','empire-attack','⚔ '+(t.owner?'Saldırı hedefi seç':'Fetih hedefi seç'),detail);button.type='button';button.onclick=async()=>{button.disabled=true;try{await actions.select(id);}catch(e){status.textContent=e.message;button.disabled=false;}};}
 const links=data.neighbors?.[id]||[];if(links.length)el('small','','Komşu bölgeler: '+links.map(x=>data.tiles[x]?.name).filter(Boolean).join(', '),detail);}
 const full=el('button','empire-tool','Tam ekran',zoom);full.type='button';full.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await (root.id==='empireMap'?document.getElementById('view-game'):root).requestFullscreen();}catch{status.textContent='Bu tarayıcı harita tam ekranını desteklemiyor.';}};
 return function update(next,opts){data=next;actions=opts;const a=next.tiles.filter(t=>t.owner==='A').length,b=next.tiles.filter(t=>t.owner==='B').length;stats.replaceChildren();el('span','team-a','MAVİ '+a+' / 30',stats);el('span','team-b','KIRMIZI '+b+' / 30',stats);el('span','neutral','BOŞ '+(30-a-b),stats);if(next.strength){el('span','team-a','GÜÇ '+next.strength.A,stats);el('span','team-b','GÜÇ '+next.strength.B,stats);}
 next.continents.forEach((c,i)=>{if(realmCounts[i])realmCounts[i].textContent='M '+c.A+' · K '+c.B+' / 5';});
 for(const t of next.tiles){const p=paths[t.id];if(!p)continue;p.poly.setAttribute('fill',t.owner==='A'?'#167ac6':t.owner==='B'?'#bc3548':p.realm.c);p.poly.setAttribute('fill-opacity',t.owner?'.76':'.24');p.poly.setAttribute('stroke',t.owner==='A'?'#56c9ff':t.owner==='B'?'#ff8090':p.realm.c);p.tile.classList.toggle('target',next.active===t.id);p.tile.classList.toggle('legal',actions?.team===next.attackTeam&&!!next.legalTargets?.includes(t.id));p.tile.classList.toggle('captured',next.active==null&&next.last?.id===t.id&&!!next.last.owner);p.mark.textContent=t.capital?'♜':t.owner?'⚑':'·';p.tt.textContent=t.name;p.tile.setAttribute('aria-label',t.name+' '+(t.owner||'Tarafsız')+(next.active===t.id?' savaş hedefi':''));}
 const target=next.tiles.find(t=>t.id===next.active);const last=next.tiles.find(t=>t.id===next.last?.id);status.textContent=target?'⚔ Savaş hedefi: '+target.name:last?(next.last.owner?(next.last.owner==='A'?'Mavi':'Kırmızı')+' takım '+last.name+' bölgesini fethetti!':last.name+' tarafsız kaldı.'):'Dünya haritası';if(target&&next.attackTeam)status.textContent=(next.attackTeam==='A'?'Mavi':'Kırmızı')+' takım saldırıyor · '+target.name+(next.locked?' · Hedef kilitlendi':' · Hedef seçilebilir');
 if(next.last?.defended&&!target)status.textContent=last.name+' savunuldu!';
 warLog.replaceChildren();el('strong','','Savaş günlüğü',warLog);for(const entry of (next.log||[]).slice().reverse()){el('div','empire-log-line',(entry.owner?(entry.owner==='A'?'🔵 Mavi':'🔴 Kırmızı')+' takım fethetti: ':entry.defended?'🛡 Savunuldu: ':'⚔ Tarafsız kaldı: ')+entry.name,warLog);}if(!next.log?.length)el('small','','İlk savaş henüz sonuçlanmadı.',warLog);
 inspect(selected??target?.id??last?.id??0);
 };
}
const instances=new WeakMap();
function conquest(root,data,opts){if(!data||!root)return;let update=instances.get(root);if(!update){update=makeMap(root);instances.set(root,update);}update(data,opts);}
const branches={FPS:{c:'#39baff',icon:'⌖',names:['Nişancı','Refleks','Harita bilgisi','Takım taktiği','Silah bilgisi','Keskin göz','Arena uzmanı','Rekabetçi','Elit nişancı','FPS efsanesi']},RPG:{c:'#f35c68',icon:'⚔',names:['Maceracı','Hikâye avcısı','Eşya bilgisi','Görev ustası','Boss bilgisi','Karakter uzmanı','Zindan rehberi','Destan yazarı','Kahraman','RPG efsanesi']},Strateji:{c:'#64dd83',icon:'♜',names:['Planlayıcı','Kaynak ustası','Taktikçi','Savunmacı','Komutan','Harita uzmanı','İmparator','Fatih','Baş stratejist','Strateji efsanesi']},Yarış:{c:'#ffd166',icon:'◴',names:['Çaylak pilot','Viraj ustası','Pist bilgisi','Ralli uzmanı','Hız tutkunu','Araç uzmanı','Nitro ustası','Şampiyon','Elit pilot','Yarış efsanesi']},Korku:{c:'#bc7cff',icon:'☾',names:['Kaşif','Gerilim tutkunu','Gizem avcısı','Hayatta kalan','Canavar bilgisi','Karanlık rehber','Korkusuz','Gece ustası','Gölge avcısı','Korku efsanesi']}};
const masteryViews=new WeakMap();
function mastery(root,skills,username){
 const previous=masteryViews.get(root);
 const samePlayer=previous?.username===username&&previous!=null;
 const saved=samePlayer?previous:null;
 const focused=root.contains(document.activeElement)?document.activeElement.dataset.masteryFocus:null;
 const scrollLeft=saved?.viewport.scrollLeft||0;
 const scrollTop=saved?.viewport.scrollTop||0;
 root.replaceChildren();root.classList.add('mastery-world');const head=el('div','mastery-heading',undefined,root);el('small','empire-kicker','OYUNCU USTALIĞI',head);el('h2','','Efsane yolculuğun',head);
 const overview=el('div','mastery-overview',undefined,root);overview.setAttribute('aria-label','Uzmanlık ilerlemeleri');
 const branchButtons=new Map();
 for(const skill of skills.filter(skill=>branches[skill.name])){
   const button=el('button','mastery-branch',undefined,overview);button.type='button';button.dataset.masteryFocus='overview-'+skill.name;
   button.style.setProperty('--branch-color',branches[skill.name].c);
   el('b','',skill.name,button);el('small','',skill.level+' / 10 · '+skill.correct+' doğru',button);
   const progress=el('progress','',undefined,button);progress.max=10;progress.value=skill.level;progress.setAttribute('aria-label',skill.name+' seviyesi');
   branchButtons.set(skill.name,button);
   button.onclick=()=>{branch.value=skill.name;level.value=Math.min(9,Math.max(0,skill.level));selectNode();};
 }
 const toolbar=el('div','mastery-tools',undefined,root);
 const branch=el('select','',undefined,toolbar);
 branch.setAttribute('aria-label','Ustalık dalı');
 branch.dataset.masteryFocus='branch';
 for(const skill of skills.filter(skill=>branches[skill.name])){
  const option=el('option','',skill.name,branch);
  option.value=skill.name;
 }
 const level=el('select','',undefined,toolbar);
 level.setAttribute('aria-label','Ustalık seviyesi');
 level.dataset.masteryFocus='level';
 for(let i=0;i<10;i++){
  const option=el('option','',(i+1)+'. seviye',level);
  option.value=i;
 }
 const wrap=el('div','mastery-scroll',undefined,root);const g=svg('svg',{viewBox:'0 0 900 620',class:'mastery-svg',role:'group','aria-label':'Beş uzmanlık dalı ve elli yetenek'},wrap);
 const {snapshot}=mapTools(toolbar,wrap,g,saved?.snapshot());
 const view={username,viewport:wrap,snapshot,selected:null};
 masteryViews.set(root,view);
 for(const r of [80,150,220,285])svg('circle',{cx:450,cy:310,r,fill:'none',stroke:'#bda56b','stroke-opacity':'.16','stroke-dasharray':'4 8'},g);
 for(let i=0;i<65;i++){const x=(i*137.4)%900,y=(i*83.7)%620;svg('circle',{cx:x,cy:y,r:i%7===0?1.7:.8,fill:'#c6d4ff',opacity:.32},g);}
 const detail=el('div','mastery-detail',undefined,root);detail.setAttribute('aria-live','polite');let selected=null;const nodes=[];
 function choose(skill,i,node){if(selected){selected.classList.remove('selected');selected.setAttribute('aria-pressed','false');}selected=node;node.classList.add('selected');node.setAttribute('aria-pressed','true');view.selected=node.dataset.masteryFocus;branch.value=skill.name;level.value=i;for(const [name,button] of branchButtons)button.setAttribute('aria-pressed',String(name===skill.name));const b=branches[skill.name];const req=i*20;detail.replaceChildren();const intro=el('div','mastery-detail-title',undefined,detail);el('span','mastery-detail-icon',b.icon,intro).style.color=b.c;const words=el('div','',undefined,intro);el('small','empire-kicker',skill.name+' · SEVİYE '+(i+1),words);el('h3','',b.names[i],words);el('span','mastery-lock-state',skill.correct>=req?'✓ Açıldı':'🔒 Kilitli',intro);
 el('p','',req===0?'Bu uzmanlık dalının başlangıç yeteneği.':req+' doğru cevap ile açılan ustalık unvanı.',detail);const progress=el('progress','',undefined,detail);progress.max=Math.max(1,req);progress.value=req===0?1:Math.min(req,skill.correct);el('small','',skill.correct+' doğru · '+(skill.accuracy==null?'Henüz isabet verisi yok':'%'+skill.accuracy+' isabet')+' · '+Math.max(0,req-skill.correct)+' doğru kaldı',detail);}
 const angle=[-153,-90,-27,126,54];
 skills.forEach((skill,bidx)=>{const b=branches[skill.name];if(!b)return;const theta=angle[bidx]*Math.PI/180;const cx=450+Math.cos(theta)*270,cy=310+Math.sin(theta)*270;
 const route=[];for(let i=0;i<10;i++){const row=Math.floor(i/2),side=i%2===0?-1:1;const dist=92+row*35;const spread=side*(17+row*5);const x=450+Math.cos(theta)*dist-Math.sin(theta)*spread,y=310+Math.sin(theta)*dist+Math.cos(theta)*spread;route.push([x,y]);}
 route.forEach(([x,y],i)=>{const prev=i<2?[450,310]:route[i-2];svg('path',{d:'M'+prev.join(' ')+'L'+x+' '+y,stroke:b.c,'stroke-width':i<skill.level?4:2,opacity:i<skill.level?.8:.24,fill:'none'},g);});
 label(g,cx,cy-21,skill.name.toUpperCase(),'mastery-branch-label').setAttribute('fill',b.c);label(g,cx,cy-5,'SEVİYE '+skill.level+' / 10','mastery-branch-level');
 route.forEach(([x,y],i)=>{const unlocked=skill.correct>=i*20;const n=svg('g',{class:'mastery-node '+(unlocked?'unlocked':'locked'),tabindex:0,role:'button','aria-pressed':'false','aria-label':b.names[i]+' '+(unlocked?'açık':'kilitli'),'data-mastery-focus':bidx+'-'+i},g);svg('circle',{cx:x,cy:y,r:15,fill:unlocked?b.c:'#182039','fill-opacity':unlocked?.28:1,stroke:b.c,'stroke-opacity':unlocked?1:.45,'stroke-width':unlocked?3:1.5},n);label(n,x,y+4,unlocked?(i===0?b.icon:String(i+1)):'🔒','mastery-node-label');const t=svg('title',{},n);t.textContent=b.names[i];n.onclick=()=>choose(skill,i,n);n.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(skill,i,n);}};nodes.push([skill,i,n]);});
 });
 svg('circle',{cx:450,cy:310,r:64,fill:'#bb85ff','fill-opacity':'.09',stroke:'#bfa0ff','stroke-opacity':'.5','stroke-width':2},g);svg('circle',{cx:450,cy:310,r:51,fill:'#1b1832',stroke:'#ffda84','stroke-width':3},g);label(g,450,303,'♛','mastery-crown');label(g,450,326,'GAMING','mastery-core');label(g,450,341,'MASTER','mastery-core');
 function selectNode(){
  const match=nodes.find(([skill,i])=>skill.name===branch.value&&i===Number(level.value));
  if(!match)return;
  choose(...match);
  const bounds=match[2].getBoundingClientRect(), viewport=wrap.getBoundingClientRect();
  wrap.scrollLeft+=bounds.left+bounds.width/2-viewport.left-viewport.width/2;
 }
 branch.addEventListener('change',selectNode);
 level.addEventListener('change',selectNode);
 const initial=nodes.find(([, ,node])=>node.dataset.masteryFocus===saved?.selected)||nodes[0];
 if(initial)choose(...initial);
 wrap.scrollTo(scrollLeft,scrollTop);
 if(samePlayer&&focused)root.querySelector('[data-mastery-focus="'+focused+'"]')?.focus({preventScroll:true});
}
window.ArenaWorld={conquest,mastery};
})();
