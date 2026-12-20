'use strict';
// Hazine: altın cüzdanı, sandık açma ve kozmetik mağaza. Fiyatlar, ödüller ve sahiplik sunucudadır (/api/shop).
(()=>{
const el=(tag,cls,t,p)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(t!==undefined)e.textContent=t;if(p)p.append(e);return e;};
const NS='http://www.w3.org/2000/svg';
function svg(markup,cls){const s=document.createElementNS(NS,'svg');s.setAttribute('viewBox','0 0 64 64');s.setAttribute('class',cls||'');s.setAttribute('aria-hidden','true');s.innerHTML=markup;return s;}
const COIN='<circle cx="32" cy="32" r="26" fill="#f4c045" stroke="#9a6a12" stroke-width="4"/><circle cx="32" cy="32" r="17" fill="none" stroke="#ffe7a1" stroke-width="3"/><path d="M27 22h10l-3 8h6L28 44l3-11h-6z" fill="#9a6a12"/>';
const CHEST='<g class="chest-body"><rect x="8" y="30" width="48" height="26" rx="4" fill="#7a4a22" stroke="#3b2210" stroke-width="3"/><rect x="8" y="30" width="48" height="7" fill="#c58a3a"/><rect x="28" y="34" width="8" height="10" rx="2" fill="#f4c045" stroke="#3b2210" stroke-width="2"/></g><g class="chest-lid"><path d="M8 30v-8a14 10 0 0 1 14-10h20a14 10 0 0 1 14 10v8z" fill="#8f5a2a" stroke="#3b2210" stroke-width="3"/><path d="M14 30V20M50 30V20" stroke="#f4c045" stroke-width="4"/></g>';
const coin=cls=>svg(COIN,cls||'coin');

function preview(item){
  const box=el('span','shop-preview shop-preview-'+item.slot);
  box.style.setProperty('--item',item.color==='prism'?'#fff':item.color);
  if(item.slot==='fx')box.append(svg('<path d="M10 54 54 10" stroke="var(--item)" stroke-width="7" stroke-linecap="round"/><path d="M18 58 58 22" stroke="var(--item)" stroke-width="3" stroke-linecap="round" opacity=".7"/><circle cx="34" cy="30" r="3" fill="#fff"/>'));
  else if(item.slot==='cloak')box.append(svg('<path d="M23 7q9 10 18 0l11 10 6 37-26 5L6 54l6-37Z" fill="var(--item)"/><path d="M32 19 19 55l13-10 13 10Z" fill="#150e39" opacity=".65"/><circle cx="32" cy="17" r="4" fill="#fff3ca"/>'));
  else if(item.id==='weapon-thunder')box.append(svg('<path d="M8 53 39 22" stroke="#fac55b" stroke-width="7"/><path d="m22 13 12-11 29 29-11 13z" fill="var(--item)"/><path d="m31 9 25 25" stroke="white" stroke-width="3"/>'));
  else if(item.id==='weapon-star')box.append(svg('<path d="M8 55 44 20" stroke="#fac55b" stroke-width="4"/><circle cx="44" cy="20" r="15" stroke="var(--item)" fill="none" stroke-width="4"/><path d="m44 7 8 13-8 13-8-13z" fill="var(--item)"/>'));
  else if(item.slot==='weapon')box.append(svg('<path d="m19 38 27-30 13-3-3 14-30 26z" fill="var(--item)"/><path d="M24 40 54 10" stroke="white" stroke-width="2"/><path d="m11 32 21 21M20 44 7 57" stroke="#ffda84" stroke-width="6"/>'));
  else if(item.slot==='ring'){const r=el('i',item.color==='prism'?'prism':'',undefined,box);r.setAttribute('aria-hidden','true');}
  else el('b','',item.name,box);
  return box;
}

let api=null,busy=false,onChange=null;

function render(root,data){
  root.replaceChildren();
  const head=el('div','shop-head',undefined,root);
  const title=el('div','',undefined,head);
  el('span','eyebrow','HAZİNE',title);
  el('h2','','Mağaza ve sandıklar',title);
  const purse=el('div','shop-purse',undefined,head);
  purse.append(coin());
  const g=el('b','',String(data.gold),purse);g.id='shopGold';
  el('small','','altın',purse);
  el('p','muted shop-rule','Altın maçlardan gelir: 5 + doğru başına 2, galibiyete +10, boss zaferine +25. Günde en fazla '+data.dailyCap+' altın (bugün '+data.today+'). Eşyalar yalnızca görünüştür, gerçek parayla satılmaz.',root);

  const chest=el('div','shop-chest',undefined,root);
  const art=el('div','chest-art',undefined,chest);art.append(svg(CHEST,'chest-svg'));
  if(data.chests)el('span','chest-count',String(data.chests),art);
  const info=el('div','',undefined,chest);
  el('b','',data.chests?data.chests+' sandığın var':'Sandığın yok',info);
  el('small','muted','Her '+data.perChest+' maçta bir sandık · sonrakine '+(data.perChest-data.progress)+' maç · Günün ilk zaferine ek sandık (en fazla 5 birikir)',info);
  const open=el('button','shop-open','Sandık aç',chest);open.type='button';open.disabled=!data.chests;open.id='openChest';
  open.onclick=()=>openChest(root,art);

  for(const [slot,label] of Object.entries(data.slots)){
    el('h3','shop-slot-title',label,root);
    if(slot==='weapon')el('p','muted','3D görünümde Ayaz buz kılıcını, Kızıl Alev çift ağızlı baltayı kuşandırır.',root);
    if(slot==='cloak')el('p','muted','3D görünümde pelerin ve zırh takımını değiştirir.',root);
    const grid=el('div','shop-grid',undefined,root);
    for(const item of data.items.filter(i=>i.slot===slot)){
      const card=el('article','shop-item rarity-'+(item.rarity==='destansı'?'epic':item.rarity==='nadir'?'rare':'common')+(item.equipped?' equipped':''),undefined,grid);
      card.dataset.item=item.id;
      card.append(preview(item));
      el('b','',item.name,card);
      el('small','shop-rarity',item.rarity,card);
      const b=el('button','',undefined,card);b.type='button';
      if(!item.owned){b.append(coin('coin sm'),document.createTextNode(' '+item.price));b.disabled=data.gold<item.price;b.setAttribute('aria-label',item.name+' satın al, '+item.price+' altın');b.onclick=()=>act('/api/shop/buy',{id:item.id},root,item.id);}
      else if(item.equipped){b.textContent='Kuşanıldı ✓';b.className='ghost';b.setAttribute('aria-label',item.name+' çıkar');b.onclick=()=>act('/api/shop/equip',{slot,id:null},root,item.id);}
      else{b.textContent='Kuşan';b.className='ghost';b.onclick=()=>act('/api/shop/equip',{slot,id:item.id},root,item.id);}
    }
  }
  const status=el('p','shop-status','',root);status.id='shopStatus';status.setAttribute('role','status');
}

async function act(path,body,root,focusId){
  if(busy)return;busy=true;
  try{render(root,await api(path,body));root.querySelector('[data-item="'+focusId+'"]')?.classList.add('just');root.querySelector('[data-item="'+focusId+'"] button')?.focus({preventScroll:true});root.querySelector('#shopStatus').textContent=path.endsWith('buy')?'Satın alındı ve kuşanıldı.':'Kaydedildi.';onChange?.();}
  catch(e){const s=root.querySelector('#shopStatus');if(s)s.textContent=e.message;}
  finally{busy=false;}
}

async function openChest(root,art){
  if(busy)return;busy=true;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  art.classList.add('shaking');
  try{
    const [res]=await Promise.all([api('/api/shop/chest',{}),new Promise(r=>setTimeout(r,reduced?0:850))]);
    art.classList.remove('shaking');art.classList.add('opened');
    const overlay=el('div','chest-reveal',undefined,root);overlay.setAttribute('role','dialog');overlay.setAttribute('aria-label','Sandık ödülü');
    el('span','chest-rays',undefined,overlay).setAttribute('aria-hidden','true');
    const card=el('div','chest-reward',undefined,overlay);
    if(res.reward.kind==='gold'){card.append(coin('coin big'));el('b','','+'+res.reward.gold+' altın',card);}
    else{card.append(preview(res.reward.item));el('b','',res.reward.item.name,card);el('small','',res.reward.item.rarity+' · koleksiyona eklendi',card);}
    const ok=el('button','','Harika!',card);ok.type='button';
    ok.onclick=()=>{render(root,res.shop);root.querySelector('#openChest')?.focus({preventScroll:true});onChange?.();};
    ok.focus({preventScroll:true});
    window.sfx?.play?.('win');
  }catch(e){art.classList.remove('shaking');const s=root.querySelector('#shopStatus');if(s)s.textContent=e.message;}
  finally{busy=false;}
}

async function load(fetcher,changed){
  api=fetcher;onChange=changed||null;
  const root=document.getElementById('shopHub');if(!root)return;
  try{render(root,await api('/api/shop'));}catch(e){root.textContent='Mağaza yüklenemedi.';}
}

/** Maç sonu ödül satırı. */
function rewardLine(root,reward){
  if(!root)return;root.replaceChildren();
  root.classList.toggle('hidden',!reward||(!reward.gold&&!reward.chest));
  if(!reward)return;
  if(reward.gold){root.append(coin('coin sm'));el('b','','+'+reward.gold+' altın',root);}
  if(reward.capped)el('small','muted',' (günlük sınıra ulaştın)',root);
  if(reward.chest){const c=el('span','reward-chest',undefined,root);c.append(svg(CHEST,'chest-svg sm'));el('b','',reward.chestCount===2?'2 sandık kazandın!':'Sandık kazandın!',c);}
}

window.ArenaShop={load,render,rewardLine,coin};
})();
