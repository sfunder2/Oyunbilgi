// Presentation/validation only: Unity owns equipment, drop serials, and stats.
const slots = ['Weapon','Armor','Charm'];
const rarities = ['normal','rare','epic','legendary'];
const fields = ['damage','reach','health','defense','spirit','radius'];
const str = (v,n) => typeof v==='string' && v.length>0 && v.length<=n;
function item(v) {
  if(!v || !str(v.id,24) || !/^[a-z]+$/.test(v.id) || !str(v.title,72) || !str(v.detail,160) ||
    !slots.includes(v.slot) || !rarities.includes(v.rarity) || !fields.every(k=>Number.isFinite(v[k])&&v[k]>=0)) return null;
  return {id:v.id,title:v.title,detail:v.detail,slot:v.slot,rarity:v.rarity,...Object.fromEntries(fields.map(k=>[k,v[k]]))};
}
function json(data){try{return JSON.parse(data)}catch{return null}}
export function readOffer(data){
  const v=json(data);
  if(!v || !Number.isSafeInteger(v.serial) || v.serial<1)return null;
  const current=item(v.current),offered=item(v.offered);
  return current&&offered&&current.slot===offered.slot&&current.id!==offered.id?{current,offered,serial:v.serial}:null;
}
export function readLoadout(data){
  const v=json(data);if(!v)return null;
  const weapon=item(v.weapon),armor=item(v.armor),charm=item(v.charm);
  return weapon?.slot==='Weapon'&&armor?.slot==='Armor'&&charm?.slot==='Charm'?{weapon,armor,charm}:null;
}
export const rarityLabel = r=>({normal:'Normal',rare:'Nadir',epic:'Destansı',legendary:'Efsanevi'})[r]||'';
const art={ember:[0,0],ward:[1,0],soul:[2,0],void:[0,1],guard:[1,1],night:[2,1],dawn:[0,0],aegis:[1,0],crown:[2,0]};
export const gearArt = id => Object.hasOwn(art,id)?art[id]:null;
