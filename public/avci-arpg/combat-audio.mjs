// Original synthesized combat audio. One reusable noise buffer, fixed voice budget and
// compressed mix; no downloaded sounds/music and no sound allocation on each hit.
export function createCombatAudio({ AudioContextClass, isMuted, random = Math.random }) {
  let ctx = null, master = null, noiseBuffer = null, voiceCount = 0;
  const last = new Map();
  const MAX_VOICES = 24;
  function unlock() {
    if (!AudioContextClass || isMuted()) return null;
    if (!ctx) {
      try {
        ctx = new AudioContextClass();
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -17; limiter.knee.value = 18;
        limiter.ratio.value = 5; limiter.attack.value = .004; limiter.release.value = .15;
        master = ctx.createGain(); master.gain.value = .72;
        master.connect(limiter).connect(ctx.destination);
        noiseBuffer = ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for(let i=0;i<data.length;i++) data[i] = random()*2-1;
      } catch { ctx = null; master = null; noiseBuffer = null; return null; }
    }
    if(ctx.state === 'suspended') ctx.resume().catch(()=>{});
    return ctx;
  }
  function voice(source,nodes) {
    voiceCount++;
    let ended = false;
    source.onended = () => {
      if(ended) return;
      ended = true; voiceCount = Math.max(0,voiceCount-1);
      for(const n of nodes) n.disconnect();
    };
  }
  function gainEnvelope(dur,vol,at=0,attack=.009) {
    const g = ctx.createGain(), t=ctx.currentTime+at;
    g.gain.setValueAtTime(.0001,t);
    g.gain.exponentialRampToValueAtTime(Math.max(.0001,vol),t+Math.min(dur*.4,attack));
    g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    return g;
  }
  function noise(dur,freq,vol,type='bandpass',at=0) {
    if(voiceCount>=MAX_VOICES) return;
    const s=ctx.createBufferSource(), f=ctx.createBiquadFilter(), g=gainEnvelope(dur,vol,at,.004);
    s.buffer=noiseBuffer; f.type=type; f.frequency.value=freq; f.Q.value=type==='bandpass'?1.4:.7;
    s.connect(f).connect(g).connect(master); voice(s,[s,f,g]);
    s.start(ctx.currentTime+at,random()*Math.max(0,1-dur),dur);
  }
  function tone(freq,dur,type='sine',vol=.1,at=0,slide=0) {
    if(voiceCount>=MAX_VOICES) return;
    const o=ctx.createOscillator(),g=gainEnvelope(dur,vol,at);
    const t=ctx.currentTime+at;
    o.type=type; o.frequency.setValueAtTime(freq,t);
    if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30,freq+slide),t+dur);
    o.connect(g).connect(master); voice(o,[o,g]); o.start(t); o.stop(t+dur+.01);
  }
  const lib = {
    swing: () => {noise(.14,1800,.17);noise(.085,3300,.10,'bandpass',.025);},
    roll: () => {noise(.20,650,.16,'lowpass');noise(.09,1600,.07);},
    hit: () => {noise(.077,1450,.24);noise(.11,320,.28,'lowpass');tone(110,.10,'triangle',.11,0,-55);},
    agir: () => {noise(.12,880,.29);noise(.19,230,.38,'lowpass');tone(108,.20,'triangle',.18,0,-58);tone(760,.09,'sine',.075,.016,-160);},
    kill: () => {noise(.10,1100,.12);tone(300,.11,'sine',.07,0,-200);},
    'elite-down': () => {noise(.35,210,.40,'lowpass');tone(76,.38,'triangle',.19,0,-38);tone(410,.24,'sine',.12,.06,180);},
    hurt: () => tone(170,.21,'sawtooth',.075,0,-90),
    telegraph: () => {tone(205,.22,'triangle',.075,0,180);tone(520,.18,'sine',.07,.12,180);},
    potion: () => {tone(520,.15,'sine',.08);tone(780,.20,'sine',.06,.1);},
    crit: () => {noise(.35,300,.31,'lowpass');tone(90,.39,'triangle',.15,0,-40);tone(880,.26,'triangle',.07,.05);},
    fail: () => {tone(300,.20,'square',.045);tone(200,.30,'square',.045,.16);},
    wave: () => [523,659,784,1046].forEach((f,i)=>tone(f,.24,'triangle',.07,i*.10)),
    ok: () => {tone(660,.12,'triangle',.08);tone(990,.20,'triangle',.075,.10);}
  };
  function play(name) {
    if (!ctx || ctx.state !== 'running' || isMuted() || !Object.prototype.hasOwnProperty.call(lib,name)) return false;
    const t=ctx.currentTime, interval=name==='kill'?.14:name==='hit'?.075:.045;
    if(t-(last.get(name)??-Infinity)<interval || voiceCount>=MAX_VOICES) return false;
    last.set(name,t); lib[name](); return true;
  }
  function refreshMute() {
    if (master && ctx) {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(isMuted()?0:.72,t,.018);
    }
  }
  return {unlock,play,refreshMute};
}
