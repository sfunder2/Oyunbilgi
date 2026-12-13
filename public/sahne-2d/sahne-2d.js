// 2D savaş sahnesi prototipi (PixiJS 8, WebGL).
// Sahne tuvalde çizilir; soru, şıklar ve can göstergeleri erişilebilir kalsın diye DOM'dadır.
// Bu sayfa yalnızca görsel bir denemedir: sorular yerel, puan sunucuya gitmez.
import {Application,Assets,Container,Sprite,Graphics,Text,Texture,TilingSprite,ColorMatrixFilter} from '../vendor/pixi-8.23.0.min.mjs';

const REDUCED=matchMedia('(prefers-reduced-motion: reduce)').matches;
const SMALL=matchMedia('(max-width: 640px)').matches;
const host=document.getElementById('stage');
const $=id=>document.getElementById(id);

/* ---------- Örnek sorular (yalnızca bu prototip için) ---------- */
const QUESTIONS=[
  {q:'The Legend of Zelda serisinde oynadığımız kahramanın adı nedir?',a:['Link','Zelda','Ganon','Epona'],c:0},
  {q:'Minecraft\'ta Nether geçidi hangi bloktan yapılır?',a:['Elmas','Obsidiyen','Taş','Kum'],c:1},
  {q:'Half-Life serisinin sessiz kahramanı kimdir?',a:['Alyx Vance','Barney Calhoun','Gordon Freeman','G-Man'],c:2},
  {q:'Pac-Man ilk olarak hangi yıl çıktı?',a:['1978','1985','1990','1980'],c:3},
  {q:'Tetris\'i Aleksey Pajitnov hangi ülkede geliştirdi?',a:['Sovyetler Birliği','Japonya','ABD','Finlandiya'],c:0},
];
const ENEMY_HP=420,HERO_HP=3,TIME=15;

/* ---------- Küçük animasyon çekirdeği ---------- */
const ease={
  out:t=>1-Math.pow(1-t,3),
  in:t=>t*t*t,
  inOut:t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,
  back:t=>{const c=1.9;return 1+(c+1)*Math.pow(t-1,3)+c*Math.pow(t-1,2);},
};
const tweens=new Set();
let clock=0,hitStop=0;
function tween(obj,to,ms,fn=ease.out){
  return new Promise(res=>{
    const from={};for(const k in to)from[k]=obj[k];
    tweens.add({obj,from,to,ms,fn,t:0,res});
  });
}
function wait(ms){return new Promise(res=>tweens.add({ms,t:0,res,fn:null}));}
function stepTweens(dt){
  for(const tw of tweens){
    tw.t+=dt;const p=Math.min(1,tw.t/tw.ms);
    if(tw.fn){const e=tw.fn(p);for(const k in tw.to)tw.obj[k]=tw.from[k]+(tw.to[k]-tw.from[k])*e;}
    if(p>=1){tweens.delete(tw);tw.res();}
  }
}

/* ---------- Tuvalde üretilen dokular ---------- */
function canvasTexture(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);return Texture.from(c);}
const dotTex=()=>canvasTexture(32,32,(g)=>{const r=g.createRadialGradient(16,16,0,16,16,16);r.addColorStop(0,'#fff');r.addColorStop(.35,'#ffffffcc');r.addColorStop(1,'#fff0');g.fillStyle=r;g.fillRect(0,0,32,32);});
const shardTex=()=>canvasTexture(24,24,(g)=>{g.fillStyle='#fff';g.beginPath();g.moveTo(12,0);g.lineTo(20,12);g.lineTo(12,24);g.lineTo(4,12);g.closePath();g.fill();});
const fogTex=()=>canvasTexture(512,256,(g,w,h)=>{
  for(let i=0;i<26;i++){
    const x=Math.random()*w,y=h*.35+Math.random()*h*.6,r=40+Math.random()*90;
    for(const dx of [-w,0,w]){const gr=g.createRadialGradient(x+dx,y,0,x+dx,y,r);gr.addColorStop(0,'rgba(190,225,255,.22)');gr.addColorStop(1,'rgba(190,225,255,0)');g.fillStyle=gr;g.fillRect(x+dx-r,y-r,r*2,r*2);}
  }
});
const vignetteTex=()=>canvasTexture(400,240,(g,w,h)=>{const r=g.createRadialGradient(w/2,h*.62,h*.25,w/2,h*.55,w*.62);r.addColorStop(0,'rgba(6,8,20,0)');r.addColorStop(1,'rgba(6,8,20,.85)');g.fillStyle=r;g.fillRect(0,0,w,h);});

// SVG'yi bir kez yüksek çözünürlükte bitmap'e çevirir. css ile parçalar gizlenebilir
// (ör. ilk bölümdeki düşmanda 3. ve 4. savaş zırhı görünmez).
async function svgTexture(url,scale,css=''){
  let text=await (await fetch(url)).text();
  if(css)text=text.replace(/<svg([^>]*)>/,'<svg$1><style>'+css+'</style>');
  const img=new Image();const src=URL.createObjectURL(new Blob([text],{type:'image/svg+xml'}));
  img.src=src;await img.decode();
  const c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*scale);c.height=Math.round(img.naturalHeight*scale);
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(src);
  return Texture.from(c);
}

/* ---------- Sahne ---------- */
const app=new Application();
await app.init({resizeTo:host,backgroundColor:0x0b1020,antialias:true,autoDensity:true,resolution:Math.min(devicePixelRatio||1,2),preference:'webgl'});
host.prepend(app.canvas);
app.canvas.setAttribute('aria-hidden','true');

const [bgTex,heroTex,enemyTex]=await Promise.all([
  Assets.load(SMALL?'/arena-6/arena-frost-small.webp':'/arena-6/arena-frost.webp'),
  Assets.load({src:'/arena-7/hero-avci.svg',data:{resolution:3}}),
  svgTexture('/arena-7/enemy-buz.svg',3,'.tier-2,.tier-3{display:none}'),
]);
const T={dot:dotTex(),shard:shardTex(),fog:fogTex(),vig:vignetteTex()};
$('loading').remove();

// Katmanlar arkadan öne: arka plan, uzak sis, karakterler, efektler, yakın sis, kar, vinyet, flaş.
const world=new Container();app.stage.addChild(world);
const bg=new Sprite(bgTex);bg.anchor.set(.5);
const fogFar=new TilingSprite({texture:T.fog,width:10,height:10});fogFar.alpha=.55;
const actors=new Container();
const fx=new Container();
const fogNear=new TilingSprite({texture:T.fog,width:10,height:10});fogNear.alpha=.4;fogNear.tileScale.set(1.6);
const snow=new Container();
const vig=new Sprite(T.vig);
const flash=new Graphics();flash.alpha=0;
world.addChild(bg,fogFar,actors,fx,fogNear,snow,vig);
app.stage.addChild(flash);

function shadow(){const g=new Graphics();g.ellipse(0,0,100,22).fill({color:0x000000,alpha:.45});return g;}
const heroShadow=shadow(),enemyShadow=shadow();
const hero=new Sprite(heroTex);hero.anchor.set(.5,1);
const enemy=new Sprite(enemyTex);enemy.anchor.set(.5,.97);
const enemyBright=new ColorMatrixFilter();enemy.filters=[enemyBright];
const heroTintF=new ColorMatrixFilter();hero.filters=[heroTintF];
const enemyAura=new Sprite(T.dot);enemyAura.anchor.set(.5);enemyAura.tint=0x6fd4ff;enemyAura.alpha=.35;enemyAura.blendMode='add';
actors.addChild(heroShadow,enemyShadow,enemyAura,hero,enemy);

// Yerleşim: her boyutta yeniden hesaplanır (telefon dikey ve masaüstü 16:9).
const L={};
const state={heroX:0,heroY:0,enemyX:0,enemyY:0,heroOff:0,enemyOff:0,shake:0,camX:0,camY:0};
function layout(){
  const w=app.screen.width,h=app.screen.height;
  Object.assign(L,{w,h,ground:h*.93});
  const s=Math.max(w/bgTex.width,h/bgTex.height)*1.08;bg.scale.set(s);bg.position.set(w/2,h/2);
  for(const f of [fogFar,fogNear]){f.width=w;f.height=h*.7;f.y=h*.32;}
  vig.width=w;vig.height=h;
  const portrait=h>w*.75;
  const heroH=h*(portrait?.46:.56),enemyH=h*(portrait?.56:.7);
  hero.scale.set(heroH/heroTex.height);
  enemy.scale.set(Math.min(enemyH/enemyTex.height,(w*.5)/enemyTex.width));
  L.heroScale=hero.scale.y;L.enemyScale=enemy.scale.y;
  state.heroX=w*(portrait?.24:.27);state.enemyX=w*(portrait?.68:.7);
  state.heroY=state.enemyY=L.ground;
  heroShadow.scale.set(heroH/260,heroH/260);enemyShadow.scale.set(enemyH/220,enemyH/240);
  enemyAura.width=enemy.width*1.3;enemyAura.height=enemy.height*1.1;
  flash.clear().rect(0,0,w,h).fill(0xffffff);
}
layout();
app.renderer.on('resize',layout);

/* Kar ve buz kırıntıları: derinliğe göre boyut, hız ve saydamlık */
const flakes=[];
for(let i=0;i<(REDUCED?18:SMALL?40:70);i++){
  const f=new Sprite(T.dot);f.anchor.set(.5);const z=Math.random();
  f.z=z;f.scale.set(.12+z*.35);f.alpha=.25+z*.6;f.tint=0xd8f2ff;
  f.x=Math.random()*L.w;f.y=Math.random()*L.h;f.vx=(-6-z*14);f.vy=12+z*30;f.ph=Math.random()*6;
  snow.addChild(f);flakes.push(f);
}

/* Parçacıklar */
const parts=[];
function burst(x,y,{n=24,tex=T.shard,tint=0xbfeeff,speed=420,grav=900,life=700,size=.7,add=true}={}){
  if(REDUCED)n=Math.ceil(n/3);
  for(let i=0;i<n;i++){
    const p=new Sprite(tex);p.anchor.set(.5);p.tint=Array.isArray(tint)?tint[i%tint.length]:tint;if(add)p.blendMode='add';
    const a=Math.random()*Math.PI*2,v=speed*(.35+Math.random()*.65);
    p.vx=Math.cos(a)*v;p.vy=Math.sin(a)*v-speed*.35;p.grav=grav;p.life=p.max=life*(.6+Math.random()*.4);
    p.rotation=Math.random()*6;p.vr=(Math.random()-.5)*14;p.s=size*(.5+Math.random());p.scale.set(p.s);
    p.position.set(x,y);fx.addChild(p);parts.push(p);
  }
}
function stepParts(dt){
  const s=dt/1000;
  for(let i=parts.length-1;i>=0;i--){
    const p=parts[i];p.life-=dt;
    if(p.life<=0){p.destroy();parts.splice(i,1);continue;}
    p.vy+=p.grav*s;p.x+=p.vx*s;p.y+=p.vy*s;p.rotation+=p.vr*s;
    const k=p.life/p.max;p.alpha=k;p.scale.set(p.s*(.4+.6*k));
  }
}

/* Uçan yazılar */
function floatText(str,x,y,{size=34,fill='#ff6b6b',stroke='#3b0a0a',rise=70,ms=1000,pop=true}={}){
  const t=new Text({text:str,style:{fontFamily:'system-ui, sans-serif',fontWeight:'900',fontSize:size,fill,stroke:{color:stroke,width:Math.max(4,size/7)},dropShadow:{color:'#000',alpha:.6,blur:4,distance:3,angle:Math.PI/2}}});
  t.anchor.set(.5);t.position.set(x,y);t.scale.set(pop?.3:1);fx.addChild(t);
  if(pop)tween(t.scale,{x:1,y:1},260,ease.back);
  tween(t,{y:y-rise},ms,ease.out);
  wait(ms*.55).then(()=>tween(t,{alpha:0},ms*.45)).then(()=>t.destroy());
}

/* Ok ve iz */
async function bolt(power){
  const sx=state.heroX+hero.width*.32,sy=L.ground-hero.height*.58;
  const ex=state.enemyX-enemy.width*.12,ey=L.ground-enemy.height*.45;
  const g=new Graphics();
  const len=power?150:110,th=power?10:6;
  g.roundRect(-len,-th/2,len,th,th/2).fill({color:power?0xffe08a:0xbfeeff});
  g.roundRect(-len*.45,-th*1.2,len*.45,th*2.4,th).fill({color:power?0xffb347:0x6fd4ff,alpha:.45});
  g.blendMode='add';g.position.set(sx,sy);g.rotation=Math.atan2(ey-sy,ex-sx);fx.addChild(g);
  const trail=setInterval(()=>{if(!g.destroyed)burst(g.x,g.y,{n:2,tex:T.dot,tint:power?0xffc35a:0x9fe3ff,speed:60,grav:0,life:300,size:.5});},16);
  await tween(g,{x:ex,y:ey},power?200:240,ease.in);
  clearInterval(trail);g.destroy();
  return {x:ex,y:ey};
}
function slashMark(x,y,color,count=3,flip=false){
  const g=new Graphics();g.blendMode='add';g.position.set(x,y);
  const s=Math.min(L.w,L.h)*.0028;
  for(let i=0;i<count;i++){const o=(i-(count-1)/2)*26*s;g.moveTo(-60*s+o,-60*s).quadraticCurveTo(o+10*s,0,60*s+o,62*s);}
  g.stroke({color,width:7*s,cap:'round'});g.scale.x=flip?-1:1;g.alpha=0;fx.addChild(g);
  tween(g,{alpha:1},60).then(()=>wait(160)).then(()=>tween(g,{alpha:0},300)).then(()=>g.destroy());
}
function screenFlash(color,alpha=.35,ms=260){flash.tint=color;flash.alpha=alpha;tween(flash,{alpha:0},ms);}
function shake(px){if(!REDUCED)state.shake=Math.max(state.shake,px);}
function freeze(ms){hitStop=Math.max(hitStop,ms);}

/* ---------- Saldırı dizileri ---------- */
async function heroAttack(dmg,power,finish){
  // Hazırlık: geri çekil, sonra ileri atıl ve ateşle
  await tween(state,{heroOff:-L.w*.025},120,ease.out);
  tween(state,{heroOff:L.w*.05},140,ease.out);
  const hit=await bolt(power);
  freeze(power?110:70);
  shake(power?16:9);
  screenFlash(power?0xffd77a:0xbfeeff,power?.4:.22);
  enemyBright.brightness(2.4,false);
  burst(hit.x,hit.y,{n:power?44:26,tint:power?[0xffe08a,0xffb347,0xfff3c4]:[0xbfeeff,0x6fd4ff,0xffffff],speed:power?620:440});
  slashMark(hit.x+enemy.width*.08,hit.y,power?0xffd77a:0xbfeeff,power?4:3);
  state.enemyOff=L.w*.035;
  tween(state,{enemyOff:0},420,ease.out);
  tween(state,{heroOff:0},380,ease.inOut);
  floatText('−'+dmg,hit.x+enemy.width*.18,hit.y-enemy.height*.12,{size:power?46:36});
  floatText(finish?'ZAFER!':power?'SINIF GÜCÜ!':'VURUŞ!',L.w/2,L.h*.3,{size:Math.min(L.w*.075,64),fill:'#fff1bd',stroke:'#3b1208',rise:20,ms:1100});
  wait(90).then(()=>enemyBright.reset());
  if(finish)await enemyDefeat();
}
async function enemyAttack(){
  // Düşman kükrer, hamle yapar ve pençe izi bırakır
  enemyBright.brightness(1.5,false);
  await tween(state,{enemyOff:L.w*.02},160,ease.out);
  enemyBright.reset();
  await tween(state,{enemyOff:-(state.enemyX-state.heroX)*.55},170,ease.in);
  freeze(80);shake(14);screenFlash(0xff3048,.32,380);
  const hx=state.heroX,hy=L.ground-hero.height*.55;
  slashMark(hx,hy,0xff6b7f,3,true);
  burst(hx,hy,{n:16,tex:T.dot,tint:[0xff6b7f,0xffb0b8],speed:320,life:500,size:.6});
  heroTintF.matrix=[1.2,0,0,0,.25, 0,.4,0,0,0, 0,0,.4,0,0, 0,0,0,1,0];
  state.heroOff=-L.w*.04;
  tween(state,{heroOff:0},420,ease.out);
  floatText('−1 ❤',hx,hy-hero.height*.3,{size:30,fill:'#ff8a9a',stroke:'#3b0a0a'});
  floatText('KARŞI SALDIRI!',L.w/2,L.h*.3,{size:Math.min(L.w*.065,54),fill:'#ffd0d6',stroke:'#3b0a12',rise:20,ms:1100});
  wait(160).then(()=>heroTintF.reset());
  await tween(state,{enemyOff:0},420,ease.inOut);
}
async function enemyDefeat(){
  await wait(250);
  const ex=state.enemyX,ey=L.ground-enemy.height*.5;
  for(let i=0;i<4;i++){burst(ex+(Math.random()-.5)*enemy.width*.6,ey+(Math.random()-.5)*enemy.height*.6,{n:20,tint:[0xffffff,0xbfeeff,0x6fd4ff],speed:380});shake(8);await wait(120);}
  screenFlash(0xffffff,.5,500);
  tween(enemy,{alpha:0},500);tween(enemyAura,{alpha:0},500);tween(enemyShadow,{alpha:0},500);
  await tween(state,{enemyY:L.ground+enemy.height*.08},500,ease.in);
}
async function heroDefeat(){
  floatText('YENİLDİN',L.w/2,L.h*.42,{size:Math.min(L.w*.08,60),fill:'#ffd0d6',stroke:'#3b0a12',rise:0,ms:2200});
  tween(hero,{alpha:.35},600);
}

/* ---------- Kare döngüsü ---------- */
app.ticker.add((tk)=>{
  let dt=Math.min(tk.deltaMS,50);
  if(hitStop>0){hitStop-=dt;dt*=.05;}
  clock+=dt;stepTweens(dt);stepParts(dt);
  const t=clock/1000;
  // Bekleme animasyonları: nefes alma ve süzülme
  hero.scale.y=L.heroScale*(1+Math.sin(t*2.4)*.012);hero.scale.x=L.heroScale*(1-Math.sin(t*2.4)*.006);
  enemy.scale.y=L.enemyScale*(1+Math.sin(t*1.9+1)*.018);enemy.scale.x=L.enemyScale;
  const bob=REDUCED?0:Math.sin(t*1.9)*L.h*.006;
  // Kamera: yavaş sallanma ve sarsıntı
  const sx=state.shake?(Math.random()-.5)*state.shake:0,sy=state.shake?(Math.random()-.5)*state.shake:0;
  state.shake*=Math.pow(.86,dt/16);if(state.shake<.4)state.shake=0;
  const camX=REDUCED?0:Math.sin(t*.25)*L.w*.006,camY=REDUCED?0:Math.cos(t*.2)*L.h*.004;
  world.position.set(sx,sy);
  bg.position.set(L.w/2+camX*1.5,L.h/2+camY*1.5);
  hero.position.set(state.heroX+state.heroOff-camX*.2,state.heroY);
  enemy.position.set(state.enemyX+state.enemyOff-camX*.2,state.enemyY+bob);
  heroShadow.position.set(hero.x,L.ground-2);enemyShadow.position.set(enemy.x,L.ground-2);
  enemyAura.position.set(enemy.x,enemy.y-enemy.height*.5);enemyAura.alpha=enemy.alpha*(.28+Math.sin(t*2)*.08);
  fogFar.tilePosition.x-=dt*.008;fogNear.tilePosition.x-=dt*.03;
  fogNear.x=-camX*2;
  const s=dt/1000;
  for(const f of flakes){
    f.x+=(f.vx+Math.sin(t+f.ph)*8)*s;f.y+=f.vy*s;
    if(f.y>L.h+10){f.y=-10;f.x=Math.random()*L.w*1.2;}if(f.x<-10)f.x=L.w+10;
  }
});

/* ---------- Soru akışı (DOM) ---------- */
const game={i:0,enemyHP:ENEMY_HP,heroHP:HERO_HP,streak:0,locked:false,deadline:0,timer:0};
function hud(){
  $('enemyFill').style.width=(100*game.enemyHP/ENEMY_HP)+'%';
  $('enemyHP').textContent=game.enemyHP+' / '+ENEMY_HP+' Can';
  $('heroHearts').innerHTML=Array.from({length:HERO_HP},(_,i)=>'<span class="'+(i<game.heroHP?'':'lost')+'">♥</span>').join('');
  $('combo').textContent=game.streak>=2?game.streak+' seri'+(game.streak>=3?' · sınıf gücü hazır':''):'';
}
function ask(){
  const q=QUESTIONS[game.i];
  $('qCount').textContent='Soru '+(game.i+1)+'/'+QUESTIONS.length;
  $('question').textContent=q.q;$('line').textContent='';
  const box=$('answers');box.replaceChildren();
  q.a.forEach((txt,k)=>{
    const b=document.createElement('button');b.type='button';
    b.innerHTML='<kbd>'+'ABCD'[k]+'</kbd>';b.append(document.createTextNode(txt));
    b.onclick=()=>answer(k);box.append(b);
  });
  game.locked=false;game.deadline=performance.now()+TIME*1000;
  cancelAnimationFrame(game.timer);
  const tick=()=>{const left=Math.max(0,game.deadline-performance.now());$('timerFill').style.transform='scaleX('+(left/(TIME*1000))+')';if(!game.locked){if(left<=0)answer(-1);else game.timer=requestAnimationFrame(tick);}};
  tick();
}
async function answer(k){
  if(game.locked)return;game.locked=true;
  const q=QUESTIONS[game.i],btns=[...$('answers').children];
  btns.forEach((b,j)=>{b.disabled=true;if(j===q.c)b.classList.add('right');else if(j===k)b.classList.add('wrong');});
  if(k===q.c){
    game.streak++;
    const power=game.streak>=3;
    const left=Math.max(0,game.deadline-performance.now())/(TIME*1000);
    const dmg=Math.min(game.enemyHP,Math.round((60+40*left)*(power?1.5:1)));
    game.enemyHP-=dmg;
    $('line').textContent=(power?'Sınıf gücü! ':'Doğru! ')+dmg+' hasar.';
    const anim=heroAttack(dmg,power,game.enemyHP===0);
    setTimeout(hud,380);
    if(power)game.streak=0;
    await anim;
  }else{
    game.streak=0;game.heroHP--;
    $('line').textContent=k<0?'Süre doldu. Düşman saldırdı.':'Yanlış. Doğru cevap: '+q.a[q.c];
    const anim=enemyAttack();setTimeout(hud,380);await anim;
  }
  await wait(700);
  game.i++;
  if(game.enemyHP===0)return end(true);
  if(game.heroHP<=0){await heroDefeat();return end(false);}
  if(game.i>=QUESTIONS.length)return end(false);
  ask();
}
function end(won){
  $('question').textContent=won?'Kırağı Yavrusu yenildi!':'Düşman ayakta kaldı.';
  $('line').textContent=won?'Sahne prototipi bitti. Bu akış gerçek macera savaşına bağlanacak.':'Tekrar dene ve sınıf gücünü kullan: üst üste 3 doğru.';
  const box=$('answers');box.replaceChildren();
  const b=document.createElement('button');b.type='button';b.className='quiz-again';b.textContent='Tekrar oyna';b.onclick=()=>location.reload();box.append(b);
}
addEventListener('keydown',e=>{const k='abcd1234'.indexOf(e.key.toLowerCase());if(k>=0&&!game.locked)answer(k%4);});

hud();ask();
// Tarayıcı testleri için durum
window.__sahne2d={app,game,answer,parts};
