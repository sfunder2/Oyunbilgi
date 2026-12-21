'use strict';
// Sınıf seçimi arayüz sözleşmesi. Unity köprüsü aşağıda açıkça taklit edilir; bu bir oynanış kanıtı değildir.
// Çalıştırma: ARENA_CHROMIUM=/path/to/chromium npm run test:avci-classes  (AVCI_SHOTS=klasör ekran görüntüsü kaydeder)
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {once}=require('node:events');
const {chromium}=require('playwright-core');
const {createApp}=require('../../src/app');
const shots=process.env.AVCI_SHOTS||'';
async function run(){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'avci-classes-'));
  const {server}=createApp({dataFile:path.join(dir,'test.json')});
  let browser;
  try{
    server.listen(0,'127.0.0.1');await once(server,'listening');
    const origin='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({executablePath:process.env.ARENA_CHROMIUM});
    if(shots)await fs.mkdir(shots,{recursive:true});
    const cases=[
      {name:'masaustu',viewport:{width:1366,height:768},mobile:false},
      {name:'telefon-dikey',viewport:{width:390,height:844},mobile:true},
      {name:'telefon-yatay',viewport:{width:844,height:390},mobile:true},
    ];
    for(const c of cases){
      const context=await browser.newContext({viewport:c.viewport,isMobile:c.mobile,hasTouch:c.mobile,deviceScaleFactor:shots?2:1});
      const page=await context.newPage();
      const errors=[];page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(()=>{
        const original=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(type,...rest){return type==='webgl2'?{}:original.call(this,type,...rest);};
      });
      await page.route('**/unity/avci-forge/Build/avci-forge.loader.js',route=>{
        if(route.request().method()==='HEAD')return route.fulfill({status:200,body:''});
        // Yeni derleme: protokol aynı, ek olarak "siniflar" olayı. Sınıf seçimi gelince HUD buna göre güncellenir.
        return route.fulfill({status:200,contentType:'application/javascript',body:`
          window.mockMessages=[];
          const hud=cls=>JSON.stringify({hp:cls==='buyucu'?80:150,maxHp:cls==='buyucu'?80:150,focus:40,potions:2,wave:1,kills:3,left:12,level:1,essence:2,nextEssence:5,seconds:9,duration:180,bossHp:0,bossMax:0,dodge:0,mana:cls==='buyucu'?62:0,maxMana:cls==='buyucu'?100:0,cls});
          window.createUnityInstance=async()=>{
            setTimeout(()=>{const U=window.OyunUnity;U.event('surum','horde-forge-1');U.event('siniflar','savasci,suikastci,buyucu');U.ready();U.hud(hud('suikastci'));},50);
            return {SendMessage:(o,m,a)=>{window.mockMessages.push([m,a]);
              if(a&&a.startsWith('sinif|')){const id=a.slice(6);window.mockClass=id;setTimeout(()=>{window.OyunUnity.event('sinif',id);window.OyunUnity.hud(hud(id));},0);}
              if(a==='basla')setTimeout(()=>window.OyunUnity.hud(hud(window.mockClass||'suikastci')),10);}};
          };`});
      });
      await page.goto(origin+'/avci-forge.html');
      await page.locator('#classPick').waitFor({state:'visible'});
      assert.equal(await page.locator('.class-card').count(),3);
      // Varsayılan: suikastçı (önceki Avcı ile aynı değerler).
      assert.equal(await page.locator('.class-card[aria-checked=true]').getAttribute('data-class'),'suikastci');
      const pick=await page.locator('#classPick').boundingBox(), begin=await page.locator('#begin').boundingBox();
      assert.ok(pick.x>=0&&pick.x+pick.width<=c.viewport.width,'picker fits horizontally '+JSON.stringify(pick));
      const tap=loc=>c.mobile?loc.tap():loc.click();
      await tap(page.locator('.class-card[data-class=savasci]'));
      assert.equal(await page.locator('#dodgeName').textContent(),'Kalkan');
      assert.equal(await page.evaluate(()=>localStorage.getItem('oyunbilgi.avci.sinif')),'savasci');
      if(shots){await page.waitForTimeout(250);}
      if(shots)await page.screenshot({path:path.join(shots,'sinif-secimi-'+c.name+'.png')});
      await tap(page.locator('.class-card[data-class=buyucu]'));
      assert.equal(await page.locator('.class-card[aria-checked=true]').count(),1);
      await page.locator('#begin').scrollIntoViewIfNeeded();
      await tap(page.locator('#begin'));
      await page.waitForFunction(()=>window.mockMessages.some(m=>m[1]==='basla'));
      const messages=await page.evaluate(()=>window.mockMessages.map(m=>m[1]).filter(x=>x==='basla'||x.startsWith('sinif|')));
      assert.deepEqual(messages,['sinif|buyucu','basla'],'class is sent once, before the run starts');
      await page.locator('#manaWrap').waitFor({state:'visible'});
      assert.equal(await page.locator('#manaTxt').textContent(),'62 / 100');
      assert.equal(await page.locator('#classTitle').textContent(),'BÜYÜCÜ');
      assert.equal(await page.locator('#dodgeName').textContent(),'Işınlan');
      await page.evaluate(()=>window.OyunUnity.event('gelisim','2|0|0|0'));
      await page.locator('#upgrade').waitFor();
      await page.getByRole('button',{name:/Arkan Odak/}).waitFor();
      await page.getByRole('button',{name:/Buz Novası/}).waitFor();
      if(shots)await page.screenshot({path:path.join(shots,'buyucu-gelisim-'+c.name+'.png')});
      await page.evaluate(()=>{window.OyunUnity.event('gelisim-onay','2');});
      await page.evaluate(()=>window.OyunUnity.event('kritik',''));
      await page.locator('#combo',{hasText:'ARKADAN KRİTİK'}).waitFor();
      await page.evaluate(()=>window.OyunUnity.event('bitti',JSON.stringify({wave:2,kills:30,level:4,seconds:70,success:false,cls:'buyucu'})));
      await page.getByText('Büyücü düştü').waitFor();
      // Seçim yeniden yüklemede korunur.
      await page.reload();
      await page.locator('#classPick').waitFor({state:'visible'});
      assert.equal(await page.locator('.class-card[aria-checked=true]').getAttribute('data-class'),'buyucu');
      assert.deepEqual(errors,[]);
      await context.close();
    }
    // Eski derleme ("siniflar" göndermez): seçici gizli kalır, sınıf mesajı gönderilmez.
    const context=await browser.newContext({viewport:{width:1280,height:720}});
    const page=await context.newPage();
    await page.addInitScript(()=>{const o=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...r){return t==='webgl2'?{}:o.call(this,t,...r);};});
    await page.route('**/unity/avci-forge/Build/avci-forge.loader.js',route=>route.request().method()==='HEAD'?route.fulfill({status:200,body:''}):route.fulfill({status:200,contentType:'application/javascript',body:
      "window.mockMessages=[];window.createUnityInstance=async()=>{setTimeout(()=>{window.OyunUnity.event('surum','horde-forge-1');window.OyunUnity.ready();},50);return {SendMessage:(o,m,a)=>window.mockMessages.push([m,a])};};"}));
    await page.goto(origin+'/avci-forge.html');
    await page.locator('#begin').waitFor({state:'visible'});
    assert.equal(await page.locator('#classPick').isVisible(),false);
    await page.locator('#begin').click();
    const sent=await page.evaluate(()=>window.mockMessages.map(m=>m[1]));
    assert.ok(sent.includes('basla')&&!sent.some(x=>x.startsWith('sinif|')));
    await context.close();
    console.log('Avcı sınıf seçimi: masaüstü + telefon dikey/yatay + eski derleme: PASS (taklit köprü; Unity oynanışı değil)');
  } finally { await browser?.close(); server.close(); }
}
run().catch(e=>{console.error(e);process.exit(1);});
