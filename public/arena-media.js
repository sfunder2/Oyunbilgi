'use strict';
window.ArenaMedia=(()=>{
 let context,active=[];
 function stop(){for(const n of active){try{n.stop();}catch{}}active=[];if(window.speechSynthesis)window.speechSynthesis.cancel();}
 async function play(cue){
  stop();
  if(!cue)return;
  if(cue.kind==='speech'&&typeof cue.text==='string'&&window.speechSynthesis){
   const u=new SpeechSynthesisUtterance(cue.text);u.lang='tr-TR';u.rate=.92;window.speechSynthesis.speak(u);return;
  }
  if(cue.kind!=='tones'||!Array.isArray(cue.notes))return;
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
  context ||= new Audio();await context.resume();
  const t=context.currentTime+.03;
  cue.notes.slice(0,16).forEach((hz,i)=>{const o=context.createOscillator(),g=context.createGain();o.type='sine';o.frequency.value=Math.max(100,Math.min(1200,Number(hz)||440));g.gain.setValueAtTime(.0001,t+i*.24);g.gain.exponentialRampToValueAtTime(.12,t+i*.24+.025);g.gain.exponentialRampToValueAtTime(.0001,t+i*.24+.21);o.connect(g);g.connect(context.destination);o.start(t+i*.24);o.stop(t+i*.24+.23);active.push(o);});
 }
 return {play,stop};
})();
