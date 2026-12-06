'use strict';
function bounds(now=Date.now()){
 const d=new Date(now+3*3600000),y=d.getUTCFullYear(),m=d.getUTCMonth();
 const start=Date.UTC(y,m,1)-3*3600000,end=Date.UTC(y,m+1,1)-3*3600000;
 return {id:d.toISOString().slice(0,7),name:new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric',timeZone:'UTC'}).format(d)+' Sezonu',startsAt:new Date(start).toISOString(),endsAt:new Date(end).toISOString()};
}
function record(store,summary,now=Date.now()){
 if(summary.mode==='solo')return;
 const b=bounds(now), seasons=store.data.seasons ||= {}, board=seasons[b.id] ||= {};
 for(const team of summary.teams)for(const member of team.members){
  const key=member.username;
  if(!Object.hasOwn(board,key))Object.defineProperty(board,key,{value:{points:0,matches:0,wins:0},enumerable:true,writable:true,configurable:true});
  const r=board[key];r.points+=Math.max(0,Number(member.points)||0);r.matches++;if(summary.winner===team.id)r.wins++;
 }
}
function snapshot(store,username,now=Date.now()){
 const b=bounds(now),board=store.data.seasons?.[b.id]||{};
 const leaders=Object.entries(board).map(([username,r])=>({username,...r})).sort((a,b)=>b.points-a.points||b.wins-a.wins||a.username.localeCompare(b.username)).slice(0,50);
 return {...b,me:Object.hasOwn(board,username)?board[username]:{points:0,matches:0,wins:0},leaders};
}
module.exports={bounds,record,snapshot};
