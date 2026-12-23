# Arena 9.1.0 / Forge — doğrulama ve yayın

Bu aday, ana dal 60047c5515 üzerine PR #90'ın 8e9cccba13 commit'ini
ve ek geliştirmeleri tek değişiklik zinciri olarak getirir. #90 ayrı olarak
birleştirilmeden yeni birleşik PR ana dala açılır. Ana dal birleştirme ve
yayın işlemi başarılı, gerekli kontroller geçtikten sonra yapılmalıdır.

## Gerçek çalışan arayüz

![Masaüstünde mezarlıkta suikastçı](art/forge-9.1-game.webp)
![Dikey telefon emülasyonunda sınıf seçimi](art/forge-9.1-mobile-classes.webp)
![Dikey telefon emülasyonunda donmuş orman](art/forge-9.1-mobile-game.webp)

Görseller çalışan yerel uygulamadan Playwright ile alınmış ekran
görüntüleridir; yalnızca WebP'ye dönüştürüldü. Portreler mevcut özgün
GLB sınıf modellerinin Blender render'larıdır
(`scripts/render-avci-portraits.py`); yeni karakter heykeli değil.
Mevcut PR #89 Unity 6000.7.1f1 WebGL ikilileri değişmeden kullanılır.

## Yeni özellikler
- #90'ın beş grafik profili, yükseltme kademeleri, kişisel rekor hedefi.
- Seçilen yeteneklere göre önerilen tamamlayıcı yetenekler ve koşu günlüğü.
  Günlüğe yalnızca Unity'nin ilgili seviyeye onay verdiği seçim eklenir;
  tekrar veya gecikmiş onay yok sayılır. Yeniden başlatma günlüğü sıfırlar.
  Bu öneriler yeni hasar çarpanı, kalıcı ödül veya sunucu yetkisi sağlamaz.
- Gerçek modele dayalı üç yeni portre, küçük ekranda erişilebilir başlangıç
  düğmesi ve ana salonun Forge girişini açması.
- Otomatik çözünürlük ölçümü oyun dururken örnek almaz, WebGL bağlamı
  kaybında oyuncuya yeniden yükleme seçeneği gösterir.

## Yerel test sonuçları (23 Aralık 2026)
- `npm ci`: tamamlandı.
- `npm test`: 219/219 başarılı, 0 başarısız, 0 atlanan test.
- Grafik ve oyun kabuğu tarayıcı testi: masaüstü, dikey ve yatay mobil
  boyutlarında kalite seçimi, saklanan tercih, yükseltme onayları,
  kişisel hedef ve kombinasyon önerileri kontrol edildi. Bu test Unity
  köprüsünü taklit eder.
- `npm run test:avci-real`: Chromium 148, SwiftShader; gerçek
  loader, data, wasm ve framework dosyaları HTTP ile yüklendi.
  Mezarlık/suikastçı: 960×600 → 1440×900 çıkış tamponu.
  Donmuş orman/savaşçı: 331×717 → 780×1688 çıkış tamponu.
  Klavye/dokunmatik giriş, duraklatma, donan sayaç, kalite değişimi ve
  devam etme geçti; iki profilde de sıfır JavaScript sayfa hatası.
- Yazılım GPU'su ve mobil emülasyon gerçek telefon donanımı testi değildir.
  Çıktı tamponu çözünürlüğü Unity'nin iç render ölçeği veya FPS ölçümü
  değildir. Yeni animasyonlar, aydınlatma, shader ve animasyonlu saldırılar
  sonraki gerçek Unity derlemesinde geliştirilmelidir.

## Yeniden çalıştırma
```sh
npm ci
npm test
npx playwright-core install --with-deps chromium
AVCI_REAL_SHOTS=avci-real-screenshots npm run test:avci-release
```
Mevcut bir Chromium kullanmak için `ARENA_CHROMIUM` ortam değişkeni verilebilir.
Yeni CI işi ekran görüntülerini çıktı olarak saklar. Ana dala birleşimden
sonra Publish Arena 9.1.0 iş akışı v9.1.0 GitHub sürümünü oluşturur.
Canlı sunucunun gerçekten güncellendiği `/api/version` ile ayrıca doğrulanır.
