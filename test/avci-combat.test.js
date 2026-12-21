'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const runtime='unity/com.oyunbilgi.avci/Runtime/';

class Param {
  constructor(){this.value=0;this.events=[];}
  setValueAtTime(v,t){this.events.push(['value',v,t]);}
  exponentialRampToValueAtTime(v,t){this.events.push(['ramp',v,t]);}
  cancelScheduledValues(t){this.events.push(['cancel',t]);}
  setTargetAtTime(v,t,constant){this.events.push(['target',v,t,constant]);}
}
class Node {
  constructor(){for(const key of ['threshold','knee','ratio','attack','release','gain','frequency','Q'])this[key]=new Param();}
  connect(n){this.next=n;return n;}
  disconnect(){this.disconnected=true;}
  start(...args){this.started=args;}
  stop(...args){this.stopped=args;}
  finish(){this.onended?.();}
}
class FakeAudio {
  static instances=[];
  constructor(){this.state='suspended';this.currentTime=0;this.sampleRate=8000;this.destination=new Node();this.sources=[];this.gains=[];this.buffers=0;FakeAudio.instances.push(this);}
  createDynamicsCompressor(){this.compressor=new Node();return this.compressor;}
  createGain(){const n=new Node();this.gains.push(n);return n;}
  createBuffer(channels,length,rate){this.buffers++;assert.equal(channels,1);assert.equal(length,rate);return {getChannelData:()=>new Float32Array(length)};}
  createBufferSource(){const n=new Node();this.sources.push(n);return n;}
  createOscillator(){const n=new Node();this.sources.push(n);return n;}
  createBiquadFilter(){return new Node();}
  resume(){this.state='running';return Promise.resolve();}
}

test('combat audio starts only after unlock, reuses single noise buffer, compresses mix and throttles repeated kills',async()=>{
  const {createCombatAudio}=await import('../public/avci-arpg/combat-audio.mjs');
  const audio=createCombatAudio({AudioContextClass:FakeAudio,isMuted:()=>false,random:()=>.5});
  assert.equal(audio.play('hit'),false,'no unsolicited audio context');
  const c=audio.unlock();assert.equal(c.state,'running');assert.equal(c.buffers,1);
  assert.equal(c.compressor.ratio.value,5);
  assert.equal(audio.play('hit'),true);assert.equal(c.sources.length,3);
  assert.equal(audio.play('hit'),false);
  c.currentTime=.09;assert.equal(audio.play('hit'),true);
  assert.equal(c.sources[0].buffer,c.sources[3].buffer);
  assert.equal(c.buffers,1);
  assert.equal(audio.play('kill'),true);assert.equal(audio.play('kill'),false);
  c.currentTime+=.15;assert.equal(audio.play('kill'),true);
  assert.equal(audio.play('constructor'),false);
  assert.equal(audio.play('__proto__'),false);
});

test('synth voice cap and mute release are enforced and nodes disconnect after playback',async()=>{
  const {createCombatAudio}=await import('../public/avci-arpg/combat-audio.mjs');
  let muted=true;
  const audio=createCombatAudio({AudioContextClass:FakeAudio,isMuted:()=>muted,random:()=>.5});
  assert.equal(audio.unlock(),null);
  muted=false;const c=audio.unlock();
  for(let i=0;i<80;i++){c.currentTime+=.16;audio.play('agir');}
  assert.equal(c.sources.length,24);
  assert.equal(audio.play('elite-down'),false);
  c.sources.forEach(n=>n.finish());
  assert.ok(c.sources.every(n=>n.disconnected));
  c.currentTime+=1;assert.equal(audio.play('elite-down'),true);
  muted=true;audio.refreshMute();assert.equal(c.gains[0].gain.events.at(-1)[1],0);
  c.currentTime+=1;assert.equal(audio.play('hit'),false);
  muted=false;audio.refreshMute();assert.equal(c.gains[0].gain.events.at(-1)[1],.72);
  assert.equal(audio.play('hit'),true);
  assert.equal(c.buffers,1);
});

test('combat presentation source and Unity editor check: exact shared sectors, pooled mesh, terrain interpolation and mobile limits',()=>{
  const fx=read(runtime+'CombatPresentation.cs');
  const rules=read(runtime+'CombatRules.cs');
  const game=read(runtime+'AvciGame.cs');
  const skeleton=read(runtime+'Skeleton.cs');
  const hunter=read(runtime+'Hunter.cs');
  const world=read(runtime+'World.cs');
  const shader=read(runtime+'Shaders/CombatVertex.shader');
  const editor=read('unity/com.oyunbilgi.avci/Editor/CombatChecks.cs');
  const build=read('unity/com.oyunbilgi.avci/Editor/AvciBuild.cs');
  assert.match(fx,/LowEffects = 16, HighEffects = 32/);
  assert.match(fx,/effects.Count >= cap/);
  assert.equal((fx.match(/new Mesh \{/g)||[]).length,1);
  assert.match(fx,/mesh.MarkDynamic\(\)/);
  assert.match(fx,/mesh.SetVertices\(verts\); mesh.SetColors\(colors\); mesh.SetTriangles\(tris,0,false\)/);
  assert.match(fx,/World.SurfaceHeight/);
  assert.match(world,/groundHeights\[i\] = Height\(px, pz\)/);
  assert.match(world,/u\+v <= 1f/);
  assert.match(fx,/float radius = s.AttackRadius, half = s.AttackHalfAngle, progress = s.WindupProgress/);
  assert.match(skeleton,/CombatRules.InSector\(transform.forward, toP, AttackRadius, AttackHalfAngle\)/);
  assert.match(skeleton,/if \(!Telegraphed \|\| t > \.23f\) Face/);
  assert.match(fx,/CombatRules.BladeHalfAngle\(e.combo\)/);
  assert.match(game,/CombatRules.BladeHalfAngle\(combo\)/);
  assert.match(rules,/RecoilDisplacement/);
  assert.match(skeleton,/pushVelocity \*= CombatRules.RecoilDecay/);
  assert.match(skeleton,/hitTint.Clear\(\); anim.Reset\(\)/);
  assert.match(skeleton,/anim.Upper\("Hit_A"/);
  assert.match(hunter,/Mathf.Min\(dashT, dt\)/);
  assert.match(hunter,/Walking_A/);
  assert.match(fx,/ReducedMotion && e.type != EffectType.Slash/);
  assert.match(game,/presentation\.ReducedMotion = true/);
  assert.match(shader,/Blend SrcAlpha OneMinusSrcAlpha/);
  assert.match(shader,/ZWrite Off/);
  assert.match(build,/MakeMaterial\("CombatVertex", "Oyunbilgi\/CombatVertex"/);
  assert.match(build,/game.combatTemplate = combat/);
  assert.match(editor,/COMBAT_CHECKS_OK/);
  assert.match(editor,/mesh.colors.Any/);
  assert.match(editor,/low-tier impact budget/);
  assert.match(read(runtime+'HitTint.cs'),/SetPropertyBlock\(null,s.index\)/);
  assert.doesNotMatch(read(runtime+'HitTint.cs'),/new Material\(/);
  assert.doesNotMatch(game,/Time\.timeScale = 0?\.\d+f/);
});
