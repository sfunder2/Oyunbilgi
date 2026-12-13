# Oyunbilgi'yi 2D oyun grafiğine taşıma planı

## 1. Sitenin tamamı: oyun kabuğu (yapıldı, `arena-shell.css` + `arena-shell.js`)
Sorun: savaş sahneleri oyun gibiydi ama giriş ve lobi bir web sitesi gibiydi. Sistem açık temadaysa sayfa beyaza dönüyor,
solda emojili menü, "Ana sayfa" başlığı, alt alta kartlar vardı.

Bu adımda:
- **Hep gece teması**: sistem açık temada da oyun renkleri. Tema düğmesi kaldırıldı.
- **Yaşayan dünya**: tüm ekranların arkasında tam ekran boyalı sahne. Bölüme göre değişiyor ve yumuşak geçişle değişiyor
  (ana menü kale, Oyna arena salonu, Macera görev yolu, Rekabet eleme arenası, Kahramanım salon). Üstünde sis, kıvılcımlar,
  yavaş kamera kayması ve masaüstünde imleçle hafif derinlik var.
- **Oyuncu HUD'u**: kullanıcı adı ve "Çıkış" yazısı yerine portre, seviye rozeti, XP çubuğu, altın ve Elo göstergesi.
  Değerler değişince sayarak artıyor. Ayarlar dişli simgesinin altında, çıkış da orada.
- **Oyun menüsü**: emojiler yerine çizilmiş simgeler. Masaüstünde altın çerçeveli dikey menü, telefonda ortada büyük yuvarlak OYNA düğmesi olan alt bar.
- **Ana menü bir başlık ekranı**: kahraman resmi artık kartın içinde değil, dünyanın kendisi. Büyük başlık ve parlayan "Hemen oyna" düğmesi var.
- **Paneller ve düğmeler**: altın kenarlı oyun pencereleri, basınca çöken düğmeler, parlayan ilerleme çubukları, bölüm başlığı yerine sancak.
- **Ekran geçişleri**: bölüm değişince içerik kayarak ve netleşerek giriyor.
- **Giriş ekranı**: büyük OYUNBİLGİ logosu, tam ekran dünya, "OYUNA KATIL" şeritli giriş paneli.
- Oyun mantığına dokunulmadı. Kabuk mevcut DOM'u süslüyor, `/api/profile` ve `/api/shop`'tan okuyor.

Sıradaki site geneli adımlar: menü sesleri (hover/tık, sayfa geçişi), seviye atlama ve altın kazanma kutlaması,
oda/sonuç ekranlarının aynı panel diline geçmesi, kartlardaki kalan emojilerin simgeyle değişmesi, açılışta yükleme ekranı.

## 2. Savaş sahneleri: PixiJS

Durum: Aralık 2026. Prototip: `/sahne-2d.html` (PixiJS 8.23, MIT, `public/vendor/`).

## Bugün nerede duruyoruz
Oyunun çizimleri zaten iyi: `public/arena-6/` altında boyalı arka planlar ve boss resimleri, `public/arena-7/` altında
elle yazılmış SVG düşmanlar ve kahraman sınıfları var. Eksik olan çizim değil, **sahne**:

- Her şey DOM kartlarının içinde. Savaş, bir kartın ortasındaki resim şeridi gibi duruyor.
- Hareket CSS keyframe'leriyle: karakterler kayıyor ama "vurma, sarsılma, parçacık, donma anı" gibi oyun hissi veren şeyler sınırlı.
- Kahraman ile düşman aynı dünyada değil; katman, derinlik, kamera yok.

## Önerilen teknoloji: PixiJS (yalnız sahneler için)
| Seçenek | Artı | Eksi |
| --- | --- | --- |
| **PixiJS 8** (önerilen) | WebGL hızı, sprite sheet ve Spine desteği, filtreler (parlama, renk), derleme adımı gerekmez | ~256 KB gzip, sadece savaş ekranında yüklenir |
| Saf Canvas 2D | Bağımlılık yok | Parçacık, filtre, sprite sheet, dokunma hepsini biz yazarız |
| Phaser 3/4 | Tam oyun motoru (sahne, fizik, ses) | Bizim oyuna fazla; DOM soru arayüzüyle birleştirmesi zor, daha büyük |
| Mevcut DOM/CSS | Hiç değişiklik yok | "Oyun" hissi tavanda |

Kural: **sahne tuvalde, metin DOM'da.** Soru, şıklar, can ve süre göstergeleri DOM'da kalır (okunurluk, erişilebilirlik,
Türkçe yazı keskinliği). Tuval yalnız arka plan, karakterler, efektler ve kamerayı çizer. Sunucu otoriter yapısı değişmez:
sahne yalnızca sunucudan gelen `damage`, `hp`, `impact` olaylarını oynatır.

## Prototipte ne var
- 6 katman: arka plan, uzak sis, karakterler, efekt, yakın sis, kar, vinyet; yavaş kamera hareketi.
- Bekleme animasyonu (nefes, süzülme), gölgeler, düşman aurası.
- Doğru cevap: kahraman geri çekilip ileri atılır, ok fırlar, iz bırakır; isabette **donma anı (hit-stop)**, ekran sarsıntısı,
  beyaz parlama, buz kırıntıları, pençe izi, uçan hasar sayısı.
- 3 doğru üst üste: altın renkli "SINIF GÜCÜ" saldırısı (×1,5 hasar).
- Yanlış ya da süre biterse: düşman hamle yapar, kırmızı flaş, kahraman geri savrulur, kalp gider.
- Düşman ölünce parçalanma ve kaybolma. Telefon dikey, yatay ve masaüstü yerleşimi; klavye 1–4 / A–D; `prefers-reduced-motion`.

Bilerek yapılmayanlar: gerçek maç akışına bağlantı, ses, kare kare (frame) animasyon. Karakterler hâlâ tek parça resim,
hareket "kukla" tarzında (kaydırma, ölçek, renk). Gerçek yürüme/saldırı kareleri için yeni çizim gerekir.

## Çizim (asset) yolu
1. **Kısa vade, mevcut SVG'ler:** SVG'ler parça parça (`e-arm-l`, `e-tail`, `h-weapon` …) ayrılıp her parça ayrı doku olur;
   PixiJS'te iskelet gibi döndürülür (kol sallama, kuyruk, silah çekme). Ek maliyet yok, tarz aynı kalır.
2. **Orta vade, sprite sheet:** Her karakter için 4 hareket × 6–8 kare (bekle, saldır, hasar al, düş), 256–512 px,
   tek WebP atlas + JSON. Kaynak: daha önce kullanılan görsel üretimiyle tutarlı stil, ya da bir çizerle iş.
3. **İsteğe bağlı, Spine/DragonBones iskelet animasyonu:** En akıcı sonuç, ama Spine çalışma zamanı lisanslıdır; DragonBones ücretsiz.
4. Hazır paketler (Kenney vb. CC0) yalnız efekt dokuları ve ikonlar için; karakterler Oyunbilgi'ye özgü kalmalı.
   Her yeni dosyanın kaynağı `KAYNAK.md`'ye yazılır.

## Hangi ekran önce
1. **Macera savaşı** (bu prototip): en çok oynanan, tek oyunculu, sunucu olayları zaten hazır (`ArenaCampaign.enemy`).
2. **Boss Rush:** aynı sahne motoru, büyük boss sprite'ı, faz geçişleri ve uyarı (telegraph) animasyonları.
3. **Macera haritası:** harita üzerinde yürüyen kahraman, açılan yol animasyonu, diyar kapısı geçişi.
4. **Düello / VS girişi:** iki portrenin çarpıştığı giriş sahnesi; maç içinde rakibin hamlesi küçük sahnede.
5. **Hazine sandığı açılışı ve Kahramanım:** sandık sallanma/açılma, kahramanın sahnede dönmesi.
Klasik/Günlük 10 soru en sona: orada okunurluk önceliklidir, sahne yalnız arka planda kalabilir.

## Yol haritası (tahmini)
| Adım | İş | Süre |
| --- | --- | --- |
| 1 | Prototip onayı, sanat stili kararı | 1 gün |
| 2 | Sahne motorunu modül yap (`public/scene/`), macera savaşına bağla, eski DOM sahnesi yedek kalsın | 2–3 gün |
| 3 | SVG'leri parçalara ayır, 6 düşman + 5 kahraman için kukla animasyonları | 3–4 gün |
| 4 | Boss Rush'ı aynı motora taşı (3 boss, fazlar, uyarılar) | 3 gün |
| 5 | Ses efektleri (mevcut `sfx.js` ile), grafik ayarı (düşük/orta/yüksek → parçacık sayısı, çözünürlük) | 2 gün |
| 6 | Harita sahnesi ve sandık açılışı | 3–4 gün |
| 7 | Sprite sheet çizimleri geldikçe kuklaları kare animasyonla değiştir | çizime bağlı |

## Mobil ve performans
- Çözünürlük en fazla 2×, telefonda küçük arka plan, parçacık sayısı ekrana ve grafik ayarına göre.
- WebGL açılamazsa mevcut DOM sahnesi gösterilir (bağlantı adımında eklenecek).
- PixiJS sadece savaş açılınca yüklenir; lobi etkilenmez.
- Ölçüm: bu ortamda yalnızca yazılım GPU'su (SwiftShader) vardı, orada 15–20 FPS ölçüldü. Gerçek telefonda ölçüm yapılmadı;
  adım 2'de orta seviye bir Android'de 60 FPS hedefi doğrulanmalı.
