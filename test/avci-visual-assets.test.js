'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pkg = path.join(__dirname, '..', 'unity', 'com.oyunbilgi.avci');
const read = (file) => fs.readFileSync(path.join(pkg, file), 'utf8');

test('mezarlık PBR dokuları mevcut, 512x512 RGB, doğru import tipi ve boyut bütçesi', () => {
  const names = ['cemetery-ground', 'weathered-stone', 'ancient-bark'];
  const guids = new Set();
  let bytes = 0;
  for (const name of names) {
    for (const normal of [false, true]) {
      const file = 'Art/' + name + (normal ? '-normal' : '') + '.png';
      const png = fs.readFileSync(path.join(pkg, file));
      bytes += png.length;
      assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', file);
      assert.equal(png.subarray(12, 16).toString(), 'IHDR', file);
      assert.equal(png.readUInt32BE(16), 512, file);
      assert.equal(png.readUInt32BE(20), 512, file);
      assert.equal(png[24], 8, file);
      assert.equal(png[25], 2, 'RGB: ' + file);
      const meta = read(file + '.meta');
      assert.match(meta, new RegExp('textureType: ' + (normal ? 1 : 0) + '\\b'));
      assert.match(meta, new RegExp('sRGBTexture: ' + (normal ? 0 : 1) + '\\b'));
      const guid = meta.match(/guid: ([0-9a-f]{32})\b/);
      assert.ok(guid && !guids.has(guid[1]), file);
      guids.add(guid[1]);
    }
  }
  assert.ok(bytes < 2 * 1024 * 1024, 'PNG kaynak paketi < 2 MiB');
});

test('sahne üretimi PBR materyallerini bağlar ve PR75 WebGL uyumluluk ayarını korur', () => {
  const build = read('Editor/AvciBuild.cs');
  const game = read('Runtime/AvciGame.cs');
  const world = read('Runtime/World.cs');
  const art = read('Runtime/CemeteryScenery.cs');
  const kit = read('Runtime/SceneryKit.cs');
  for (const name of ['grave-ground', 'snow-ground', 'weathered-stone', 'ancient-bark']) assert.ok(build.includes(name));
  assert.match(build, /TextureImporterType\.NormalMap/);
  assert.match(build, /EnableKeyword\("_NORMALMAP"\)/);
  assert.match(build, /PlayerSettings\.WebGL\.wasm2023 = false/);
  for (const field of ['groundTemplate','stoneTemplate','barkTemplate']) {
    assert.match(build, new RegExp('game\\.' + field + ' = '));
    assert.ok(game.includes(field));
  }
  assert.match(world, /CemeteryScenery\.Build\(/);
  assert.match(art, /i < 12; i\+\+/);
  assert.match(art, /graves\.Add\(p \+ \(Vector3\.zero - p\)\.normalized \* 1\.3f\)/);
  assert.match(kit, /mesh\.CombineMeshes\(/);
  assert.match(kit, /MaxVertices = 60000/);
  assert.match(art, /new Batcher\(\)/);
});
