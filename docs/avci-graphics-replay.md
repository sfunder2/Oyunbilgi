# Gölge Avcısı — WebGL netliği ve yeniden oynama hedefi

## Değişiklikler
- Yalnızca Forge sayfasında (eski ARPG ve Horde değişmez): otomatik, performans, dengeli, yüksek, ultra çözünürlük seçimi. Ayar bu cihazda saklanır; duraklatma menüsünde koşuyu yeniden başlatmadan değiştirilir.
- CSS tuval boyutu aynı; Unity WebGL'in `matchWebGLToCanvasSize:false` ayarıyla piksel boyutu yönetilir. [Unity belgesi](https://docs.unity3d.com/6000.0/Documentation/Manual/webgl-canvas-size.html). Yerel DPI, 4096 piksel kenar sınırı ve kaliteye özel toplam piksel bütçesi uygulanır. Otomatik ayar, dengeli başlar ve yalnızca aktif koşuda tarayıcı kare temposunun art arda düşük/yüksek örneklerine göre bir kademe değişir; ultra otomatik açılmaz.
- Menü, mevcut WebGL bağlamı bildiriyorsa drawing buffer çözünürlüğünü, aksi halde canvas hedefini gösterir. requestAnimationFrame örneklerinden tarayıcı kare/sn hesaplanır. Bu **Unity motoru FPS ölçümü değildir**; gerçek motor FPS, GPU yükü ve görsel karşılaştırma yeni Unity telemetrisi ile doğrulanmalıdır.
- Seviye kartında mevcut/sonraki kademe ve üst sınır yazılır; Unity'nin gönderdiği seçenek sırası ve tek seçim onayı değişmez.
- Kişisel hedef: ilk zafer, ardından aynı sınıf/bölgedeki cihaz rekorunu aşmak. Koşu sonucu gerçek `bitti` olayından gelir. Yerel rekor sunucu XP, ganimet, sıralama veya kalıcı ekipmana etki etmez.

## Doğrulama
- `node --test test/avci-graphics.test.js test/avci-replay.test.js`: 6/6 geçti.
- `node --check public/avci-arpg/arpg.mjs`: geçti.
- Tarayıcı testi: `ARENA_CHROMIUM=/path/to/chromium node test/browser/avci-graphics-smoke.cjs`. Masaüstü, telefon dikey/yatay, ayar kalıcılığı, kalite değişimi, kart sırası ve kişisel hedef; Unity köprüsü taklittir. İsteğe bağlı AVCI_SHOTS ekran görüntüleri. Bu ortamda Chromium wrapper var ama binary bulunamadığından başlatılamadı.
- Tam depo klonu TLS sertifika zinciri hatası verdi; npm ci offline cache eksikliği nedeniyle çalışmadı. Tam npm test, gerçek Unity WebGL derlemesi, görüntü ölçümü ve telefon testi yapılmadı. PR bu kontroller tamamlanana kadar taslak tutulmalı.
- Sonraki aşama: Unity çalışma süresi FPS telemetrisi, mobil/masaüstü gerçek WebGL profil ölçümü, farklı çözünürlükte görüntü karşılaştırması, ışık/gölge/doku/animasyon iyileştirmeleri ve Unity doğrulamalı yetenek sinerjileri. Bu PR yeni Unity binary, doku veya gölge üretmez.
