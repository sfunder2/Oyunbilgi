'use strict';
(()=>{let ctx,master,enabled=false,muted=false,view='auth',mode='classic',voices=[],timer=null;
const profiles={sprint:[146.83,220,369.99],marathon:[110,164.81,246.94],campaign:[123.47,185,293.66],classic:[130.81,196,261.63],conquest:[110,164.81,220],boss:[73.42,110,146.83],royale:[98,146.83,196],media:[130.81,174.61,261.63]};
function stop(){if(timer!==null){clearInterval(timer);timer=null;}for(const v of voices){try{v.stop();}catch{}}voices=[];}
function allowed(){return enabled&&!muted&&!document.hidden&&['lobby','room','intro','game','break'].includes(view)&&mode!=='media';}
function start(){stop();if(!allowed()||!ctx||ctx.state!=='running')return;const base=profiles[mode]||profiles.classic;function chord(){if(!allowed())return;const t=ctx.currentTime;for(const hz of base){const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.value=hz;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.012,t+.8);g.gain.linearRampToValueAtTime(0,t+3.8);o.connect(g);g.connect(master);o.start(t);o.stop(t+4);voices.push(o);o.onended=()=>{voices=voices.filter(x=>x!==o);o.disconnect();g.disconnect();};}}chord();timer=setInterval(chord,4000);}
async function toggle(){enabled=!enabled;if(enabled){try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error();ctx ||= new Audio();if(!master){master=ctx.createGain();master.gain.value=.65;master.connect(ctx.destination);}await ctx.resume();}catch{enabled=false;}}start();return enabled;}
function setMuted(value){muted=!!value;start();}
function scene(v,m){const next=m||mode;if(v===view&&next===mode)return;view=v;mode=next;start();}
function effect(root,type,label){if(!root)return;const old=root.querySelector('.arena-impact');if(old)old.remove();const e=document.createElement('div');e.className='arena-impact impact-'+type;e.setAttribute('aria-hidden','true');const text=document.createElement('span');text.textContent=label;e.append(text);const count=window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:(window.ArenaGraphics?.particles()??12);for(let i=0;i<count;i++){const p=document.createElement('i');p.style.setProperty('--angle',i*360/count+'deg');e.append(p);}root.append(e);setTimeout(()=>e.remove(),1050);}
document.addEventListener('visibilitychange',start);window.ArenaAtmosphere={toggle,setMuted,scene,effect};
})();
