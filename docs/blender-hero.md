# Gölge Avcısı — Blender sınıf modelleri (Avcı, Savaşçı, Büyücü)

`public/avci/models/forge/hero-v2.glb`, Blender'da kodla modellenmiş, iskelete
bağlanmış ve dokuları pişirilmiş yeni kahraman modelidir. Tüm geometri, malzeme ve
animasyon özgündür; dışarıdan model, doku ya da animasyon kullanılmadı.

Görseller (Blender Cycles render, Unity ekran görüntüsü değil):
[dönüş](art/hero-v2-turnaround.webp) · [üç ekipman seti](art/hero-v2-loadouts.webp) ·
[hareket kareleri](art/hero-v2-motion.webp) (koşu, kesme vuruşu, takla, büyü).
Karşılaştırma için önceki model: [forge-lineup](art/forge-lineup.webp).

## Sınıflar

| Sınıf | Dosya | Görünüm | Ekipman soketleri (bugünkü adlarla) |
|---|---|---|---|
| Avcı (Suikastçı) | `hero-v2.glb` | Kapüşon, deri ceket, pelerin, çift hançer | `weapon_*` çift hançer, `armor_*` omuzluk + göğüs plakası, `charm_*` kemer tılsımı |
| Savaşçı | `warrior.glb` | Plaka zırh, miğfer, lacivert tabard ve pelerin | `weapon_*_hand.r` kılıç, `weapon_*_hand.l` kalkan, `armor_*` dikenli omuzluk + göğüs plakası |
| Büyücü | `mage.glb` | Mor cübbe, çan kollar, bronz maskeli kukuleta, grimoire | `weapon_*_hand.r` asa, `weapon_*_hand.l` odak küresi, `armor_*` yaka ve omuzluk, `charm_*` muska |

Görseller: Savaşçı [dönüş](art/warrior-turnaround.webp) · [ekipman](art/warrior-loadouts.webp) · [hareket](art/warrior-motion.webp);
Büyücü [dönüş](art/mage-turnaround.webp) · [ekipman](art/mage-loadouts.webp) · [hareket](art/mage-motion.webp).

Üç model de aynı iskeleti ve aynı 11 klibi kullanır, yani bugünkü Forge koduyla
yüklenip denenebilir. Savaşçı ve Büyücü için sınıfa özel saldırı animasyonları
(kalkan bloğu, asa büyüsü) sınıf altyapısı işiyle birlikte eklenecek; şimdilik
avcının hançer kombosunu oynatırlar.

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
python scripts/blender/build_hero.py -- --class hunter|warrior|mage \
  --preview docs/art/hero-v2-turnaround.webp \
  --motion docs/art/hero-v2-motion.webp \
  --loadouts docs/art/hero-v2-loadouts.webp
# Blender uygulamasıyla:
blender -b -t 4 --python scripts/blender/build_hero.py -- --keep /tmp/hero.blend
python scripts/validate-avci-forge.py   # Blender ile içe aktarma ve deformasyon kontrolü
node --test test/avci-blender-models.test.js
```

Her sınıf 4 çekirdekli CPU'da yaklaşık 3,5 dakika (pişirme ve renderlar dahil). `--keep`
ile .blend dosyası Blender'da açılıp elle düzenlenebilir.

| Dosya | Görev |
|---|---|
| `scripts/blender/forge_kit.py` | Modelleme yardımcıları (loft, tüp, kabuk, skin gövde) |
| `scripts/blender/hero_parts.py` | Avcı parçaları, ortak gövde ve yardımcılar |
| `scripts/blender/warrior_parts.py` | Savaşçı zırhı, miğfer, kılıç ve kalkan |
| `scripts/blender/mage_parts.py` | Büyücü cübbesi, kukuleta, asa ve küre |
| `scripts/blender/forge_rig.py` | İskelet, ağırlıklar, soketler, animasyon, glTF dışa aktarım |
| `scripts/blender/forge_bake.py` | Prosedürel PBR malzemeler ve atlas pişirme |
| `scripts/blender/forge_poses.py` | Klip pozları ve süreleri |
| `scripts/blender/forge_preview.py` | Stüdyo renderları |

## Sınırlar

Kodla üretilen stilize bir model; elle heykel, yüz animasyonu, kumaş simülasyonu
ya da hareket yakalama yok. Unity WebGL içinde görünümü, performansı ve
mobil yükleme süresi henüz ölçülmedi. Her model ~1,6 MiB. Sonraki adımlar: sınıfa
özel animasyonlar, normal/ORM haritalarını okuyan malzeme üretici, Unity'de geçiş.
