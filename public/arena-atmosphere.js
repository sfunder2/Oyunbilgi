'use strict';
(()=>{let ctx,master,enabled=false,muted=false,view='auth',mode='classic',voices=[],timer=null;
const profiles={sprint:[146.83,220,369.99],marathon:[110,164.81,246.94],campaign:[123.47,185,293.66],classic:[130.81,196,261.63],conquest:[110,164.81,220],boss:[73.42,110,146.83],royale:[98,146.83,196],media:[130.81,174.61,261.63]};
function stop(){if(timer!==null){clearInterval(timer);timer=null;}for(const v of voices){try{v.stop();}catch{}}voices=[];}
function allowed(){return enabled&&!muted&&!document.hidden&&['lobby','room','intro','game','break'].includes(view)&&mode!=='media';}
// Original eight-beat score. Schedule each phrase on the audio clock.
function note(hz,t,d,volume,wave='sine',end=hz){
  const o=ctx.createOscillator(),g=ctx.createGain();
  o.type=wave;o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(end,t+d);
  g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(volume,t+Math.min(.05,d*.2));
  g.gain.exponentialRampToValueAtTime(.0001,t+d);
  o.connect(g);g.connect(master);voices.push(o);
  o.onended=()=>{voices=voices.filter(x=>x!==o);o.disconnect();g.disconnect();};
  o.start(t);o.stop(t+d+.01);
}
function start(){
  stop();if(!allowed()||!ctx||ctx.state!=='running')return;
  const base=profiles[mode]||profiles.classic;
  const intense=view==='game'&&['sprint','royale','boss'].includes(mode);
  const beat=intense?.305:view==='lobby'?.58:.46;
  let next=ctx.currentTime+.03,bar=0;
  function schedule(){
    if(!allowed()||ctx.state!=='running')return;
    if(next<ctx.currentTime)next=ctx.currentTime+.025;
    if(next>ctx.currentTime+.3)return;
    const ratio=[1,.84,1.12,.75][bar%4];
    const motif=bar%2?[2,1,-1,0,1,-1,2,1]:[0,-1,1,2,-1,1,0,-1];
    base.forEach(h=>note(h*ratio,next,beat*8,.019));
    motif.forEach((degree,i)=>{
      const t=next+beat*i;
      if(degree>=0)note(base[degree]*ratio*2,t,beat*2.2,.016,'triangle');
      if(i%4===0||intense&&i%2===0)note(114,t,.27,.036,'sine',42);
      if(intense&&i%2)note(730,t,.07,.005,'triangle',260);
    });
    bar++;next+=beat*8;
  }
  schedule();timer=setInterval(schedule,150);
}
function finale(outcome){
  if(!enabled||muted||document.hidden||!ctx||ctx.state!=='running'||view!=='result')return;
  const melody={win:[196,293.66,392,493.88,587.33,784],loss:[293.66,261.63,220,196,146.83],solo:[220,329.63,440],draw:[246.94,293.66,246.94]}[outcome];
  if(!melody)return;
  const t=ctx.currentTime+.02;
  melody.forEach((hz,i)=>{
    note(hz,t+i*.195,1.6,.038,'triangle');
    note(hz/2,t+i*.195,1.85,.045);
  });
  note(128,t,.57,.09,'sine',36);
}
async function toggle(){enabled=!enabled;if(enabled){try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error();ctx ||= new Audio();if(!master){master=ctx.createGain();master.gain.value=.65;master.connect(ctx.destination);}await ctx.resume();}catch{enabled=false;}}start();return enabled;}
function setMuted(value){muted=!!value;start();}
function scene(v,m){const next=m||mode;if(v===view&&next===mode)return;view=v;mode=next;start();}
function effect(root,type,label){if(!root)return;const old=root.querySelector('.arena-impact');if(old)old.remove();const e=document.createElement('div');e.className='arena-impact impact-'+type;e.setAttribute('aria-hidden','true');const text=document.createElement('span');text.textContent=label;e.append(text);const count=window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:(window.ArenaGraphics?.particles()??12);for(let i=0;i<count;i++){const p=document.createElement('i');p.style.setProperty('--angle',i*360/count+'deg');e.append(p);}root.append(e);setTimeout(()=>e.remove(),1050);}
document.addEventListener('visibilitychange',start);window.ArenaAtmosphere={toggle,setMuted,scene,effect,finale};
})();
