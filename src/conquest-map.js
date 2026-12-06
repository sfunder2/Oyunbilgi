'use strict';
// Six continents, five territories each. Each question contests one previously neutral tile.
const continents=['Buz Krallığı','Ejderha Diyarı','Gölge Ormanı','Ateş Ülkesi','Altın Vadi','Kristal Adaları'];
const names=[['Kuzey Kalesi','Donmuş Geçit','Buz Limanı','Ak Kurt Ovası','Kar Zirvesi'],['Ejderha Kalesi','Kızıl Vadi','Alev Geçidi','Kül Limanı','Taş Taht'],['Ay Kalesi','Sis Ormanı','Karanlık Geçit','Kuzgun Tepesi','Gece Limanı'],['Volkan Kalesi','Lav Ovası','Kömür Geçidi','Ateş Limanı','Obsidyen Tepesi'],['Altın Kale','Güneş Ovası','Kum Geçidi','Zümrüt Vadi','Safran Limanı'],['Kristal Kale','Mercan Adası','Mavi Liman','Fırtına Burnu','İnci Adası']];
function create(){return names.flatMap((ns,c)=>ns.map((name,i)=>({id:c*5+i,name,continent:continents[c],owner:null,capital:i===0})));}
function target(board,asked){const index=(Math.max(0,asked-1)*7)%30;return board[index]?.owner===null?index:board.find(t=>t.owner===null)?.id??null;}
function settle(board,id,team){if(id==null||!['A','B'].includes(team)||!board[id]||board[id].owner!==null)return false;board[id].owner=team;return true;}
function snapshot(board,active,last){return {tiles:board.map(t=>({...t})),active,last,continents:continents.map(name=>({name,A:board.filter(t=>t.continent===name&&t.owner==='A').length,B:board.filter(t=>t.continent===name&&t.owner==='B').length}))};}
module.exports={create,target,settle,snapshot};

 // Shared borders inside each realm and explicit sea routes between realms.
 const links=[[0,1],[0,2],[1,2],[1,3],[2,3],[2,4],[3,4]];
 function neighbors(id){const c=Math.floor(id/5)*5,i=id%5;const out=links.filter(e=>e.includes(i)).map(e=>c+e.find(v=>v!==i));for(const [a,b] of [[1,5],[2,10],[3,15],[8,16],[9,25],[14,20],[19,21],[18,25],[24,27]]){if(a===id)out.push(b);if(b===id)out.push(a);}return out;}
 function legal(board,team){const owned=board.filter(t=>t.owner===team);return board.filter(t=>t.owner!==team&&(owned.length?neighbors(t.id).some(id=>board[id].owner===team):t.owner===null)).map(t=>t.id);}
 function transfer(board,id,team){if(!['A','B'].includes(team)||!legal(board,team).includes(id))return false;board[id].owner=team;return true;}
 function strength(board,team){return board.filter(t=>t.owner===team).length+continents.filter(c=>board.filter(t=>t.continent===c).every(t=>t.owner===team)).length*2;}
 module.exports={...module.exports,neighbors,legal,transfer,strength};
