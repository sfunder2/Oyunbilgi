'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=n=>fs.readFileSync(path.join(__dirname,'../public',n),'utf8');
test('cinematic launcher retains every mode and references existing art',()=>{const html=read('index.html'),sprite=read('arena-mode-art.svg');for(const mode of ['classic','sprint','marathon','conquest','royale','boss','media']){assert.ok(html.includes('data-variant="'+mode+'"'));assert.ok(sprite.includes('id="'+mode+'"'));}assert.equal([...html.matchAll(/data-feature-mode="/g)].length,3);assert.ok(read('arena-cinematic.svg').includes('<svg'));assert.match(read('arena-cinematic.css'),/prefers-reduced-motion/);assert.doesNotThrow(()=>new vm.Script(read('app.js')));});

test('Arena 6 scenes and responsive mode art ship as local WebP files', () => {
  const html = read('index.html');
  const sources = [html, ...['arena-6.css', 'arena-match.css', 'arena-combat.css', 'arena-mobile.css', 'arena-deck.css', 'arena-expedition.css', 'arena-battle.js', 'arena-world.js'].map(read)];
  const assets = new Set(sources.flatMap(source =>
    Array.from(source.matchAll(/\/arena-6\/([\w-]+\.webp)/g), match => match[1])
  ));
  for (const mode of ['classic', 'sprint', 'marathon', 'conquest', 'royale', 'boss', 'media']) {
    assert.match(html, new RegExp('src="/arena-6/mode-' + mode + '\\.webp"'));
  }
  for (let id = 0; id < 30; id++) assets.add('portrait-' + id + '.webp');
  for (const effect of ['strike', 'counter']) assets.add('boss-fx-' + effect + '.webp');
  for (const boss of ['frost', 'shadow']) {
    assets.add('boss-' + boss + '.webp');
    assets.add('boss-' + boss + '-small.webp');
  }
  for (const asset of assets) {
    const file = fs.readFileSync(path.join(__dirname, '../public/arena-6', asset));
    assert.equal(file.toString('ascii', 8, 12), 'WEBP', asset);
  }
});
