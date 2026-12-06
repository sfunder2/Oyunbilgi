'use strict';
// Six continents, five territories each. Each question contests one previously neutral tile.
const continents=['Buz Krallığı','Ejderha Diyarı','Gölge Ormanı','Ateş Ülkesi','Altın Vadi','Kristal Adaları'];
const names=[['Kuzey Kalesi','Donmuş Geçit','Buz Limanı','Ak Kurt Ovası','Kar Zirvesi'],['Ejderha Kalesi','Kızıl Vadi','Alev Geçidi','Kül Limanı','Taş Taht'],['Ay Kalesi','Sis Ormanı','Karanlık Geçit','Kuzgun Tepesi','Gece Limanı'],['Volkan Kalesi','Lav Ovası','Kömür Geçidi','Ateş Limanı','Obsidyen Tepesi'],['Altın Kale','Güneş Ovası','Kum Geçidi','Zümrüt Vadi','Safran Limanı'],['Kristal Kale','Mercan Adası','Mavi Liman','Fırtına Burnu','İnci Adası']];
function create(){return names.flatMap((ns,c)=>ns.map((name,i)=>({id:c*5+i,name,continent:continents[c],owner:null,capital:i===0})));}
function target(board,asked){const index=(Math.max(0,asked-1)*7)%30;return board[index]?.owner===null?index:board.find(t=>t.owner===null)?.id??null;}
function settle(board,id,team){if(id==null||!['A','B'].includes(team)||!board[id]||board[id].owner!==null)return false;board[id].owner=team;return true;}
function snapshot(board,active,last){return {tiles:board.map(t=>({...t})),active,last,continents:continents.map(name=>({name,A:board.filter(t=>t.continent===name&&t.owner==='A').length,B:board.filter(t=>t.continent===name&&t.owner==='B').length}))};}
module.exports={create,target,settle,snapshot};
