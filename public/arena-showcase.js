'use strict';
(()=>{
const el=(tag,cls,t,p)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(t!==undefined)e.textContent=t;if(p)p.append(e);return e;};
function portrait(root,name,selected){
  let hash=0;
  for(const c of name)hash=(Math.imul(hash,31)+c.codePointAt(0))>>>0;
  const id=Number.isInteger(selected)&&selected>=0&&selected<30?selected:hash%6;
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
  icon.setAttribute('viewBox','0 0 128 128');
  icon.setAttribute('aria-hidden','true');
  const use=document.createElementNS('http://www.w3.org/2000/svg','use');
  use.setAttribute('href','/arena-portraits.svg#hero'+id);
  icon.append(use);
  const image=el('img','arena-portrait');
  image.alt='';
  image.width=image.height=256;
  image.loading='lazy';
  image.decoding='async';
  image.addEventListener('error',()=>image.replaceWith(icon),{once:true});
  image.src='/arena-6/portrait-'+id+'.webp';
  root.replaceChildren(image);
}
function rankEmblem(rank){const colors={Bronz:'#cd8b56',Gümüş:'#c6e0f3',Altın:'#ffd166',Efsane:'#c18aff'};const c=colors[rank]||colors.Bronz;const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 80 80');icon.setAttribute('class','rank-emblem');icon.setAttribute('aria-hidden','true');icon.innerHTML='<path d="M40 4L70 21 64 57 40 76 16 57 10 21Z" fill="#171e34" stroke="'+c+'" stroke-width="3"/><path d="M40 13L61 26 55 51 40 65 25 51 19 26Z" fill="'+c+'" opacity=".2"/><path d="M20 32L31 40 40 23 49 40 60 32 54 52H26Z" fill="'+c+'" stroke="#fff1c0" stroke-width="1"/><path d="M32 58H48" stroke="'+c+'" stroke-width="3"/>';return icon;}
const cache=new WeakMap();
function royale(root,teams,username,winner){if(!root||!Array.isArray(teams))return;let v=cache.get(root);if(!v){root.replaceChildren();const head=el('header','royale-head',undefined,root);el('small','empire-kicker','BATTLE ROYALE · ELEME ARENASI',head);const title=el('h2','','Son ayakta kalan',head);const count=el('strong','royale-count','',head);const ring=el('div','royale-ring',undefined,root);const grid=el('div','royale-grid',undefined,ring);const footer=el('p','royale-note','',root);footer.setAttribute('role','status');v={title,count,grid,footer,players:new Map()};cache.set(root,v);}const list=teams.flatMap(t=>t.members.map(m=>({...m,id:t.id,score:t.score})));const alive=list.filter(m=>!m.eliminated);v.count.textContent=alive.length+' / '+list.length+' hayatta';v.title.textContent=winner===undefined?'Son ayakta kalan':winner==='draw'?'Arena berabere':winner===null?'Karşılaşma tamamlandı':'Şampiyon · '+(list.find(m=>m.id===winner)?.username||'');for(const [name,node] of v.players){if(!list.some(m=>m.username===name)){node.card.remove();v.players.delete(name);}}for(const m of list){let n=v.players.get(m.username);const fresh=!n;if(fresh){const card=el('article','royale-player',undefined,v.grid);const avatar=el('div','royale-avatar',undefined,card);portrait(avatar,m.username,m.avatar);const name=el('b','',m.username,card);const hearts=el('div','royale-hearts','',card);const score=el('small','','',card);n={card,hearts,score,wasOut:!!m.eliminated};v.players.set(m.username,n);}n.card.classList.toggle('is-me',m.username===username);n.card.classList.toggle('is-out',!!m.eliminated);n.card.classList.toggle('is-winner',winner===m.id);if(!fresh&&!n.wasOut&&m.eliminated){n.card.classList.remove('just-out');void n.card.offsetWidth;n.card.classList.add('just-out');}n.wasOut=!!m.eliminated;const lives=Math.max(0,Math.min(2,m.lives??2));n.hearts.textContent=m.eliminated?'ELENDİ':'♥'.repeat(lives)+'♡'.repeat(2-lives);n.hearts.setAttribute('aria-label',m.eliminated?'Elendi':lives+' can kaldı');n.score.textContent=(m.points??0)+' puan';}const me=list.find(m=>m.username===username);v.footer.textContent=winner!==undefined?'Maç tamamlandı.':me?.eliminated?'Seyirci modundasın · kalan oyuncuları izle.':alive.length===2?'Son iki yarışmacı!':'İki canını koru, son ayakta kalan ol.';}
function profile(root,data){if(!root||!data.profile)return;root.replaceChildren();const p=data.profile,s=p.stats;root.dataset.cosmetic=data.equipped||'bronze';const banner=el('div','showcase-banner',undefined,root);const avatar=el('div','showcase-avatar',undefined,banner);portrait(avatar,p.username,p.avatar);const identity=el('div','showcase-identity',undefined,banner);el('small','empire-kicker','OYUNCU VİTRİNİ',identity);el('h2','',p.username,identity);const rank=el('span','showcase-rank',undefined,identity);rank.append(rankEmblem(data.rank),document.createTextNode(data.rank+' · Sezon ligi'));const elo=el('div','showcase-elo',undefined,banner);el('small','','ELO',elo);el('strong','',String(s.elo),elo);const stats=el('div','showcase-stats',undefined,root);for(const [label,value] of [['Maç',s.matches],['Galibiyet',s.wins],['İsabet',s.answered?Math.round(s.correct/s.answered*100)+'%':'—'],['Sezon seviyesi',data.pass?.level??0]]){const card=el('div','showcase-stat',undefined,stats);el('strong','',String(value),card);el('small','',label,card);}const awards=el('section','showcase-awards',undefined,root);el('h3','','Kozmetik koleksiyonu',awards);const shelf=el('div','showcase-shelf',undefined,awards);for(const r of data.rewards){const tile=el('div','showcase-award '+(r.unlocked?'owned':'locked'),undefined,shelf);el('span','award-medal',r.unlocked?({bronze:'⬟',neon:'✦',gold:'♛',legend:'◆'}[r.id]||'✦'):'🔒',tile);el('b','',r.name,tile);el('small','',r.id===data.equipped?'Kuşanıldı':r.unlocked?'Kazanıldı':r.points+' sezon puanı',tile);}const history=el('section','showcase-history',undefined,root);el('h3','','Son karşılaşmalar',history);if(!data.recent.length)el('p','','Henüz tamamlanmış maç yok.',history);for(const r of data.recent){const row=el('div','showcase-match',undefined,history);row.dataset.outcome=r.outcome;el('b','',r.outcome,row);el('span','',({classic:'Klasik',sprint:'Sprint',marathon:'Maraton',conquest:'Bilgi İmparatorluğu',royale:'Battle Royale',boss:'Boss Rush',media:'Multimedya'}[r.variant]||r.variant),row);el('strong','',r.points+' P',row);}}
function collection(root,selected,save){
  const focused=root.contains(document.activeElement)?document.activeElement.dataset.avatarChoice:null;
  root.replaceChildren();
  for(let id=0;id<30;id++){
    const button=el('button','portrait-choice',undefined,root);
    button.type='button';
    button.dataset.avatarChoice=String(id);
    button.setAttribute('aria-pressed',String(selected===id));
    portrait(el('span','portrait-preview',undefined,button),'',id);
    el('small','','Karakter '+(id+1),button);
    button.onclick=()=>save({avatar:id});
  }
  const reset=el('button','ghost avatar-reset','Otomatik avatar',root);
  reset.type='button';
  reset.dataset.avatarChoice='auto';
  reset.onclick=()=>save({avatar:null});
  if(focused)root.querySelector('[data-avatar-choice="'+focused+'"]')?.focus({preventScroll:true});
}
window.ArenaShowcase={royale,profile,portrait,collection};
})();
