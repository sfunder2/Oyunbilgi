import * as T from './vendor/three-0.187.0.min.mjs';
import {forge} from './arena-rig.mjs';

export function createStage(onFailure){
  const canvas=document.createElement('canvas');
  canvas.className='rig-view';
  canvas.setAttribute('aria-hidden','true');
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
  if(!gl)throw Error('WebGL2');
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,2.5,0,.1,20);
  camera.position.z=5;
  scene.add(new T.HemisphereLight(0xe2eeff,0xa9a1c7,1.55));
  for(const [color,power,x,y,z] of [[0xffebcf,3.1,-3,4,4],[0x78caff,3,4,2,1],[0xffa63f,5,2,3,-2]]){
    const l=new T.DirectionalLight(color,power); l.position.set(x,y,z);scene.add(l);
  }
  let actor,key,host,raf=0,last=0,started=0,action='',angle=0,visible=false,disposed=false;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const observer=new IntersectionObserver(entries=>{
    for(const e of entries)if(e.target===canvas)visible=e.isIntersecting;
    redraw();
  });
  const resize=new ResizeObserver(redraw);
  const quality=new MutationObserver(redraw);
  quality.observe(document.documentElement,{attributes:true,attributeFilter:['data-graphics']});
  function draw(now){
    raf=0;
    if(!host||!visible||document.hidden||disposed)return;
    const still=reduced.matches||document.documentElement.dataset.graphics==='low';
    const oneshot=action==='attack'||action==='hurt';
    const duration=oneshot?650:1550;
    const t=still?1:Math.min(1,(now-started)/duration);
    if(now-last>=31||still||t===1&&oneshot){
      last=now;
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      const dpr=Math.min(1.65,devicePixelRatio,920/Math.max(w,h));
      const width=Math.round(w*dpr),pixels=Math.round(h*dpr);
      if(canvas.width!==width||canvas.height!==pixels)renderer.setSize(width,pixels,false);
      const height=Math.max(2.60,1.72*h/w);
      camera.top=1.12+height/2;camera.bottom=1.12-height/2;
      camera.right=height*w/h/2;camera.left=-camera.right;camera.updateProjectionMatrix();
      actor.pose(still?0:now/1000,action,t*t*(3-2*t),angle);
      renderer.render(scene,camera);
      host.classList.add('rig-active');
    }
    if(oneshot&&t>=1){action='';canvas.dataset.motion='idle';}
    if(!still)redraw();
  }
  function redraw(){if(!raf&&!disposed&&host)raf=requestAnimationFrame(draw);}
  function play(next){action=next;started=performance.now();canvas.dataset.motion=next;redraw();}
  function attach(target,id,look){
    if(disposed)return;
    if(host!==target){
      host?.classList.remove('rig-active');canvas.remove();observer.disconnect();resize.disconnect();
      host=target;visible=false;
      if(!target)return;
      host.append(canvas);observer.observe(canvas);resize.observe(canvas);
      angle=target.id==='winnerBanner'?-.38:(target.classList.contains('launch-cast')||target.classList.contains('hero-stage'))?-.24:.86;
      play(target.dataset.outcome||'idle');
    }
    if(!host)return;
    const next=[id,look.cloak?.id,look.weapon?.id].join('/');
    if(key!==next){
      if(actor){scene.remove(actor.root);actor.dispose();}
      actor=forge(id,look);scene.add(actor.root);key=next;
      canvas.dataset.form=actor.form;canvas.dataset.class=id;
    }
    redraw();
  }
  function dispose(){
    attach(null);disposed=true;cancelAnimationFrame(raf);
    actor?.dispose();renderer.dispose();quality.disconnect();observer.disconnect();resize.disconnect();
    document.removeEventListener('visibilitychange',redraw);reduced.removeEventListener('change',redraw);
  }
  canvas.addEventListener('webglcontextlost',()=>{dispose();onFailure();},{once:true});
  reduced.addEventListener('change',redraw);document.addEventListener('visibilitychange',redraw);
  return {attach,play,turn(delta){angle+=delta;redraw();},dispose};
}
