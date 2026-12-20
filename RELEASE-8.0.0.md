# Oyunbilgi Arena 8.0.0

[Oyuna gir](https://oyun.oyunradari.com/)

- Ana menüde **3D kahraman** ile görünümü değiştir. Oklarla döndür, **Vuruş** ile saldırıyı dene. Seçim bu tarayıcıda saklanır.
- Beş sınıfın zırhlı modelleri tek bir 17 kemikli iskelet kullanır. Klasik, Sprint, Maraton ve Boss Rush sahnelerinde karakter cevaplarına tepki verir. Görsel ve sesli soruların önü açık kalır.
- **Kahramanım → Hazine** bölümüne Ay Muhafızı, Güneş Hükümdarı, Yıldız Asası ve Fırtına Çekici eklendi. Ekipmanlar yalnızca görünümü değiştirir.
- Zafer ve mağlubiyet için farklı salonlar, kamera hareketleri ve karakter pozları var. Sonuç düğmeleri animasyon boyunca kullanılabilir.
- Ayarlardan atmosferi açarak oyun temposuna göre değişen müziği ve dört sonuç melodisini dinle. Medya sorularında arka plan müziği durur.

## Uyumluluk ve kaynaklar

3D görünüm WebGL 2 gerektirir. Açılışta çizim görünümü kullanılır. Düşük grafik düzeyinde veya azaltılmış hareket tercihinde model sabit pozlarla gösterilir. Fetih haritası, düello, macera ve Battle Royale kendi oyun görsellerini kullanır.

Modeller ve animasyonlar proje için kodla oluşturuldu. Three.js lisansı public/vendor/THREE-LICENSE.txt dosyasındadır. Salon görselleri bu proje için OpenAI ImageGen ile üretilip WebP olarak sıkıştırıldı. Özgün müzik Web Audio ile çalışır.
