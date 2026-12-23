// Run-only journal, never a source of combat stats or account rewards.
// Choices are recorded only when the matching Unity level confirmation arrives.
// Pair guidance describes existing mechanical interactions, not new damage bonuses.
import { readUpgradeOffer, upgradeText } from './upgrade-ui.mjs';

export const PAIRS = Object.freeze([
  {ids:['hiz','kan'],text:'Çeviklik + Kan: daha sık birincil vuruş, daha sık can yenileme.'},
  {ids:['ates','buz'],text:'Ateş + Buz: düşmanı yavaşlatırken yanma hasarı zaman kazanır.'},
  {ids:['keskin','yildirim'],text:'Hasar + Yıldırım: zincir yıldırımı birincil vuruş hasarına bağlıdır.'},
  {ids:['bicak','miknatis'],text:'Dönen Bıçaklar + Ruh Mıknatısı: yakın sürüyü temizlerken cevherleri uzaktan topla.'},
  {ids:['zirh','nefes'],text:'Taş Deri + Gece Nefesi: alınan hasarı azaltırken canını yavaşça yenile.'}
].map(pair=>Object.freeze({...pair,ids:Object.freeze(pair.ids)})));

export const CLASS_ART=Object.freeze({
  savasci:'/avci/models/forge/portraits/savasci.webp',
  suikastci:'/avci/models/forge/portraits/suikastci.webp',
  buyucu:'/avci/models/forge/portraits/buyucu.webp'
});
export function classArt(id) {
  return Object.prototype.hasOwnProperty.call(CLASS_ART,id)?CLASS_ART[id]:null;
}

export function createRunBuild() {
  const ranks=new Map();
  let offer=null, pending=null, lastConfirmed=1;
  function reset(){ranks.clear();offer=pending=null;lastConfirmed=1;}
  function open(data){
    // Parse again at the journal boundary: no unrecognized IDs or impossible ranks.
    const v=readUpgradeOffer(typeof data==='string'?data:JSON.stringify(data));
    if(!v||v.level<=lastConfirmed||pending||offer)return false;
    offer=v;return true;
  }
  function select(index){
    if(!offer||pending||!Number.isInteger(index)||index<0||index>=offer.options.length)return false;
    pending={level:offer.level,item:offer.options[index]};return true;
  }
  function confirm(value){
    const level=typeof value==='string'&&/^\d{1,6}$/.test(value)?Number(value):value;
    if(!pending||level!==pending.level||level<=lastConfirmed)return false;
    const item=pending.item;
    // Unity supplied the current rank on the selected card and authorized its next rank.
    ranks.set(item.id,{...item,rank:item.rank+1});
    lastConfirmed=level;offer=pending=null;
    return true;
  }
  function entries(cls){
    return [...ranks.values()].map(item=>({...item,title:upgradeText(item,cls).title}));
  }
  function activePairs(){
    return PAIRS.filter(pair=>pair.ids.every(id=>ranks.has(id))).map(pair=>pair.text);
  }
  function suggested(){
    if(!offer)return null;
    // Recommend a pair only when the complementary power is already confirmed.
    for(const pair of PAIRS){
      const [a,b]=pair.ids;
      if(ranks.has(a)&&!ranks.has(b)&&offer.options.some(x=>x.id===b))return pair.text;
      if(ranks.has(b)&&!ranks.has(a)&&offer.options.some(x=>x.id===a))return pair.text;
    }
    return null;
  }
  return {reset,open,select,confirm,entries,activePairs,suggested,hasOffer:()=>offer!==null};
}
