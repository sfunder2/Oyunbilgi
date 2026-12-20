# Gölge Avcısı · Unity denemesi

> Bu belge eski yayımlanmış Unity sürümünü anlatır. Güncel kaynak paketinin bağımsız ARPG derleme hedefi için [yeni kılavuza](unity-arpg.md) bakın.
Avcı 3D modunun Unity 6 (URP) ile yapılmış savaş denemesi. Sayfa: `/avci-unity.html`.
Klasik Three.js sürümü (`/avci.html`) olduğu gibi kalır; Unity derlemesi yoksa sayfa oraya yönlendirir.

## Ne var

- **Oyun:** Albastı'nın Mezarlığı. Avcı kamp ateşinin çevresinde mezarlardan çıkan iskelet dalgalarıyla savaşır.
  Üçlü bıçak kombosu, takla, iksir, her üç dalgada bir iskelet savaşçı. Odak dolunca **Bilgi Vuruşu** bir soru açar,
  doğru cevap çevredeki iskeletlere büyük hasar verir (hızlı cevap daha çok).
- **Grafik:** URP, ACES ton eşleme, bloom, renk ayarı, vinyet, yumuşak gölgeler, kamp ateşi ışığı ve parçacıkları,
  sis ve gökyüzü. Telefonda gölgeler kapanır, çözünürlük %80'e iner.
- **Modeller:** KayKit Adventurers (Rogue Hooded) ve KayKit Skeletons (Minion, Warrior), CC0, Kay Lousberg.
  Kullanılmayan animasyonlar ve silahlar çıkarıldı: `public/avci/models/`. Lisanslar aynı klasörde.
- **Sunucu:** Unity soru sormaz, yalnızca sayfaya "soru aç" der. Soru `/api/avci/soru`, cevap kontrolü `/api/avci/cevap`
  ile sunucuda kalır; doğru cevap istemciye önceden gitmez, XP yalnızca sunucu doğruladıktan sonra verilir.
- **Sayfa:** HUD, soru penceresi, sesler (Web Audio), durdurma ve dokunmatik düğmeler HTML'dedir (`public/avci-unity/`).

## Dosyalar

| Yol | Ne |
| --- | --- |
| `unity/com.oyunbilgi.avci/` | Unity paketi: oyun kodu (Runtime), sahne kurulumu ve derleme (Editor), sayfa köprüsü (jslib) |
| `public/avci-unity.html`, `public/avci-unity/` | Yükleyici sayfa, HUD ve soru penceresi |
| `public/unity/avci/Build/` | Unity WebGL derlemesi (Brotli). Unity'den çıkar, depoya eklenir |
| `public/avci/models/` | glTF modeller (Unity ve Three.js ortak kullanabilir) |
| `src/app.js` | `/unity/` altındaki `.br`/`.gz` dosyalarını `Content-Encoding` ile sunar |

## Mac mini'de derleme

1. Unity 6 LTS'yi **Web Build Support** modülüyle kur, Unity hesabıyla giriş yap (Personal lisans).
2. Unity Hub > New project > **Universal 3D** (6000.7'de `urp-blank`) şablonu ile depo dışında bir proje aç (ör. `~/UnityProjects/AvciUnity`).
   Komut satırından: `Unity -batchmode -quit -createProject ~/UnityProjects/AvciUnity -cloneFromTemplate <com.unity.template.universal*.tgz>`
3. Package Manager > **+** > *Add package from disk…* > depodaki `unity/com.oyunbilgi.avci/package.json`.
   Ya da projenin `Packages/manifest.json` dosyasına: `"com.oyunbilgi.avci": "file:/<depo>/unity/com.oyunbilgi.avci"`.
4. Menü **Oyunbilgi > Avcı sahnesini kur**, sonra **Oyunbilgi > WebGL derle**. Çıktı doğrudan
   `<depo>/public/unity/avci/Build/` klasörüne yazılır.
   Komut satırından tek adım:
   `Unity -batchmode -quit -projectPath ~/UnityProjects/AvciUnity -buildTarget WebGL -executeMethod Oyunbilgi.Avci.Editor.AvciBuild.CommandLine -logFile -`
5. `npm start` ile siteyi aç, `http://localhost:3000/avci-unity.html` adresinde dene.

Editörde Play'e basınca modeller depodaki `public/avci/models/` klasöründen yüklenir; sorular editörde otomatik doğru sayılır.

## Bilinen sınırlar

- İlk açılış indirmesi klasik sürümden büyüktür. Unity 6000.7.1f1 derlemesi Brotli ile 9,1 MB (wasm 7,3 MB, data 2,1 MB) + modeller (~2,5 MB gzip). Mac mini'de yerel açılış ~15 sn. Derleme süresi: ilk 231 sn, sonraki 104 sn.
- iOS Safari'de bellek sınırı nedeniyle düşük kalite kullanılır; gerçek cihazda test edilmeli.
- Bu deneme tek sahne. Köy, görevler ve Albastı boss'u klasik sürümde.

## Mezarlık görsel yükseltmesi · kaynak aşaması (PR #75 sonrası)

Bu değişiklik yalnızca Unity kaynak paketini ve özgün sanat varlıklarını geliştirir. Depodaki
önceki WebGL derlemesi, Unity 6000.7.1f1 ile aşağıdaki doğrulama yapılana kadar **bilerek**
değiştirilmemiştir. Bu nedenle kod birleşmeden veya yeni derleme yayınlanmadan canlı oyunda
yeni sahne görülmez.

- `Art/`: zemin, taş ve ağaç kabuğu için 512×512 albedo + normal map (6 PNG). Özgün,
  deterministik olarak `scripts/generate-avci-textures.py` ile üretildi; dış görsel kaynak yok.
  Üreticiyi yeniden çalıştırmak isteğe bağlıdır: Python 3 + NumPy + Pillow gerekir.
  Unity normal haritalarını NormalMap ve lineer olarak içe aktarır; `AvciBuild.Setup`
  materyal varlıklarını sahneye bağlar ve eksik/yanlış içe aktarılan dosyada açık hata verir.
- `CemeteryScenery.cs`: özgün sivri ve yuvarlak mezar taşları, kabartmalar, kırık taş
  kemer/geçit, harabe duvarları, değişken orman silueti, eğri gövdeler ve döşeme taşları.
  Kemer, yüksek çevre objeleri ve kayalar hareket sınırının dışındadır. 12 iskelet çıkış
  konumu ve oyun kuralları değişmez; yeni çarpıştırıcı yoktur.
- Sabit çevre mesh'leri materyale ve 16 m'lik hücreye göre birleştirilir; 60.000 tepe sınırı
  ile 16-bit indeksler korunur. Düşük cihazlarda daha az ağaç/kaya, çevre gölgeleri kapalı
  ve önceki %80 render ölçeği korunur. Gerçek FPS, bellek ve indirme maliyeti henüz ölçülmedi.
- PR #75 dokunmatik input ve klasik WebAssembly hedefi değiştirilmedi.

### Yayın öncesi kontrol (Mac mini)

1. Bu özellik dalında Unity 6000.7.1f1 ile eski sahneyi yeniden üret:
   `Oyunbilgi > Avcı sahnesini kur`. Console'da hata/pembe materyal olmadığını doğrula.
2. Editör Play ve WebGL sahnesinden aynı bakış açısında ekran görüntüsü al (kamp, mezarlar,
   geçit, ağaç gövdeleri). Taş/zemin normal haritaları ve ışıkların okunabilirliğini kontrol et;
   kamera yaklaşınca taşların görünmez olmaması, tüm 12 iskelet çıkış noktasının oynanabilir olması gerekir.
3. Üretim dosyalarını değiştirmeden deneme derlemesini ayrı bir dizine çıkar:
   `Unity -batchmode -quit -projectPath ~/UnityProjects/AvciUnity -buildTarget WebGL -executeMethod Oyunbilgi.Avci.Editor.AvciBuild.CommandLine -avciOut /tmp/avci-visual-check -logFile -`.
   Çıkan Build dosyalarını ayrı yerel test kopyasında kullan, geçerli binary sürümü koru.
4. Masaüstü Chrome ve gerçek Android/iOS cihazlarda yürüyüş, kamera dönüşü, art arda 12
   dokunmatik saldırı, takla, iksir, Bilgi Vuruşu, soru ve XP, iki dalga ve yeniden başlatmayı dene.
   PR #75'teki SuspendError ve fare kilidi çökmesi geri gelmemeli; mobil FPS/bellek/ilk yükleme
   süresini eski sürümle karşılaştır. Hedef: orta sınıfta stabil 30 FPS, güçlü cihazlarda 60 FPS
   (ölçüm sonucu değildir). Konsolda shader, import veya mesh hatası bulunmamalı.
5. Ancak görsel ve işlevsel kontroller başarılıysa aynı daldaki güncel WebGL build dosyalarını
   ekle, `npm test` ve CI kontrollerini çalıştır; ondan sonra PR birleştirmeye hazırdır.
