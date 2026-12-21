# Gölge Avcısı — Blender kahraman modeli (hero-v2)

`public/avci/models/forge/hero-v2.glb`, Blender'da kodla modellenmiş, iskelete
bağlanmış ve dokuları pişirilmiş yeni kahraman modelidir. Tüm geometri, malzeme ve
animasyon özgündür; dışarıdan model, doku ya da animasyon kullanılmadı.

Görseller (Blender Cycles render, Unity ekran görüntüsü değil):
[dönüş](art/hero-v2-turnaround.webp) · [üç ekipman seti](art/hero-v2-loadouts.webp) ·
[hareket kareleri](art/hero-v2-motion.webp) (koşu, kesme vuruşu, takla, büyü).
Karşılaştırma için önceki model: [forge-lineup](art/forge-lineup.webp).

## Önceki modelden farkı

| | hero.glb (önceki) | hero-v2.glb |
|---|---|---|
| Yapım | Python ile elle yazılmış tüp ve plakalar | Blender: skin modifier anatomik gövde, subdivision, solidify, bevel, displace |
| Gövde | Ayrık parçalar (oyuncak görünümü) | Kesintisiz gövde; ceket, kapüşon, pelerin, kayışlar ayrı katmanlar |
| Ağırlıklar | Parça başına sert, eklem yerinde 2 kemik | Kemiğe uzaklıkla yumuşak, köşe başına en çok 4 kemik |
| Doku | 128 px tekrar eden gri desen | 1024 px pişirilmiş atlas (renk + AO), 1024 normal, 512 ORM ve ışıma |
| Üçgen | ~6–10 bin | 12,5 bin gövde + ekipman başına 0,4–0,9 bin (toplam 23 bin, tüm varyantlar dahil) |
| Boyut | 556 KiB | ~1,6 MiB |

## Unity ile sözleşme (değişmedi)

- 18 eklem aynı ad ve bağlama konumlarında (`root`, `hips`, `spine` … `foot.l`).
- 11 klip aynı adlarla; poz verileri `scripts/blender/forge_poses.py` içinde önceki
  betikten birebir alındı. Kombo vuruşu yine klibin %32'sinde. Klip uzunlukları
  24 fps karelerine yuvarlandığı için 0,02 s'ye kadar kısa; `Hunter.cs` oynatma
  hızını klip uzunluğuna göre ölçeklediği için vuruş zamanlaması etkilenmez.
- Ekipman düğümleri `weapon_*_hand.*`, `armor_*`, `charm_*` adlarıyla soket
  eklemlerinin altında; `Hunter.RefreshGearVisuals` bunları aynı şekilde açıp kapatır.
- Malzeme adları `forge_*`; `LitMaterialGenerator` metal/kumaş ayarlarını korur.
  Bugün yalnızca temel renk dokusu okunuyor; normal ve ORM haritaları GLB'de hazır,
  okunmaları için küçük bir C# değişikliği gerekir.

**Oyunda henüz kullanılmıyor.** Forge derlemesi `forge/hero.glb` dosyasını yükler.
Geçiş için ya `AvciGame.cs` içindeki iki `forge/hero.glb` yolu `forge/hero-v2.glb`
yapılıp Mac mini'de yeniden derlenir, ya da dosya `hero.glb` adıyla değiştirilir
(bu, yayımlanmış Forge derlemesini yeniden derleme olmadan değiştirir).

## Yeniden üretme

Blender 4.2+ ya da `pip install bpy` (Blender 5.3 ile denendi), NumPy ve Pillow:

```sh
python scripts/blender/build_hero.py -- \
  --preview docs/art/hero-v2-turnaround.webp \
  --motion docs/art/hero-v2-motion.webp \
  --loadouts docs/art/hero-v2-loadouts.webp
# Blender uygulamasıyla:
blender -b -t 4 --python scripts/blender/build_hero.py -- --keep /tmp/hero.blend
python scripts/validate-avci-forge.py   # Blender ile içe aktarma ve deformasyon kontrolü
node --test test/avci-hero-v2.test.js
```

4 çekirdekli CPU'da yaklaşık 3,5 dakika (pişirme ve renderlar dahil). `--keep`
ile .blend dosyası Blender'da açılıp elle düzenlenebilir.

| Dosya | Görev |
|---|---|
| `scripts/blender/forge_kit.py` | Modelleme yardımcıları (loft, tüp, kabuk, skin gövde) |
| `scripts/blender/hero_parts.py` | Kahramanın parçaları ve ekipman varyantları |
| `scripts/blender/forge_rig.py` | İskelet, ağırlıklar, soketler, animasyon, glTF dışa aktarım |
| `scripts/blender/forge_bake.py` | Prosedürel PBR malzemeler ve atlas pişirme |
| `scripts/blender/forge_poses.py` | Klip pozları ve süreleri |
| `scripts/blender/forge_preview.py` | Stüdyo renderları |

## Sınırlar

Kodla üretilen stilize bir model; elle heykel, yüz animasyonu, kumaş simülasyonu
ya da hareket yakalama yok. Unity WebGL içinde görünümü, performansı ve
mobil yükleme süresi henüz ölçülmedi. Sonraki adımlar: aynı iskeletle Savaşçı ve
Büyücü modelleri, normal/ORM haritalarını okuyan malzeme üretici, Unity'de geçiş.
