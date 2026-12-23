// Canvas çözünürlüğü Unity'nin otomatik DPI eşlemesinden ayrı yönetilir.
// https://docs.unity3d.com/6000.0/Documentation/Manual/webgl-canvas-size.html
export const GRAPHICS_KEY = 'oyunbilgi.avci.graphics.v1';
export const PRESETS = Object.freeze({
  performance: { label:'Performans', desktop:[1,1600000], touch:[.85,650000] },
  balanced: { label:'Dengeli', desktop:[1.7,3500000], touch:[1.15,1250000] },
  high: { label:'Yüksek', desktop:[2,5500000], touch:[2,2300000] },
  ultra: { label:'Ultra', desktop:[3,8300000], touch:[3,4000000] }
});
const TIERS = ['performance','balanced','high','ultra'];
export const validPreset = value => value === 'auto' || Object.hasOwn(PRESETS,value) ? value : 'auto';
export function renderSize(width,height,dpr,touch,preset) {
  const w = Math.max(1,Number.isFinite(width)?width:1), h = Math.max(1,Number.isFinite(height)?height:1);
  const [cap,budget] = PRESETS[validPreset(preset)==='auto'?'balanced':preset][touch?'touch':'desktop'];
  const native = Number.isFinite(dpr)&&dpr>0?dpr:1;
  const scale = Math.min(native,cap,Math.sqrt(budget/(w*h)),4096/w,4096/h);
  return {width:Math.max(1,Math.floor(w*scale)),height:Math.max(1,Math.floor(h*scale))};
}
// Tarayıcı animasyon hızı, Unity motorunun kendi FPS telemetrisi değildir.
// Otomatik kalite yalnızca aktif oyunda, art arda yavaş örneklerde aşağı iner.
export function nextAutoTier(tier,slowSamples,fastSamples) {
  const i = Math.max(0,TIERS.indexOf(tier));
  if(slowSamples>=3) return TIERS[Math.max(0,i-1)];
  if(fastSamples>=12) return TIERS[Math.min(2,i+1)];
  return TIERS[i];
}
const SETTINGS = [['auto','Otomatik'],...TIERS.map(id=>[id,PRESETS[id].label])];
export function createGraphics({canvas,roots,isTouch,isPlaying}) {
  let preset='auto',autoTier='balanced',slow=0,fast=0,active=false,sampleStart=0,frames=0,fps=null,gl=null,wasPlaying=false;
  try { preset=validPreset(localStorage.getItem(GRAPHICS_KEY)); } catch {}
  const controls=[];
  for(const root of roots) {
    if(!root)continue;
    const details=document.createElement('details');details.className='graphics-settings';
    const summary=document.createElement('summary');summary.textContent='Görüntü ayarları';
    const label=document.createElement('label');label.textContent='Render kalitesi';
    const select=document.createElement('select');select.setAttribute('aria-label','Render kalitesi');
    for(const [value,text] of SETTINGS){const o=document.createElement('option');o.value=value;o.textContent=text;select.append(o);}
    label.append(select);
    const status=document.createElement('output');status.className='graphics-status';
    const hint=document.createElement('p');hint.className='muted';hint.textContent='Çözünürlük değişir; dokular ve ışıklar aynı kalır. Yüksek ayarlar cihazı zorlayabilir.';
    details.append(summary,label,status,hint);root.append(details);
    select.addEventListener('change',()=>setPreset(select.value));controls.push({select,status});
    details.addEventListener('toggle',()=>refresh());
  }
  function refresh() {
    const tier=preset==='auto'?autoTier:preset;
    const bw=gl?.drawingBufferWidth||canvas.width,bh=gl?.drawingBufferHeight||canvas.height;
    const measured=gl?.drawingBufferWidth>0?'Render tamponu':'Canvas hedefi';
    const text=PRESETS[tier].label+' · '+measured+' '+bw+' × '+bh+(fps==null?'':' · '+fps+' tarayıcı kare/sn');
    for(const {select,status} of controls){if(select.value!==preset)select.value=preset;if(status.textContent!==text)status.textContent=text;}
  }
  function resize() {
    const rect=canvas.getBoundingClientRect();
    if(rect.width<1||rect.height<1)return;
    const size=renderSize(rect.width,rect.height,window.devicePixelRatio,isTouch(),preset==='auto'?autoTier:preset);
    if(canvas.width!==size.width)canvas.width=size.width;
    if(canvas.height!==size.height)canvas.height=size.height;
    refresh();
  }
  function setPreset(value) {
    preset=validPreset(value); autoTier='balanced';slow=fast=0;fps=null;
    try { localStorage.setItem(GRAPHICS_KEY,preset); } catch {}
    resize();
  }
  // Ölçüm yalnızca görünür sayfada yapılır; arka plan veya modal sürelerini kaliteye katma.
  function tick(now) {
    if(!active)return;
    const playing=!document.hidden&&isPlaying();
    if(playing!==wasPlaying){sampleStart=0;frames=0;slow=fast=0;wasPlaying=playing;}
    if(!document.hidden){
      if(!sampleStart)sampleStart=now;
      frames++;
      const elapsed=now-sampleStart;
      if(elapsed>=1000){
        fps=Math.round(frames*1000/elapsed);frames=0;sampleStart=now;
        if(preset==='auto'&&playing){
          slow=fps<45?slow+1:0;fast=fps>=57?fast+1:0;
          const next=nextAutoTier(autoTier,slow,fast);
          if(next!==autoTier){autoTier=next;slow=fast=0;resize();}
        }else{slow=fast=0;}
        refresh();
      }
    }else{sampleStart=0;frames=0;fps=null;slow=fast=0;}
    requestAnimationFrame(tick);
  }
  function resetSample(){sampleStart=0;frames=0;fps=null;slow=fast=0;wasPlaying=false;refresh();}
  function start(){
    if(active)return;
    // Unity örneği kurulduktan sonra mevcut WebGL2 bağlamının gerçek drawing buffer değerini oku.
    try{gl=canvas.getContext('webgl2');}catch{}
    active=true;resize();requestAnimationFrame(tick);
  }
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',resetSample);
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);
  return {resize,start,refresh};
}
