// Real Chromium DOM and canvas sizing; Unity binary is mocked, not a game-performance benchmark.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const http=require('node:http');
const {once}=require('node:events');
const {chromium}=require('playwright-core');
const ROOT=path.resolve(__dirname,'../../public');
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.webp':'image/webp'};
const loader=`window.mock=[];window.createUnityInstance=async(canvas,config)=>{
 window.graphicsConfig=config;
 setTimeout(()=>{const U=window.OyunUnity;U.event('surum','horde-forge-1');U.event('siniflar','savasci,suikastci,buyucu');U.ready();},30);
 return {SendMessage:(o,m,a)=>{window.mock.push(a);if(a?.startsWith('sinif|'))window.OyunUnity.event('sinif',a.slice(6));}};
};`;
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 if(url.pathname==='/unity/avci-forge/Build/avci-forge.loader.js'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(req.method==='HEAD'?'':loader);}
 if(url.pathname==='/xp-toast.js'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end('');}
 const file=path.resolve(ROOT,'.'+url.pathname);
 if(!file.startsWith(ROOT+path.sep)){res.writeHead(404);return res.end();}
 try{const content=await fs.readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(content);}
 catch{res.writeHead(404);res.end();}
});
const cases=[
 {name:'desktop',viewport:{width:1366,height:768},deviceScaleFactor:2},
 {name:'mobile-portrait',viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true},
 {name:'mobile-landscape',viewport:{width:844,height:390},deviceScaleFactor:3,isMobile:true,hasTouch:true}
];
const offer={level:4,options:[{id:'bicak',kind:'yetenek',rank:0,max:5},{id:'firtina',kind:'yetenek',rank:2,max:5},{id:'kor-yagmuru',kind:'yetenek',rank:1,max:5},{id:'buz',kind:'element',rank:0,max:3}]};
async function run(){
 let browser;
 try{
  server.listen(0,'127.0.0.1');await once(server,'listening');
  browser=await chromium.launch({executablePath:process.env.ARENA_CHROMIUM,args:['--no-sandbox']});
  for(const {name,...opts} of cases){
   const context=await browser.newContext(opts),page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){
    if(kind!=='webgl2')return original.call(this,kind,...args);
    const canvas=this;return {get drawingBufferWidth(){return canvas.width},get drawingBufferHeight(){return canvas.height}};
   };});
   const url='http://127.0.0.1:'+server.address().port+'/avci-forge.html';
   await page.goto(url);
   await page.locator('#begin').waitFor();
   await page.waitForFunction(()=>[...document.querySelectorAll('.class-portrait')].length===3&&[...document.querySelectorAll('.class-portrait')].every(i=>i.complete&&i.naturalWidth>0));
   assert.equal(await page.evaluate(()=>window.graphicsConfig.matchWebGLToCanvasSize),false);
   const size=()=>page.evaluate(()=>[document.querySelector('#unity').width,document.querySelector('#unity').height]);
   const baseline=await size();
   await page.locator('#introGraphics summary').click();
   await page.locator('#introGraphics select').selectOption('ultra');
   const high=await size();assert.ok(high[0]>baseline[0]&&high[1]>baseline[1],name+' '+baseline+' -> '+high);
   assert.match(await page.locator('#introGraphics output').textContent(),/Render tamponu \d+ × \d+/);
   await page.reload();await page.locator('#begin').waitFor();assert.deepEqual(await size(),high);
   await page.locator('#begin').click();await page.locator('#pauseBtn').click();
   await page.locator('#pauseGraphics summary').click();
   assert.equal(await page.locator('#pauseGraphics select').inputValue(),'ultra');
   await page.locator('#pauseGraphics select').selectOption('performance');
   const low=await size();assert.ok(low[0]<high[0]&&low[1]<high[1]);
   await page.locator('#resume').click();
   await page.evaluate(o=>window.OyunUnity.event('gelisim',JSON.stringify(o)),offer);
   await page.locator('.up-card').nth(3).waitFor();
   assert.equal(await page.locator('.up-card').count(),4);
   assert.match(await page.locator('.up-card').nth(1).textContent(),/Kademe 2 → 3 \/ 5/);
   for(const card of await page.locator('.up-card').all()){
    const box=await card.boundingBox();assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=opts.viewport.width+1&&box.y+box.height<=opts.viewport.height+1,name+' card '+JSON.stringify(box));
    assert.ok(box.height>=44);
   }
   if(process.env.AVCI_SHOTS){await fs.mkdir(process.env.AVCI_SHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.AVCI_SHOTS,'graphics-'+name+'.png')});}
   if(opts.hasTouch)await page.locator('.up-card').nth(3).tap();else await page.keyboard.press('4');
   await page.keyboard.press('1');
   assert.deepEqual(await page.evaluate(()=>window.mock.filter(x=>x?.startsWith('gelisim|'))),['gelisim|3']);
   await page.evaluate(()=>window.OyunUnity.event('gelisim-onay','4'));
   await page.waitForFunction(()=>document.querySelector('#upgrade').hidden);
   await page.locator('#pauseBtn').click();await page.locator('#pauseBuild summary').click();
   assert.match(await page.locator('#pauseBuild .run-build-list').textContent(),/Buz1 \/ 3/);
   await page.locator('#resume').click();
   await page.evaluate(()=>window.OyunUnity.event('gelisim',JSON.stringify({level:5,options:[{id:'ates',kind:'element',rank:0,max:3}]})));
   await page.locator('#synergyHint').waitFor();assert.match(await page.locator('#synergyHint').textContent(),/Ateş \+ Buz/);
   await page.locator('.up-card').click();
   await page.evaluate(()=>window.OyunUnity.event('gelisim-onay','5'));
   await page.waitForFunction(()=>document.querySelector('#upgrade').hidden);
   await page.evaluate(()=>window.OyunUnity.event('bitti',JSON.stringify({success:true,kills:42,level:4,seconds:180,cls:'savasci'})));
   await page.locator('#replayResult').waitFor();
   assert.match(await page.locator('#replayResult').textContent(),/Kişisel hedef tamamlandı.*43 düşman/s);
   await page.locator('#endBuild summary').click();assert.match(await page.locator('#endBuild .run-build-pairs').textContent(),/Ateş \+ Buz/);
   assert.deepEqual(errors,[]);console.log(name+': '+baseline.join('×')+' → '+high.join('×')+' → '+low.join('×')+' PASS');
   await context.close();
  }
 }finally{await browser?.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
