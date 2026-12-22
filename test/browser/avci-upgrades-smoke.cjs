'use strict';
// Seviye ödülü kartları: masaüstü, telefon dikey ve yatay. Unity köprüsü taklittir; oynanış kanıtı değildir.
// ARENA_CHROMIUM=/path/to/chromium npm run test:avci-upgrades  (AVCI_SHOTS=klasör ekran görüntüsü kaydeder)
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {once}=require('node:events');
const {chromium}=require('playwright-core');
const {createApp}=require('../../src/app');
const shots=process.env.AVCI_SHOTS||'';
const offer={level:4,options:[{id:'bicak',kind:'yetenek',rank:0,max:5},{id:'firtina',kind:'yetenek',rank:2,max:5},{id:'kor-yagmuru',kind:'yetenek',rank:1,max:5},{id:'buz',kind:'element',rank:0,max:3}]};
async function run(){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'avci-upgrades-'));
  const {server}=createApp({dataFile:path.join(dir,'test.json')});
  let browser;
  try{
    server.listen(0,'127.0.0.1');await once(server,'listening');
    browser=await chromium.launch({executablePath:process.env.ARENA_CHROMIUM});
    if(shots)await fs.mkdir(shots,{recursive:true});
    for(const c of [{name:'masaustu',viewport:{width:1366,height:768}},{name:'telefon-dikey',viewport:{width:390,height:844},mobile:true},{name:'telefon-yatay',viewport:{width:844,height:390},mobile:true}]){
      const context=await browser.newContext({viewport:c.viewport,isMobile:!!c.mobile,hasTouch:!!c.mobile,deviceScaleFactor:shots?2:1});
      const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(()=>{const o=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...r){return t==='webgl2'?{}:o.call(this,t,...r);};});
      await page.route('**/unity/avci-forge/Build/avci-forge.loader.js',route=>route.request().method()==='HEAD'?route.fulfill({status:200,body:''}):route.fulfill({status:200,contentType:'application/javascript',body:
        "window.mock=[];window.createUnityInstance=async()=>{setTimeout(()=>{const U=window.OyunUnity;U.event('surum','horde-forge-1');U.event('siniflar','savasci,suikastci,buyucu');U.ready();},30);return {SendMessage:(o,m,a)=>{window.mock.push(a);if(a&&a.startsWith('sinif|'))window.OyunUnity.event('sinif',a.slice(6));}};};"}));
      await page.goto('http://127.0.0.1:'+server.address().port+'/avci-forge.html');
      await page.locator('.class-card[data-class=savasci]').click();
      await page.locator('#begin').click();
      await page.evaluate(o=>window.OyunUnity.event('gelisim',JSON.stringify(o)),offer);
      await page.locator('.up-card').nth(3).waitFor();
      assert.equal(await page.locator('.up-card').count(),4);
      assert.equal(await page.locator('.up-card[data-kind=element]').count(),1);
      await page.locator('.up-card',{hasText:'Deprem Darbesi'}).waitFor();
      for(let i=0;i<4;i++){
        const b=await page.locator('.up-card').nth(i).boundingBox();
        assert.ok(b.x>=0&&b.y>=0&&b.x+b.width<=c.viewport.width&&b.y+b.height<=c.viewport.height,c.name+' card '+i+' fits '+JSON.stringify(b));
        assert.ok(b.height>=44,'touch target');
      }
      if(shots)await page.screenshot({path:path.join(shots,'seviye-odulu-'+c.name+'.png')});
      if(c.mobile)await page.locator('.up-card').nth(3).tap();else await page.keyboard.press('4');
      await page.keyboard.press('1');
      assert.deepEqual(await page.evaluate(()=>window.mock.filter(x=>x?.startsWith('gelisim|'))),['gelisim|3'],'one choice per level');
      await page.evaluate(()=>window.OyunUnity.event('gelisim-onay','4'));
      await page.waitForFunction(()=>document.querySelector('#upgrade').hidden);
      await page.evaluate(()=>window.OyunUnity.event('dusman','gulyabani'));
      await page.locator('#toast',{hasText:'Gulyabani'}).waitFor();
      // Kartsız eski Forge derlemesi üç seçenekle çalışmaya devam eder.
      await page.evaluate(()=>window.OyunUnity.event('gelisim','2|0|0|0'));
      assert.equal(await page.locator('#upgradeOpts button').count(),3);
      assert.deepEqual(errors,[]);await context.close();
    }
    console.log('Seviye ödülü kartları: masaüstü + telefon dikey/yatay + eski derleme: PASS (taklit köprü)');
  } finally {await browser?.close();server.close();}
}
run().catch(e=>{console.error(e);process.exit(1);});
