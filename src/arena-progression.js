'use strict';
const themes=[['Alev Muhafızı','🔥','#ff7852'],['Kristal Ejderha','✦','#67d6ff'],['Gölge Lordu','☾','#bf8aff']];
function bossState(hp,streak,damage){return {hp,maxHP:900,phase:hp<=0?4:hp<=300?3:hp<=600?2:1,streak,damage};}
function hit(hp,streak,answer){if(!answer?.correct)return bossState(hp,0,0);const next=streak+1,damage=Math.min(hp,Math.round(answer.points*(next%3===0?1.5:1)));return bossState(hp-damage,next,damage);}
function pass(points){const p=Math.max(0,Number(points)||0);return {points:p,level:Math.min(50,Math.floor(p/200)),next:Math.min(10000,(Math.floor(p/200)+1)*200),tiers:Array.from({length:50},(_,i)=>({level:i+1,points:(i+1)*200,name:(i+1)%10===0?'Sezon unvanı '+(i+1):'Ustalık madalyası '+(i+1),unlocked:p>=(i+1)*200}))};}
module.exports={bossState,hit,pass};
