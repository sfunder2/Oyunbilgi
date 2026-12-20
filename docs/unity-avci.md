# Gölge Avcısı · Unity denemesi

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
