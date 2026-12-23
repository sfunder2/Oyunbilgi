'use strict';
// Savaşçı, Suikastçı, Büyücü: C# sınıf verisi ile sayfadaki kartların aynı olduğunu ve
// sınıf akışının Unity kaynağına bağlandığını doğrular. Oynanış kanıtı değildir (Unity derlemesi gerekir).
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const runtime='unity/com.oyunbilgi.avci/Runtime/';

function csClass(src,name){
  const m=src.match(new RegExp('public static readonly ClassDef '+name+' = new\\(\\)\\s*\\{([\\s\\S]*?)\\n        \\};'));
  assert.ok(m,name+' ClassDef');
  const num=k=>{const r=m[1].match(new RegExp('\\b'+k+' = ([\\d.]+)f?\\b'));assert.ok(r,name+'.'+k);return Number(r[1]);};
  const str=k=>{const r=m[1].match(new RegExp('\\b'+k+' = "([^"]*)"'));return r&&r[1];};
  return {title:str('title'),weapon:str('weapon'),evade:str('evadeName'),special:str('specialName'),
    maxHp:num('maxHp'),speed:num('speed'),damage:num('damage'),interval:num('interval'),maxMana:num('maxMana'),body:m[1]};
}

test('page class cards mirror the C# ClassDef values',async()=>{
  const {CLASSES,DEFAULT_CLASS}=await import('../public/avci-arpg/classes.mjs');
  const cs=read(runtime+'PlayerClasses.cs');
  const names={savasci:'Savasci',suikastci:'Suikastci',buyucu:'Buyucu'};
  assert.deepEqual(CLASSES.map(c=>c.id),['savasci','suikastci','buyucu']);
  for(const c of CLASSES){
    const d=csClass(cs,names[c.id]);
    for(const k of ['title','weapon','evade','special','maxHp','speed','damage','interval','maxMana'])assert.equal(c[k],d[k],c.id+'.'+k);
    assert.equal(c.upgrades.length,3);
    assert.equal(c.upgrades[2][0],c.special,'third upgrade is the class special');
  }
  assert.match(cs,/Default = Suikastci/);assert.equal(DEFAULT_CLASS,'suikastci');
  // Varsayılan sınıf eski tek sınıflı Avcı ile aynı değerleri taşır.
  const hunter=read(runtime+'Hunter.cs');
  assert.match(hunter,/maxHp = 100, hp = 100, focus = 0, speed = 8\.2f/);
  assert.match(hunter,/bladeDamage = 22f, bladeReach = 3\.1f/);
  assert.match(hunter,/AttackInterval \{ get; private set; \} = \.52f/);
  const a=csClass(cs,'Suikastci');assert.deepEqual([a.maxHp,a.speed,a.damage,a.interval],[100,8.2,22,.52]);
});

test('class list parsing and saved choice only accept known ids',async()=>{
  const {readClassList,savedClass,findClass}=await import('../public/avci-arpg/classes.mjs');
  assert.deepEqual(readClassList('savasci,suikastci,buyucu'),['savasci','suikastci','buyucu']);
  assert.deepEqual(readClassList('buyucu,__proto__,buyucu,constructor'),['buyucu']);
  assert.deepEqual(readClassList(null),[]);assert.deepEqual(readClassList('x'.repeat(200)),[]);
  const store=v=>({getItem:()=>v});
  assert.equal(savedClass(store('buyucu'),['savasci','suikastci','buyucu']),'buyucu');
  assert.equal(savedClass(store('hacker'),['savasci','suikastci','buyucu']),'suikastci');
  assert.equal(savedClass({getItem(){throw new Error('blocked');}},['savasci']),'savasci');
  assert.equal(findClass('toString'),null);
});

test('Unity source: class kit drives attacks, evasion and damage; selection only before the run',()=>{
  const cs=read(runtime+'PlayerClasses.cs'), hunter=read(runtime+'Hunter.cs'), game=read(runtime+'AvciGame.cs');
  const skeleton=read(runtime+'Skeleton.cs'), rules=read(runtime+'CombatRules.cs');
  assert.ok(fs.existsSync(path.join(root,runtime+'PlayerClasses.cs.meta')));
  for(const k of ['WarriorClass','AssassinClass','MageClass'])assert.match(cs,new RegExp('sealed class '+k+' : PlayerClass'));
  assert.match(hunter,/Kit\.Strike\(this, game, aim, combo/);
  assert.match(hunter,/if \(Kit\.Evade\(this, game, direction\)\) dodgeCooldown = Kit\.Def\.evadeCooldown/);
  assert.match(hunter,/applied = Kit\.Incoming\(this, game, applied, from\)/);
  assert.match(hunter,/Clip\(Kit\.Def\.combo\[combo - 1\]\)/);
  // Sınıf yalnızca koşu başlamadan, tanınan kimlikle değişir.
  assert.match(game,/PlayerClasses\.Find\(a\.Substring\(6\)\)/);
  assert.match(game,/def != null && Hunter && !started && !over/);
  assert.match(game,/bridge\.Event\("siniflar", PlayerClasses\.Ids\(\)\)/);
  assert.match(game,/bridge\.Event\("surum", "horde-forge-1"\)/,'protocol unchanged: published page keeps working');
  // Savaşçı: geniş yay ve blok; suikastçı: arkadan kritik ve zehir; büyücü: mana ve mermi.
  assert.match(rules,/combo >= 4 \? \(combo == 6 \? 150f : 110f\)/);
  assert.match(cs,/BlockTaken = \.15f/);assert.match(cs,/g\.Riposte\(/);
  assert.match(cs,/CombatRules\.IsBehind\(e\.transform\.forward, toAttacker\)/);
  assert.match(cs,/e\.Poison\(/);assert.match(skeleton,/public void Poison\(float dps, float seconds\)/);
  assert.match(skeleton,/poisonT = poisonDps = poisonTick = 0/,'pooled enemies forget poison');
  assert.match(cs,/h\.SpendMana\(NovaCost\)/);assert.match(cs,/h\.SpendMana\(BlinkCost\)/);
  assert.match(game,/public void FireBolt\(/);assert.match(game,/bolts\.Count >= 12/);
  assert.match(game,/Hunter\.Kit\.Def\.autoBolts && \(boltT -= dt\) <= 0 && bolts\.Count < 5/);
  assert.match(game,/\\"maxMana\\":/);assert.match(game,/\\"cls\\":/);
  // Anim yalnızca var olan klibi oynatır; sınıf klip listelerinin son adı bugünkü modelde bulunur.
  const heroClips=['Idle','Running_A','Walking_A','Dualwield_Melee_Attack_Slice','Dualwield_Melee_Attack_Chop','Dualwield_Melee_Attack_Stab','Dodge_Forward','Spellcast_Shoot','Death_A','Cheer','Hit_A'];
  for(const list of cs.matchAll(/new\[\] \{ ((?:"[A-Za-z_]+"(?:, )?)+) \}/g)){
    const names=[...list[1].matchAll(/"([A-Za-z_]+)"/g)].map(m=>m[1]);
    assert.ok(heroClips.includes(names.at(-1)),'fallback clip exists in hero.glb: '+names.join(' / '));
  }
});

test('Forge page: class picker, mana bar and class labels are wired; old build path untouched',()=>{
  const html=read('public/avci-forge.html'), ui=read('public/avci-arpg/arpg.mjs');
  for(const id of ['classPick','manaWrap','manaBar','manaTxt','classTitle','dodgeName','desktopKeys'])assert.match(html,new RegExp('id="'+id+'"'));
  assert.match(html,/arpg\.mjs\?v=\d+/);assert.match(html,/arpg\.css\?v=\d+/);
  assert.match(ui,/case 'siniflar': if\(FORGE\)/);
  const begin=ui.slice(ui.indexOf("$('#begin').onclick"),ui.indexOf('function pause(on)'));
  assert.match(begin,/if \(FORGE && offeredClasses\.includes\(pickedClass\)\) \{ action\('sinif\|'\+pickedClass\); saveClass\(pickedClass\); \}/);
  assert.ok(begin.indexOf("action('sinif|'")<begin.indexOf("action('basla')"));
  assert.match(ui,/data === 'horde-forge-1'/);
});

test('server: chosen class is stored on the account for the skill tree, unknown classes rejected',()=>{
  const skills=require('../src/avci-skills');
  const user={username:'oyuncu',platform:{xp:0}};let saves=0;const store={save(){saves++;}};
  const snap=skills.act(store,user,{islem:'sec',sinif:'buyucu'});
  assert.equal(user.avci.class,'buyucu');assert.equal(snap.activeClass,'buyucu');assert.equal(saves,1);
  skills.act(store,user,{islem:'sec',sinif:'buyucu'});assert.equal(saves,1,'no rewrite when unchanged');
  assert.throws(()=>skills.act(store,user,{islem:'sec',sinif:'__proto__'}));
  assert.equal(user.avci.class,'buyucu');
  assert.deepEqual(Object.keys(skills.TREES),['savasci','suikastci','buyucu'],'skill trees use the same class ids');
});
