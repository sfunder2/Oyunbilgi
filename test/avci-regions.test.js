'use strict';
// Bölgeler ve bölge sonu canavarları: sayfa tarafı doğrulama birim testleri ve C# kaynak sözleşmesi.
// Unity derlemesi ve oynanış bu testlerin kanıtı değildir; Mac mini'de WebGL derlemesi gerekir.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const runtime = 'unity/com.oyunbilgi.avci/Runtime/';
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const load = () => import(path.join(root, 'public/avci-arpg/region-ui.mjs'));

test('region-ui: Unity bölge mesajını doğrular, bilinmeyen bölgeyi reddeder', async () => {
  const { readRegion, REGIONS } = await load();
  assert.deepEqual(REGIONS.map((r) => r.id), ['mezarlik', 'donmus-orman', 'kor-vadisi']);
  const ok = readRegion(JSON.stringify({ id: 'donmus-orman', title: 'Donmuş Orman', subtitle: 'x', boss: 'Kırağan', bossEpithet: 'Ayaz Bekçisi', scripted: true }));
  assert.equal(ok.boss, 'Kırağan'); assert.equal(ok.scripted, true);
  assert.equal(readRegion(JSON.stringify({ id: 'lav', title: 'Lav', boss: 'X' })), null);
  assert.equal(readRegion(JSON.stringify({ id: 'mezarlik', title: '', boss: 'X' })), null);
  assert.equal(readRegion('{bozuk'), null);
  assert.equal(readRegion(JSON.stringify({ id: 'mezarlik', title: 'M', boss: 'B', subtitle: 5 })).subtitle, '');
});

test('region-ui: adres satırı yalnızca katalogdaki bölgeyi taşır ve diğer parametreleri korur', async () => {
  const { regionFromSearch, regionSearch } = await load();
  assert.equal(regionFromSearch('?bolge=donmus-orman'), 'donmus-orman');
  assert.equal(regionFromSearch('?bolge=../x'), 'mezarlik');
  assert.equal(regionFromSearch(''), 'mezarlik');
  assert.equal(regionSearch('?a=1', 'donmus-orman'), '?a=1&bolge=donmus-orman');
  assert.equal(regionSearch('?bolge=donmus-orman&a=1', 'mezarlik'), '?a=1');
  assert.equal(regionSearch('?bolge=donmus-orman', 'mezarlik'), '');
  assert.equal(regionSearch('', '<script>'), '');
});

test('region-ui: boss olay metinleri sınırlı ve güvenli', async () => {
  const { bossPhaseText, bossSkillText } = await load();
  assert.match(bossPhaseText('Kırağan', '2'), /^Kırağan öfkelendi/);
  assert.equal(bossPhaseText('Kırağan', '7'), null);
  assert.equal(bossSkillText('Buz Dikenleri'), 'Buz Dikenleri');
  assert.equal(bossSkillText('<img src=x>'), null);
  assert.equal(bossSkillText('x'.repeat(41)), null);
});

test('C#: bölge kataloğu, sayfa kataloğu ve boss desenleri birbiriyle uyumlu', () => {
  const def = read(runtime + 'RegionDef.cs');
  const page = read('public/avci-arpg/region-ui.mjs');
  const ids = [...def.matchAll(/id = "([a-z-]+)", title = "([^"]+)", subtitle/g)].map((m) => m[1]);
  assert.deepEqual(ids, ['mezarlik', 'donmus-orman', 'kor-vadisi']);
  for (const id of ids) assert.ok(page.includes(`id: '${id}'`), id);
  assert.match(def, /All = \{ Cemetery, FrozenForest, EmberValley \}/);
  // Both bosses are now scripted, with different regional telegraphs.
  assert.match(def, /id = "gece-muhafizi", title = "Gece Muhafızı", epithet = "Mezarlığın bekçisi"/);
  assert.match(def,/title = "Kıyamet Çemberi"[^}]+phase = 2/);
  const patterns = [...def.matchAll(/new BossPattern \{ kind = BossPatternKind\.(\w+), title = "([^"]+)", windup = ([\d.]+)f/g)];
  assert.equal(patterns.length, 10);
  for (const [, , title, windup] of patterns) {
    assert.ok(Number(windup) * 0.88 >= 0.8, title + ' telegrafı ikinci fazda da okunabilir kalmalı');
    assert.match(title, /^[\p{L} ]{1,40}$/u, 'sayfa bossSkillText ile aynı sınır');
  }
  // URL parsing accepts only catalog ids.
  assert.match(def, /foreach \(var r in All\) if \(r\.id == value\) return value;/);
});

test('C#: dünya bölgeyi veriden kurar, mezarlık varsayılan kalır', () => {
  const world = read(runtime + 'World.cs');
  const game = read(runtime + 'AvciGame.cs');
  const regions = read(runtime + 'AvciGame.Regions.cs');
  const frozen = read(runtime + 'FrozenForestScenery.cs');
  assert.match(world, /Region = region \?\?= Regions\.Cemetery;/);
  assert.match(world, /case RegionScenery\.FrozenForest: FrozenForestScenery\.Build\(/);
  assert.match(world, /case RegionScenery\.EmberValley: EmberValleyScenery\.Build\(/);
  assert.match(world, /default: CemeteryScenery\.Build\(/);
  assert.match(world, /sky = new Material\(sky\)/, 'gökyüzü varlığı çalışma anında değiştirilmez');
  assert.match(game, /public partial class AvciGame/);
  assert.match(game, /World\.Build\(transform, litTemplate, particle, skybox, low, Region\.snowfall && snowGroundTemplate \? snowGroundTemplate : groundTemplate, stoneTemplate, barkTemplate, Region\)/);
  assert.match(game, /sk\.Activate\(elapsed\); ApplyRegion\(sk\);/);
  assert.match(game, /bridge\.Event\("surum", "horde-forge-1"\);\n\s*SendRegion\(\);/, 'Forge protokolü korunur');
  assert.match(regions, /if \(!boss\.Scripted\) return;/);
  // Frozen dressing: spawn markers outside the circle, tall shards never inside the walkable area.
  assert.match(frozen, /r = World\.ArenaRadius \+ 1\.9f/);
  assert.match(frozen, /spawns\.Add\(/);
});

test('C#: boss telegrafı ile hasar aynı alan hesabını kullanır, atılma ve duraklatma korunur', () => {
  const brain = read(runtime + 'BossBrain.cs');
  const skeleton = read(runtime + 'Skeleton.cs');
  const hunter = read(runtime + 'Hunter.cs');
  assert.match(brain, /public static bool InZone\(Vector3 center, float inner, float outer, Vector3 p\)/);
  assert.match(brain, /InZone\(z\.center, z\.inner, z\.outer, hunter\.transform\.position\)/);
  assert.match(brain, /game\.DrawRing\(z\.edge, z\.center, z\.outer, color\)/);
  assert.match(brain, /if \(game\.Paused\) return;/);
  assert.match(brain, /hunter\.Hurt\(z\.damage, z\.center\)/);
  assert.match(hunter, /if \(Dead \|\| Invulnerable \|\| game\.Paused\) return;/, 'atılma dokunulmazlığı boss alanlarında da geçerli');
  assert.match(brain, /MaxZones = 10/);
  assert.match(skeleton, /if \(Held\) \{ Face\(toP, dt, 4f\); break; \}/);
  assert.match(skeleton, /anim\.Reset\(\); Held = false;/, 'havuzdan dönen düşman kilitli kalmaz');
});

test('sayfa: bölge seçici yalnızca Unity bölge bildirdiğinde görünür ve boss adını gösterir', () => {
  const html = read('public/avci-forge.html');
  const js = read('public/avci-arpg/arpg.mjs');
  assert.match(html, /id="regionPick" class="region-pick" hidden/);
  assert.match(html, /id="bossName"/);
  assert.match(js, /case 'bolge': if\(FORGE\) showRegion\(data\); break;/);
  assert.match(js, /location\.assign\(location\.pathname \+ regionSearch\(location\.search, item\.id\)\)/);
  assert.doesNotMatch(js, /innerHTML/);
});
