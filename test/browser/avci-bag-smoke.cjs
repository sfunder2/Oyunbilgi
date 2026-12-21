'use strict';
// Kalıcı çanta tarayıcı testi: gerçek sunucu + sahte Unity adaptörü (oynanış kanıtı değildir).
// Çalıştırma: npm run test:avci-bag   (SHOTS=klasör verilirse ekran görüntüsü alır)
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {once}=require('node:events');
const {chromium}=require('playwright-core');
const {createApp}=require('../../src/app');
async function run(){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'avci-bag-'));
  const clock={t:Date.now()};
  const {server}=createApp({dataFile:path.join(dir,'test.json'),now:()=>clock.t});
  let browser;
  try{
    server.listen(0,'127.0.0.1');await once(server,'listening');
    const origin='http://127.0.0.1:'+server.address().port;
    const reg=await (await fetch(origin+'/api/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'cantaavci',password:'sifre1234'})})).json();
    assert.ok(reg.token);
    browser=await chromium.launch({executablePath:process.env.ARENA_CHROMIUM});
    const views=[{name:'masaustu',viewport:{width:1366,height:768},mobile:false},{name:'telefon',viewport:{width:390,height:844},mobile:true},{name:'telefon-yatay',viewport:{width:844,height:390},mobile:true}];
    for(const v of views){
      const context=await browser.newContext({viewport:v.viewport,isMobile:v.mobile,hasTouch:v.mobile,deviceScaleFactor:process.env.SHOTS?2:1});
      const page=await context.newPage();
      const errors=[];page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(t=>{
        localStorage.setItem('oyunbilgi.token',t);
        const original=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(type,...rest){return type==='webgl2'?{}:original.call(this,type,...rest);};
      },reg.token);
      await page.route('**/unity/avci-forge/Build/avci-forge.loader.js',route=>{
        if(route.request().method()==='HEAD')return route.fulfill({status:200,body:''});
        return route.fulfill({status:200,contentType:'application/javascript',body:
          "window.mockMessages=[];window.createUnityInstance=async()=>{setTimeout(()=>{window.OyunUnity.event('surum','horde-forge-1');window.OyunUnity.ready();},50);return {SendMessage:(o,m,a)=>window.mockMessages.push([m,a])};};"});
      });
      await page.goto(origin+'/avci-forge.html');
      await page.locator('#begin').waitFor({state:'visible'});
      const started=page.waitForResponse(r=>r.url().endsWith('/api/avci/kosu/basla'));
      await page.locator('#begin').click();
      assert.equal((await started).status(),200);
      clock.t+=200000; // sunucu saati: koşu 200 sn sürdü
      const finished=page.waitForResponse(r=>r.url().endsWith('/api/avci/kosu/bitir'));
      await page.evaluate(()=>window.OyunUnity.event('bitti',JSON.stringify({success:true,seconds:190,level:7,kills:80})));
      const out=await (await finished).json();
      assert.ok(out.drops.length>=3,JSON.stringify(out).slice(0,200));
      await page.locator('#endLoot .bag-item').first().waitFor();
      assert.equal(await page.locator('#endLoot .bag-item').count(),out.drops.length);
      if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,v.name+'-kosu-sonu.png')});
      const loaded=page.waitForResponse(r=>r.url().endsWith('/api/avci/envanter'));
      await page.locator('#end [data-open-bag]').click();
      assert.equal((await loaded).status(),200);
      await page.locator('#bag .bag-item').first().waitFor();
      const equip=page.waitForResponse(r=>r.url().endsWith('/api/avci/kusan'));
      await page.locator('#bag .bag-item button.primary').first().click();
      assert.equal((await equip).status(),200);
      await page.locator('#bag .bag-item.equipped').first().waitFor();
      assert.match(await page.locator('#bagStats').textContent(),/Kalıcı set: /);
      if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,v.name+'-canta.png')});
      // Çanta kapanınca kaydırma ve klavye çalışır; Escape çantayı kapatır, oyunu durdurmaz.
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#bag').isHidden(),true);
      assert.equal(await page.locator('#paused').isHidden(),true);
      const box=await page.locator('#bag .panel').boundingBox().catch(()=>null);
      assert.equal(box,null);
      assert.deepEqual(errors,[]);
      await context.close();
    }
    console.log('avci bag smoke: ok');
  }finally{await browser?.close();server.close();await fs.rm(dir,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exit(1);});
