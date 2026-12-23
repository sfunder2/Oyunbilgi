# Arena 9.2.0 / Şafağın Yemini — Unity geliştirici devri

**Yayın durumu:** 9.2.0 sürüm adayı; mevcut 9.1.0 canlıda korunur.
Bu dalda Unity kaynak kodu, üç yeni versiyonlu GLB, ganimet arayüzü ve
testler hazırlanır. Eski WebGL ikilileri derlenmiş 9.2.0 sayılmaz.
Yeni motoru hazırlayacak geliştirici aynı taslak PR dalından devam eder.

## Kapsam
- Mevcut özgün rig üzerinde sınıfa özgü geometri, PBR dokuları, görünür
  efsanevi silah/zırh/tılsım ve yeni animasyonlar. Bunlar mevcut özgün
  modellerin revizyonudur; satın alınmış veya sıfırdan AAA karakter paketi değildir.
- Saldırı animasyonunun kısa ve yerel darbe duraksaması; ağır geri tepme,
  kamera etkisi, zemin halkası; hareket ve oyun zamanını dondurmaz.
- 42/87/126. saniyeden itibaren üç şampiyon; üç efsanevi ekipman.
  Ekipman takılınca model ve gerçek koşu istatistikleri değişir.
- Mezarlık son boss'u iki faz, üç telegraf deseni; donmuş orman mevcut
  boss'u korunur. Şampiyonlar oyun sonu koşulunu tetiklemez.
- Eski sınıflar, bölgeler, normal/nadir/epik ekipman ve kayıtlar korunur.
- Bunlar hesap ödülü veya kalıcı envanter değişikliği değildir.

## Unity Editor ile tamamlanacaklar
1. PR dalını güncelle; Unity 6000.7.1f1 ve WebGL Build Support bulunan
   mevcut URP projesini aç. Paket `unity/com.oyunbilgi.avci` yerel
   bağımlılık olarak bu depoya işaret etmeli. Eski bağımlılık sürümlerini
   ve mevcut sahne ayarlarını koru.
2. Önce Editor konsolunda C# derlemesini ve Oyunbilgi CombatChecks.Run
   kontrollerini doğrula. Derleme hatalarını gerçek kaynakta düzelt.
3. Unity'yi batchmode ile çalıştır (Unity ve Unity proje yollarını kendi
   makinen için değiştir):
   ```sh
   Unity -batchmode -quit -projectPath "<Unity-proje-yolu>" -buildTarget WebGL -executeMethod Oyunbilgi.Avci.Editor.AvciBuild.CommandLine -avciOut "<depo>/public/unity/avci-forge" -logFile "<Unity-log-yolu>"
   ```
   Komut Setup, CombatChecks ve WebGL Build aşamalarını çalıştırır.
   Başka Unity oyunlarının klasörleri değişmemelidir. Başarılı gerçek
   build sonunda Build/forge-revision.json oluşturulur; elle üretme.
4. Web/Node kontrolleri:
   ```sh
   npm ci
   npm test
   npx playwright-core install --with-deps chromium
   AVCI_REQUIRE_92=1 AVCI_REAL_SHOTS=avci-real-screenshots npm run test:avci-release
   npm run test:arpg-shell
   npm run test:browser
   ```
   PowerShell'de ortam değişkenlerini `$env:AVCI_REQUIRE_92="1"` ve
   `$env:AVCI_REAL_SHOTS="avci-real-screenshots"` olarak ata.
   Gerçek tarayıcı testi engine handshake `combat-revision=9.2` ve yeni
   GLB isteklerini doğrular; sahte köprü veya eski ikili kullanma.
5. Gerçek Unity ve mümkünse Android/iOS cihazda üç sınıf, iki bölge,
   şampiyon dalgaları, üç eşya, görünür ekipman, boss iki faz ve vuruş
   hissini oyna. Mobilde joystick, hareket, performans, dokunmatik hasar,
   duraklat/yeniden başlat, kalite değişimi, ekran oranlarını kontrol et.
   30 FPS düşük / 60 FPS yüksek hedefleri cihaz ölçümü hedefidir;
   ölçülmeden gerçekleşti denmemeli. Kayıtları ve ekran görüntülerini ekle.
6. Yeni gerçek WebGL Brotli dosyalarını ve üretilen marker dosyasını
   aynı PR dalına commit/push et. PR'ı gerekli CI geçmeden ve kullanıcı
   yayın kararı vermeden birleştirme. Birleşim sonrası yayın iş akışı
   v9.2.0 etiketini üretir; canlı /api/version ayrı doğrulanır.

## Testlerin kapsamı
Node testleri GLB yapısı, gerçek animasyon verisi, mesh/dosya bütçesi,
ekipman arayüzü ve kaynak sözleşmelerini doğrular. Tarayıcı kabuk testleri
Unity mesajlarını taklit eder. Bunların hiçbiri C# compile, Unity oynanış
veya fiziksel telefon FPS testi yerine geçmez.

## Yerel doğrulama — 23 Aralık 2026
- npm ci başarılı; npm test 225/225 geçti, 0 başarısız, 0 atlanan.
- Grafik profili ve seviye ödülü kabuğu masaüstü, dikey ve yatay mobil
  emülasyonda geçti; yeni efsanevi kartın kabul/ret akışı da geçti.
- Üç model gerçek Blender 4.3.2 derlemesidir, atlas gerçek model render'ıdır:
  suikastçı 1.90 MB / 28.188 üçgen / 12 klip, savaşçı 1.96 MB /
  26.707 üçgen / 15 klip, büyücü 1.86 MB / 28.056 üçgen / 14 klip
  (tüm alternatif ekipmanlar dahil). Kemik/soket, normalize animasyon
  kuaternionları, dosya bütçeleri ve eski klipler Node testinde doğrulandı.
- 26 C# dosyası AST sözdizimi taramasında hata yok. Bu C# compile değildir.
- Eski gerçek Unity 9.1 WebGL motoruyla yalnızca yeni model uyumluluğu
  ön izlemesi (`AVCI_PREVIEW_92_ART=1 AVCI_REAL_PROFILE=desktop`):
  suikastçı, mezarlık, gerçek GLB HTTP isteği, klavye, duraklat/devam,
  960×600 → 1440×900 çizim tamponu, 0 JavaScript sayfa hatası. Bu sonuç
  9.2 motoru veya mobil donanım doğrulaması değildir.
- Gerçek Unity 9.2 derlemesi, C# Editor kontrolleri, tüm yeni mekaniklerin
  oynanması ve fiziksel mobil cihaz FPS ölçümü henüz yapılmadı. 9.1 ikilileri
  yerine 9.2 ikilileri gelmedikçe gerçek sürüm CI kontrolü bilinçli olarak
  başarısız olacaktır. Taslak PR canlıya alınmamalıdır.

## Gerçek derleme doğrulaması — 23-24 Aralık 2026 (macOS, Unity 6000.7.1f1)
- `AvciBuild.CommandLine` ile Setup, CombatChecks ve WebGL derlemesi başarılı; C# hatası yok.
- npm test 225/225; `AVCI_REQUIRE_92=1 npm run test:avci-release`, `test:arpg-shell` ve `test:browser` geçti.
- Çeviklik: ortak hareket çarpanı 1,12; atılma 19 m/sn ve 0,20 sn; koşu animasyonu hızlandırıldı.
- Kamera: eğim 58° → 52°, yatay kadraj 7,6 → 6,4, hareket yönüne küçük öncü pay.
- Mobil: sol yarıda yüzen joystick. Boss canı görünürken koşu hedefi etiketi gizlenir.
- Otomatik oynatılan tam koşular (gerçek motor, gerçek girdi): savaşçı ve büyücü mezarlıkta,
  suikastçı ve savaşçı donmuş ormanda (mobil emülasyon) boss'u iki fazıyla yendi.
- Telefon kare hızı ölçülmedi. Bu Mac'in GPU'sunda tarayıcı 61 kare/sn gösterdi; fiziksel cihaz testi açık.
