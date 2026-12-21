# Gölge Avcısı · Kalıcı envanter, ekipman ve ganimet

Koşu içindeki ekipman (Unity `ForgeGear`) koşu bitince kaybolur. Bu sistem, koşu sonunda **sunucuda**
atılan ganimeti hesaba kalıcı olarak yazar. Oyuncu eşyalarını çantada görür, kuşanır ya da altına çevirir.

## Güven modeli

- Eşyayı yalnızca sunucu üretir (`src/items.js` → `roll`). Sayfa ve Unity eşya, nadirlik ya da stat gönderemez.
- Ganimet yalnızca sunucunun açtığı bir koşu için verilir: `POST /api/avci/kosu/basla` → `runId`.
- `POST /api/avci/kosu/bitir` bir kez çalışır. Bildirilen süre sunucunun ölçtüğü süreyle (+2 sn) ve modun
  azami süresiyle kırpılır. Öldürme sayısı saniyede 3 ile sınırlıdır. 20 saniyeden kısa koşu ganimet vermez.
- Günde en fazla 25 koşu ganimet verir. Bir koşuda en fazla 4 eşya düşer. Envanter (30) doluysa fazlası
  otomatik satılır ve altın olarak yazılır.
- Kalıcı ekipman yalnızca Gölge Avcısı koşularını etkiler. Arena puanı, ELO ve XP'ye dokunmaz.

## Şema: `user.avci` (v1)

```js
{
  v: 1,
  gold: 0,
  inventory: [ { uid: '16 hex', base: 'ember', rarity: 'rare', ilvl: 4, affixes: [ { id: 'keskin', value: 2 } ] } ],
  equipped: { weapon: uid | null, armor: uid | null, charm: uid | null },
  runs: { started, finished, wins, bestSeconds, bestKills, day, lootRuns },
  run: { id, mode, startedAt } | null
}
```

`state(user)` her okumada kaydı onarır (bozuk eşyaları atar, kopyaları tekleştirir, yanlış yuvadaki kuşanımı boşaltır)
ve **bilmediği alanları korur**. Sınıf ve yetenek ağacı gibi sistemler kendi alanlarını aynı nesneye
(`user.avci.class`, `user.avci.talents` …) ekleyebilir; envanter kodu onlara dokunmaz.

## Katalog

Statlar Unity `GearItem` alanlarıyla aynıdır: `damage, reach, health, defense, spirit, radius`.
Mevcut Unity kimlikleri (`iron, scout, ember, ward, soul, void, guard, night`) korunur; yeni temel eşyalar
`bone, hide, ash` eklendi. Her temel eşyanın `visual` alanı Blender kahramanındaki soket adlarını
(`weapon_*`, `armor_*`, `charm_*`, bkz. `docs/blender-hero.md`) taşır. Yeni eşyalar şimdilik mevcut modellerden
birini kullanır.

| Nadirlik | Çarpan | Ek özellik | Satış |
|---|---|---|---|
| Normal | ×1 | 0 | 6 |
| Nadir | ×1,25 | 1 | 18 |
| Destansı | ×1,55 | 2 | 45 |
| Efsanevi (yalnızca başarılı koşu) | ×1,9 | 3 | 110 |

Eşya seviyesi (1–20) her seviyede temel statları %8 artırır. Satış fiyatı seviyeyle %10 büyür.
Toplam statların üst sınırları vardır (`CAPS`), örneğin hasar azaltma en fazla %60.

## Uçlar (hepsi giriş ister)

| Uç | Gövde | Dönen |
|---|---|---|
| `GET /api/avci/envanter` | — | çanta, kuşanılanlar, toplam statlar, altın |
| `POST /api/avci/kusan` | `{ uid }` ya da `{ uid: null, slot }` | çanta |
| `POST /api/avci/sat` | `{ uid }` | `{ gold, ...çanta }` |
| `POST /api/avci/kosu/basla` | `{ mode: 'forge' \| 'horde' \| 'arpg' }` | `{ runId, loadout }` |
| `POST /api/avci/kosu/bitir` | `{ runId, seconds, kills, success }` | `{ drops, autoSold, counted, ...çanta }` |

`loadout`, `forge-ui.mjs` içindeki `readLoadout` ile aynı biçimdedir (Unity `GearLoadout`).

## Unity tarafı (sonraki adım)

Bu sürüm Unity derlemesine dokunmaz. Kalıcı setin koşuya stat olarak girmesi için Unity'de
`Bridge.OnLoadout(json)` alıcısı ve `GearLoadout`'un bu JSON'dan doldurulması gerekir; bu bir Unity WebGL
derlemesi (Mac mini) ister. O zamana kadar sayfa kalıcı seti çantada ve koşu sonunda gösterir, koşu içi
ekipman Unity'nin kendi düşürdüğü eşyalarla devam eder.
