'use strict';
// Real shipping WebGL build. No fake Unity bridge/GL context; emulated touch is NOT a physical phone.
// ARENA_CHROMIUM=/path/to/chromium AVCI_REAL_SHOTS=/tmp/forge-shots npm run test:avci-real
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {once}=require('node:events');
const {chromium}=require('playwright-core');
const {createApp}=require('../../src/app');
const profiles=[
  {name:'desktop',viewport:{width:960,height:600},deviceScaleFactor:1.5,region:'mezarlik',cls:'suikastci'},
  {name:'portrait',viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,region:'donmus-orman',cls:'savasci'}
];
async function pauseGame(page){
  // A real encounter may open loot/level rewards while software rendering or
  // taking screenshots. Resolve them through actual controls, never fake events.
  for(let i=0;i<12;i++){
    if(await page.locator('#loot').isVisible()){
      await page.locator('#equipLoot').click();await page.locator('#loot').waitFor({state:'hidden'});continue;
    }
    if(await page.locator('#upgrade').isVisible()){
      await page.locator('#upgradeOpts button').first().click();await page.locator('#upgrade').waitFor({state:'hidden'});continue;
    }
    if(await page.locator('#end').isVisible())throw Error('Run ended before pause');
    try{await page.locator('#pauseBtn').click({timeout:2500});await page.locator('#paused').waitFor({state:'visible',timeout:2500});return;}catch{}
  }
  throw Error('Could not pause after resolving actual combat dialogs');
}
async function resumeClock(page,frozen){
  for(let i=0;i<12;i++){
    if(await page.locator('#loot').isVisible()){await page.locator('#equipLoot').click();await page.locator('#loot').waitFor({state:'hidden'});}
    if(await page.locator('#upgrade').isVisible()){await page.locator('#upgradeOpts button').first().click();await page.locator('#upgrade').waitFor({state:'hidden'});}
    if(await page.locator('#survivalTime').textContent()!==frozen)return;
    await page.waitForTimeout(500);
  }
  throw Error('Run clock did not resume');
}
async function run(){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'avci-real-'));
 const {server}=createApp({dataFile:path.join(dir,'local.json')});
 const shots=process.env.AVCI_REAL_SHOTS;
 const require92=process.env.AVCI_REQUIRE_92==='1';
 const preview92=process.env.AVCI_PREVIEW_92_ART==='1';
 assert.ok(!(require92&&preview92),'art preview is not an engine release check');
 let browser;
 try{
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({executablePath:process.env.ARENA_CHROMIUM,args:['--no-sandbox','--no-zygote','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  if(shots)await fs.mkdir(shots,{recursive:true});
  const cases=(require92||preview92)?[...profiles,{name:'mage',viewport:{width:960,height:600},deviceScaleFactor:1.25,region:'mezarlik',cls:'buyucu'}]:profiles;
  for(const {name,region,cls,...opts} of cases.filter(p=>!process.env.AVCI_REAL_PROFILE||p.name===process.env.AVCI_REAL_PROFILE)){
   const context=await browser.newContext(opts),page=await context.newPage();
   page.setDefaultTimeout(90000);
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   const HTTP=[];page.on('response',r=>{if(r.url().includes('/unity/avci-forge/Build/')||r.url().includes('/avci/models/forge/'))HTTP.push([new URL(r.url()).pathname,r.status()]);});
   // Explicit performance preset runs software-rendered CI at a fair pixel budget.
   await page.addInitScript(()=>localStorage.setItem('oyunbilgi.avci.graphics.v1','performance'));
   try{
    // Art-only preview of the new GLBs with the previously shipped 9.1 engine.
    // This never fakes Unity messages and is deliberately incompatible with REQUIRE_92.
    if(preview92) await page.route(/\/avci\/models\/forge\/(hero-v2|warrior|mage)\.glb$/i,route=>{
      const url=new URL(route.request().url());url.pathname=url.pathname.replace('/forge/','/forge/ascendant/');
      return route.fulfill({status:307,headers:{location:url.href},body:''});
    });
    await page.goto(origin+'/avci-forge.html?bolge='+region);
    await page.locator('#begin').waitFor({state:'visible',timeout:120000});
    console.log(name,'actual Unity ready');
    if(require92) assert.equal(await page.getAttribute('html','data-forge-revision'),'9.2','requires genuine Unity 9.2 engine build');
    await page.locator('.class-card[data-class="'+cls+'"]').click();
    await page.waitForFunction(()=>[...document.querySelectorAll('.class-portrait')].length===3&&[...document.querySelectorAll('.class-portrait')].every(i=>i.complete&&i.naturalWidth>0));
    const startBox=await page.locator('#begin').boundingBox();assert.ok(startBox.y>=0&&startBox.y+startBox.height<=opts.viewport.height+1,'start is visible without scrolling');
    if(shots)await page.screenshot({path:path.join(shots,name+'-classes.png'),animations:'disabled'});
    const readBuffer=()=>page.evaluate(()=>{
      const canvas=document.querySelector('#unity'),gl=canvas.getContext('webgl2');
      return {width:gl?.drawingBufferWidth||0,height:gl?.drawingBufferHeight||0,lost:gl?.isContextLost()??true,
        canvasW:canvas.width,canvasH:canvas.height};
    });
    const low=await readBuffer();assert.ok(low.width>0&&low.height>0&&!low.lost);
    assert.equal(low.width,low.canvasW);assert.equal(low.height,low.canvasH);
    await page.locator('#begin').click();
    await page.waitForFunction(()=>document.querySelector('#survivalTime').textContent!=='03:00'&&document.querySelector('#left').textContent.includes('düşman'),null,{timeout:90000});
    // Input actually reaches the running Unity game (never written directly to HUD).
    if(opts.hasTouch){
      await page.locator('#touch').waitFor({state:'visible'});
      const joy=await page.locator('#joystick').boundingBox(),session=await context.newCDPSession(page);
      const p={x:Math.round(joy.x+joy.width*.5),y:Math.round(joy.y+joy.height*.5),id:1};
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});
      await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...p,x:p.x+Math.round(joy.width*.30)}]});
      await page.waitForTimeout(500);
      await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await page.locator('#dodgeBtn').tap();
    }else{
      await page.keyboard.down('d');await page.waitForTimeout(500);await page.keyboard.up('d');await page.keyboard.press('Space');
    }
    await page.waitForTimeout(400);
    if(shots)await page.screenshot({path:path.join(shots,name+'-game.png'),animations:'disabled'});
    await pauseGame(page);console.log(name,'actual paused');
    await page.waitForTimeout(300);const frozen=await page.locator('#survivalTime').textContent();
    await page.waitForTimeout(1200);assert.equal(await page.locator('#survivalTime').textContent(),frozen,'pause freezes Unity run');
    await page.locator('#pauseGraphics summary').click();
    await page.locator('#pauseGraphics select').selectOption('high');
    await page.waitForFunction(({w,h})=>{const gl=document.querySelector('#unity').getContext('webgl2');return gl&&gl.drawingBufferWidth>w&&gl.drawingBufferHeight>h;},{w:low.width,h:low.height},{timeout:30000});
    const high=await readBuffer();console.log(name,'actual drawing buffer',low.width,low.height,'→',high.width,high.height);
    if(shots)await page.screenshot({path:path.join(shots,name+'-high.png'),animations:'disabled'});
    await page.locator('#pauseGraphics select').selectOption('performance');
    await page.locator('#resume').click();
    await resumeClock(page,frozen);
    assert.equal(await page.locator('#loader').isVisible(),false);
    assert.equal(errors.length,0,JSON.stringify(errors));
    const fetched=new Set(HTTP.filter(([,status])=>status===200||status===304).map(([url])=>url));
    for(const type of ['loader.js','data.br','wasm.br','framework.js.br'])assert.ok(fetched.has('/unity/avci-forge/Build/avci-forge.'+type),type+' real binary fetched');
    if(require92||preview92){
      const file=cls==='savasci'?'warrior':cls==='buyucu'?'mage':'hero-v2';
      assert.ok(fetched.has('/avci/models/forge/ascendant/'+file+'.glb'),'9.2 class asset actually fetched');
    }
    console.log(JSON.stringify({profile:name,region,cls,low:[low.width,low.height],high:[high.width,high.height],pause:frozen,fetched:fetched.size,errors,realUnity:true,preview92,require92}));
   }catch(e){console.error(name,'runtime messages',JSON.stringify(errors), 'HTTP',JSON.stringify(HTTP.slice(-20)));if(shots)await page.screenshot({path:path.join(shots,name+'-failure.png')}).catch(()=>{});throw e;}
   finally{await context.close();}
  }
  console.log('REAL FORGE: shipping Unity WebGL loaded, touch/keyboard, pause, resolution and resume passed (software GPU/emulated devices).');
 }finally{await browser?.close();server.closeAllConnections?.();await new Promise(r=>server.close(r));await fs.rm(dir,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
