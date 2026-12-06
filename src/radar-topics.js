'use strict';
const TOPICS=Object.freeze({gta:'GTA',minecraft:'Minecraft',eldenring:'Elden Ring',witcher:'The Witcher 3',skyrim:'Skyrim',valorant:'Valorant',stardew:'Stardew Valley',hollowknight:'Hollow Knight',darksouls:'Dark Souls',fallout:'Fallout',masseffect:'Mass Effect',portal:'Portal'});
function resolve(key){return typeof key==='string'&&Object.hasOwn(TOPICS,key)?TOPICS[key]:null;}
function matching(bank,key){const name=resolve(key);if(!name)return [];const term=name.toLocaleLowerCase('tr');return Object.entries(bank).flatMap(([category,rows])=>rows.filter(r=>r[0].toLocaleLowerCase('tr').includes(term)).map(row=>({category,row}))); }
function rounds(bank,key,shuffle,makeQuestion,rand=Math.random){const pool=shuffle(matching(bank,key),rand);const count=Math.min(5,Math.floor(pool.length/3));return Array.from({length:count},(_,i)=>({category:resolve(key),questions:pool.slice(i*3,i*3+3).map(({category,row})=>makeQuestion(category,row,rand))}));}
module.exports={TOPICS,resolve,matching,rounds};
