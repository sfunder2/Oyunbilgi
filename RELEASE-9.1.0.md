# Oyunbilgi Arena 9.1.0 — Gölge Avcısı: Gece Hücumu

[İzometrik 3D ARPG'ye gir](https://oyun.oyunradari.com/avci-forge.html)

## Bu sürümde

- PR #90 dahil: otomatik, performans, dengeli, yüksek ve ultra WebGL çıktı
  çözünürlüğü ayarları; cihazda saklanan kalite tercihi; kademe gösteren seviye
  ödülleri; sınıf/bölge bazında kişisel yeniden oynama hedefi.
- Savaşçı, Suikastçı ve Büyücü için oyundaki gerçek özgün GLB modellerinden
  render edilen sınıf portreleri. Karakter seçimi, grafik ayarları ve başlangıç
  düğmesi küçük ekranlarda daha kolay erişilir.
- Koşu boyunca Unity'nin onayladığı yeteneklerin ve elementlerin kademeleri
  duraklatma ve sonuç ekranlarında görülebilir. Birlikte işe yarayan mevcut
  yetenekler için öneriler; yeni hasar çarpanı, sunucu ödülü veya kalıcı güç yok.
- Ana menüdeki 3D RPG düğmesi izometrik Forge sürümünü açar. Klasik açık dünya
  ve önceki Unity sürümleri erişilebilir kalır.
- Mevcut Unity 6000.7.1f1 WebGL derlemesinin (#89) oyun kodu ve ikili dosyaları
  değiştirilmedi. Yeni renderer seçeneği çıktı tamponunu değiştirir, Unity
  iç render ölçeğini, dokuları, ışık/gölgeleri veya motor FPS'sini ölçmez.

## Uyumluluk

Mevcut kayıtlar, kalıcı çanta, yetenek ağacı, soru/cevap ve sunucu XP kuralları
değişmez. Grafik ayarı ve kişisel rekorlar cihaz yerelidir. Gerçek oyun testi
masaüstü Chromium ve dokunmatik emülasyonda yapılmalıdır; emülasyon fiziksel
telefon performans kanıtı değildir. Yeni Unity grafikleri ve oyun-mekanik
sinerjileri için ayrıca Unity derlemesi gerekir.

Teknik doğrulama: [docs/avci-release-9.1.md](docs/avci-release-9.1.md).
