'use strict';
// Düello sahnesi: 1v1 ve takım maçlarında iki kahraman, can barları, saldırı ve K.O.
// Sunucu her soruda { maxHP, teams:[{id,name,hp,taken,avatar,size}], ko } gönderir; burada sadece çizilir.
(()=>{
const el=(tag,cls,t,p)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(t!==undefined)e.textContent=t;if(p)p.append(e);return e;};
const SVG='http://www.w3.org/2000/svg';
const cache=new WeakMap();
const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const sparkCount=()=>reduced()?0:(window.ArenaGraphics?.particles?.()??12);

function slash(parent){
  const svg=document.createElementNS(SVG,'svg');
  svg.setAttribute('viewBox','0 0 100 100');
  svg.setAttribute('class','duel-slash');
  svg.setAttribute('aria-hidden','true');
  for(const [d,w] of [['M12 82 L88 18',7],['M22 90 L92 34',3]]){
    const path=document.createElementNS(SVG,'path');
    path.setAttribute('d',d);path.setAttribute('stroke-width',w);path.setAttribute('pathLength','1');
    svg.append(path);
  }
  parent.append(svg);
}

function build(root){
  root.replaceChildren();
  const head=el('div','duel-head',undefined,root);
  el('small','empire-kicker','DÜELLO',head);
  const status=el('p','duel-status','',head);
  status.setAttribute('role','status');
  const stage=el('div','duel-stage',undefined,root);
  const sides=[];
  for(const side of ['left','right']){
    const card=el('div','duel-fighter duel-'+side,undefined,stage);
    const figure=el('div','duel-figure',undefined,card);
    const portrait=el('div','duel-portrait',undefined,figure);
    slash(figure);
    const hit=el('strong','duel-hit','',figure);
    hit.setAttribute('aria-hidden','true');
    const sparks=el('span','duel-sparks',undefined,figure);
    sparks.setAttribute('aria-hidden','true');
    const name=el('b','duel-name','',card);
    const title=el('small','duel-title','',card);
    const bar=el('div','duel-health',undefined,card);
    const fill=el('div','duel-fill',undefined,bar);
    const trail=el('div','duel-trail',undefined,bar);
    bar.prepend(trail);
    const hp=el('span','duel-hp','',bar);
    bar.setAttribute('role','meter');
    bar.setAttribute('aria-valuemin','0');
    sides.push({card,figure,portrait,hit,sparks,name,title,bar,fill,trail,hp,avatar:undefined});
    if(side==='left')el('span','duel-vs','VS',stage);
  }
  const ko=el('strong','duel-ko','K.O.',stage);
  ko.setAttribute('aria-hidden','true');
  return {status,stage,sides,ko};
}

function burst(target,count){
  target.replaceChildren();
  for(let i=0;i<count;i++){const s=el('i','',undefined,target);s.style.setProperty('--angle',Math.round(360*i/count+Math.random()*20)+'deg');s.style.setProperty('--reach',(40+Math.random()*50|0)+'px');}
}

function restart(node,cls){node.classList.remove(cls);void node.offsetWidth;node.classList.add(cls);}

/**
 * @param {HTMLElement} root
 * @param {object} data sunucudan gelen düello durumu
 * @param {{me?:string, animate?:boolean}} opts me: oyuncunun takım kimliği (solda gösterilir)
 */
function render(root,data,opts={}){
  if(!root||!data||!Array.isArray(data.teams)||data.teams.length!==2)return;
  let view=cache.get(root);
  if(!view){view=build(root);cache.set(root,view);}
  const ordered=data.teams[1].id===opts.me?[data.teams[1],data.teams[0]]:data.teams;
  root.dataset.ko=data.ko?(data.ko===ordered[0].id?'left':'right'):'';
  ordered.forEach((team,i)=>{
    const v=view.sides[i];
    const label=team.size>1?team.name+' takımı':team.name;
    v.name.textContent=i===0&&opts.me===team.id?label+' (sen)':label;
    if(team.ring&&team.ring!=='prism')v.card.style.setProperty('--ring',team.ring);else v.card.style.removeProperty('--ring');
    v.figure.style.removeProperty('--fx');
    v.title.textContent=team.title||'';
    if(v.avatar!==team.avatar||!v.portrait.firstChild){v.avatar=team.avatar;window.ArenaShowcase?.portrait(v.portrait,team.name,team.avatar);}
    const pct=Math.max(0,Math.min(100,100*team.hp/data.maxHP));
    v.fill.style.width=pct+'%';
    v.trail.style.width=pct+'%';
    v.card.dataset.low=String(pct<=25);
    v.hp.textContent=team.hp+' / '+data.maxHP+' Can';
    v.bar.setAttribute('aria-label',label+' canı');
    v.bar.setAttribute('aria-valuemax',String(data.maxHP));
    v.bar.setAttribute('aria-valuenow',String(team.hp));
  });
  const [left,right]=ordered;
  if(!opts.animate){view.status.textContent='Doğru ve hızlı cevap rakibe hasar verir.';return;}
  const parts=[];
  ordered.forEach((team,i)=>{
    const v=view.sides[i],attacker=view.sides[1-i];
    if(team.taken>0){
      v.hit.textContent='−'+team.taken;
      restart(attacker.card,'attacking');
      const fx=ordered[1-i].fx;if(fx)v.figure.style.setProperty('--fx',fx);
      restart(v.card,'struck');
      burst(v.sparks,sparkCount());
      parts.push(ordered[1-i].name+' '+team.taken+' hasar verdi');
    }else{v.card.classList.remove('struck');}
  });
  if(!left.taken&&!right.taken){restart(view.stage,'duel-whiff');parts.push('İki taraf da ıskaladı');}
  if(left.taken&&right.taken)restart(view.stage,'duel-clash');
  if(data.ko){restart(view.ko,'show');parts.push((data.ko===left.id?left.name:right.name)+' nakavt oldu');}
  view.status.textContent=parts.join(' · ')+'.';
}

/** Sonuç ekranı için kısa özet: K.O. ya da puanla zafer. */
function verdict(data,winner){
  if(!data||!winner||winner==='draw')return winner==='draw'?'Düello berabere bitti.':'';
  const loser=data.teams.find(t=>t.id!==winner);
  return data.ko===loser?.id?'K.O.! '+loser.name+' ayakta kalamadı.':'Puanla zafer · rakibin '+loser.hp+' canı kaldı.';
}

window.ArenaDuel={render,verdict};
})();
