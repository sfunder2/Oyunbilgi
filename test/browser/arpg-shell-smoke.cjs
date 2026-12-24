'use strict';
// Browser UI contract only. The Unity adapter below is an explicit mock, not gameplay evidence.
// Run on a machine with Chromium: ARENA_CHROMIUM=/path/to/chromium npm run test:arpg-shell
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {once}=require('node:events');
const {chromium}=require('playwright-core');
const {createApp}=require('../../src/app');
async function run(){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'arpg-shell-'));
  const {server}=createApp({dataFile:path.join(dir,'test.json')});
  let browser;
  try {
    server.listen(0,'127.0.0.1');await once(server,'listening');
    const origin='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({executablePath:process.env.ARENA_CHROMIUM});
    for(const mode of ["arpg","horde","forge"]) for(const viewport of [{width:390,height:844},{width:844,height:390}]){
      const horde=mode!=="arpg", forge=mode==="forge";
      const context=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:1});
      const page=await context.newPage();
      const errors=[];page.on('pageerror',e=>errors.push(e.message));
      // Shell contract test intentionally bypasses WebGL hardware detection and real C# build.
      await page.addInitScript(()=>{
        const original=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(type,...rest){return type==='webgl2'?{}:original.call(this,type,...rest);};
      });
      await page.route('**/unity/avci-'+mode+'/Build/avci-'+mode+'.loader.js',route=>{
        if(route.request().method()==='HEAD')return route.fulfill({status:200,body:''});
        const version=forge?'horde-forge-1':horde?'horde-survivor-1':'isometric-arpg-1';
        const hud=horde?{hp:80,maxHp:100,focus:100,potions:2,wave:1,kills:4,left:14,level:1,essence:4,nextEssence:5,seconds:7,duration:180,bossHp:0,bossMax:0,dodge:0}
          :{hp:80,maxHp:100,focus:100,potions:2,wave:1,kills:0,left:3,seals:0,bossHp:0,bossMax:0,dodge:0};
        return route.fulfill({status:200,contentType:'application/javascript',body:
          "window.mockMessages=[]; window.createUnityInstance=async()=>{setTimeout(()=>{window.OyunUnity.event('surum',"+JSON.stringify(version)+");window.OyunUnity.ready();window.OyunUnity.hud("+JSON.stringify(JSON.stringify(hud))+");},50);return {SendMessage:(o,m,a)=>window.mockMessages.push([m,a])};};"
        });
      });
      await page.goto(origin+'/avci-'+mode+'.html');
      await page.locator('#begin').waitFor({state:'visible'});
      await page.locator('#begin').tap();
      await page.locator('#touch').waitFor({state:'visible'});
      const joy=await page.locator('#joystick').boundingBox(), attack=await page.locator('#attackBtn').boundingBox();
      assert.ok(joy.x>=0 && joy.y+joy.height<=viewport.height,JSON.stringify(joy));
      assert.ok(attack.x>=0 && attack.x+attack.width<=viewport.width && attack.y+attack.height<=viewport.height);
      assert.ok(joy.x+joy.width<attack.x,'thumb regions do not collide');
      const session=await context.newCDPSession(page);
      const j={x:Math.round(joy.x+joy.width*.5),y:Math.round(joy.y+joy.height*.5),id:1};
      const a={x:Math.round(attack.x+attack.width/2),y:Math.round(attack.y+attack.height/2),id:2};
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[j]});
      j.x+=Math.round(joy.width*.30);
      await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[j]});
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[j,a]});
      await page.waitForTimeout(150);
      await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      const messages=await page.evaluate(()=>window.mockMessages.map(m=>m[1]));
      assert.ok(messages.includes('basla'));
      assert.ok(messages.some(x=>x.startsWith('hareket|')&&!x.startsWith('hareket|0.000|0.000')));
      if(horde)assert.ok(messages.includes('saldir'));else assert.ok(messages.includes('saldir-basla'));
      assert.ok(messages.includes('saldir-bitir'));
      assert.ok(messages.includes('hareket|0.000|0.000'));
      await page.evaluate(()=>window.OyunUnity.event('hasar',JSON.stringify({x:.5,y:.5,amount:31,heavy:true})));
      await page.getByText('AĞIR 31',{exact:true}).waitFor();
      await page.locator('#pauseBtn').tap();await page.locator('#paused').waitFor();
      assert.equal(await page.locator('#touch').isVisible(),false);
      if(forge){
        await page.locator('#audioToggle').tap();
        assert.equal(await page.locator('#audioToggle').getAttribute('aria-pressed'),'false');
        assert.equal(await page.evaluate(()=>localStorage.getItem('oyunbilgi.muted')),'1');
        await page.locator('#audioToggle').tap();
        assert.equal(await page.locator('#audioToggle').getAttribute('aria-pressed'),'true');
      }
      await page.locator('#resume').tap();await page.locator('#touch').waitFor({state:'visible'});
      if(horde){
        assert.equal(await page.locator('#survivalTime').textContent(),'02:53');
        await page.evaluate(()=>window.OyunUnity.event('gelisim','2|0|0|0'));
        await page.locator('#upgrade').waitFor();
        assert.equal(await page.locator('#touch').isVisible(),false);
        await page.getByRole('button',{name:/Ruh Fırtınası/}).tap();
        assert.equal(await page.locator('#upgradeOpts button:disabled').count(),3);
        assert.equal(await page.evaluate(()=>window.mockMessages.filter(m=>m[1]==='gelisim|2').length),1);
        await page.evaluate(()=>window.OyunUnity.event('gelisim-onay','2'));
        await page.locator('#upgrade').waitFor({state:'hidden'});
        await page.locator('#touch').waitFor({state:'visible'});
      }
      if(forge){
        const base={id:'iron',title:'Gözcü Bıçakları',detail:'Temel',slot:'Weapon',rarity:'normal',damage:0,reach:0,health:0,defense:0,spirit:0,radius:0};
        const ember={...base,id:'ember',title:'Kor Dişleri',detail:'+5 bıçak hasarı',rarity:'rare',damage:5,reach:.25};
        const loadout={weapon:ember,armor:{...base,id:'scout',title:'Gözcü Zırhı',slot:'Armor'},charm:{...base,id:'empty',title:'Tılsım yok',slot:'Charm'}};
        await page.evaluate(offer=>window.OyunUnity.event('ganimet',JSON.stringify(offer)),{serial:1,current:base,offered:ember});
        await page.locator('#loot').waitFor();
        assert.equal(await page.locator('#touch').isVisible(),false);
        assert.equal(await page.locator('#offeredArt').isVisible(),true);
        await page.locator('#equipLoot').tap();
        assert.equal(await page.locator('#equipLoot').isDisabled(),true);
        assert.equal(await page.evaluate(()=>window.mockMessages.filter(m=>m[1]==='ganimet|1|equip').length),1);
        await page.evaluate(gear=>{window.OyunUnity.event('ekipman',JSON.stringify(gear));window.OyunUnity.event('ganimet-onay','1');},loadout);
        await page.locator('#loot').waitFor({state:'hidden'});
        assert.equal(await page.locator('#gearWeapon').textContent(),'Kor Dişleri');
        const dawn={...ember,id:'dawn',title:'Şafağın Yemini',rarity:'legendary',damage:18,reach:.75};
        await page.evaluate(()=>window.OyunUnity.event('sampiyon','Güneş Muhafızı'));
        assert.match(await page.locator('#toast').textContent(),/Şampiyon/);
        await page.evaluate(offer=>window.OyunUnity.event('ganimet',JSON.stringify(offer)),{serial:2,current:ember,offered:dawn});
        await page.locator('#loot').waitFor();
        assert.equal(await page.locator('#offeredCard').getAttribute('data-rarity'),'legendary');
        assert.equal(await page.locator('#offeredArt').getAttribute('class'),'gear-art legendary-art');
        assert.equal(await page.locator('#lootRarity').textContent(),'Efsanevi ganimet');
        await page.locator('#equipLoot').tap();
        assert.equal(await page.evaluate(()=>window.mockMessages.filter(m=>m[1]==='ganimet|2|equip').length),1);
        await page.evaluate(gear=>{window.OyunUnity.event('ekipman',JSON.stringify(gear));window.OyunUnity.event('ganimet-onay','1');}, {...loadout,weapon:dawn});
        await page.locator('#loot').waitFor({state:'hidden'});
        assert.equal(await page.locator('#gearWeapon').getAttribute('data-rarity'),'legendary');
        await page.locator('#touch').waitFor({state:'visible'});
      }
      await page.evaluate(()=>window.OyunUnity.event('bitti',JSON.stringify({wave:3,seals:3,kills:12,level:4,seconds:180,success:true})));
      await page.getByRole('heading',{name:horde?'Muhafız yenildi':'Mezarlık kurtarıldı'}).waitFor();
      assert.deepEqual(errors,[]);
      await context.close();
    }
    console.log('ARPG + Horde + Forge shell portrait + landscape: PASS (mock bridge; no Unity gameplay)');
  }finally{
    if(browser)await browser.close();
    server.closeAllConnections?.();
    await new Promise(r=>server.close(r));
    await fs.rm(dir,{recursive:true,force:true});
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
