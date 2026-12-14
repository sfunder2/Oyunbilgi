'use strict';
const crypto = require('crypto');
const MODES = Object.freeze({
 classic: { rounds: 5, questionsPerRound: 3, questionMs: 15000 },
 sprint: { rounds: 3, questionsPerRound: 3, questionMs: 8000 },
 marathon: { rounds: 6, questionsPerRound: 5, questionMs: 20000 },
 conquest: { rounds: 5, questionsPerRound: 3, questionMs: 15000 },
 royale: { rounds: 5, questionsPerRound: 3, questionMs: 12000 },
 boss: { rounds: 5, questionsPerRound: 3, questionMs: 15000 },
 media: { rounds: 6, questionsPerRound: 3, questionMs: 20000 },
 campaign: { rounds: 1, questionsPerRound: 5, questionMs: 15000 }
});
function modeConfig(name) { return Object.hasOwn(MODES,name) ? MODES[name] : MODES.classic; }
// Lig adı tek kaynaktan gelir: src/ranking.js. Önceden burada farklı eşikler vardı.
function rank(rating) { return require('./ranking').leagueOf(rating).name; }
function elo(a,b,result) { return Math.round(a+24*(result-1/(1+10**((b-a)/400)))); }
function profile(u) {
 const s=u.stats, p=u.platform||{};
 const xp=p.xp||0, rating=s.elo??p.rating??1000;
 return {username:u.username,xp,level:require('./hero').levelOf(xp),hero:require('./hero').hero(xp),rating,rank:rank(rating),rankedMatches:p.rankedMatches||0,accuracy:s.answered?Math.round(100*s.correct/s.answered):0,badges:[...(s.matches>=1?['İlk maç']:[]),...(s.wins>=10?['10 galibiyet']:[]),...(xp>=5000?['Bilgi ustası']:[])],categories:p.categories||{},friends:p.friends||[]};
}
function init(u){return u.platform ||= {xp:0,rating:1000,rankedMatches:0,categories:{},friends:[]};}
function recordProgress(summary,getUser,now=Date.now()){
 const teams=summary.teams;
 const ratings=teams.map(t=>t.members.reduce((sum,m)=>sum+(getUser(m.username)?.platform?.rating??1000),0)/Math.max(1,t.members.length));
 for(const [i,t] of teams.entries()) for(const m of t.members){
  const u=getUser(m.username); if(!u)continue;
  const p=init(u); const g=require('./xp').grant(u,'match',{correct:m.correct,won:summary.winner===t.id,bossDefeated:summary.bossDefeated===true},now); if(g)m.xp=g;
  for(const [category,counts] of Object.entries(m.categories||{})){const c=p.categories[category] ||= {correct:0,total:0};c.correct+=counts.correct;c.total+=counts.total;}
  if(summary.mode!=='solo' && summary.mode!=='royale' && teams.length===2 && teams[0].members.length===teams[1].members.length && summary.winner!==null){p.rating=u.stats.elo??elo(p.rating,ratings[1-i],summary.winner==='draw'?0.5:Number(summary.winner===t.id));p.rankedMatches++;}
 }
}
function recommend(p){return Object.entries(p.categories).sort((a,b)=>a[1].correct/Math.max(1,a[1].total)-b[1].correct/Math.max(1,b[1].total)).slice(0,3).map(([category,c])=>({category,accuracy:Math.round(100*c.correct/Math.max(1,c.total))}));}
function friendRequest(store,from,to){if(from===to)throw Error('Kendini ekleyemezsin.'); const requests=store.data.friendRequests ||= [];if(requests.some(r=>r.from===from&&r.to===to))throw Error('İstek zaten var.');if(requests.length>=10000)throw Error('İstek limiti.');requests.push({id:crypto.randomUUID(),from,to});store.save();}
function acceptFriend(store,user,id,getUser){const requests=store.data.friendRequests||[];const i=requests.findIndex(r=>r.id===id&&r.to===user.username);if(i<0)throw Error('İstek bulunamadı.');const other=getUser(requests[i].from);if(!other)throw Error('Oyuncu bulunamadı.');let grantXp=null;for(const [a,b] of [[user,other],[other,user]]){const p=init(a);p.friends ||= [];if(!p.friends.includes(b.username)){p.friends.push(b.username);const g=require('./xp').grant(a,'friend');if(a===user)grantXp=g;}}requests.splice(i,1);store.save();return grantXp;}
module.exports={MODES,modeConfig,rank,elo,profile,recordProgress,recommend,friendRequest,acceptFriend};
