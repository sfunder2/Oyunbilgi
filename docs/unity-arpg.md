# Gölge Avcısı 2.0 — izometrik ARPG, ilk oynanış dilimi

> Bu belge PR #78 yayımlanmış sürümünü anlatır. Yeni kaynak ve bağımsız Gece Hücumu derlemesi için [unity-horde.md](unity-horde.md) kılavuzuna bakın.
**Durum:** kaynak kodu denemesi. Unity Editor ile C# derlemesi, gerçek WebGL
ve cihaz testi henüz zorunlu. Eski canlı sürüm ve WebGL dosyaları korunur;
yeni deneme bağımsız olarak `/avci-arpg.html` adresini kullanır. Binary yoksa
sayfa bunu açıkça bildirir ve eski oyuna bağlantı sunar.

## İlk görev: Lanetli Mezarlık

Üç karşılaşma (3, 4 ve 5 düşman), son karşılaşmada güçlendirilmiş iskelet
Muhafızı; her karşılaşmada bir mühür, üç mühürde zafer. Kaybedilirse yeniden
başlatılabilir. Bu ilk dilim, tam RPG değildir: yeni karakter/boss modelleri,
envanter, eşya düşürme ve yetenek ağacı sonraki aşamalardır.

- Sabit 45° izometrik yön, ortografik kamera, ekran-yönlü yürüyüş.
- Sol başparmak joystick; sağ başparmak saldırı (basılı tutma), takla,
  Bilgi Vuruşu, iksir. PC WASD/oklar ve önceki klavye kısayolları.
- Hedef seçimi, sınırlı hedefe yaklaşma, üç vuruşluk kombo, vuruş anına
  senkron hasar, hasar sayıları, temas sesi, kısa hitstop, hedef halkası
  ve düşman saldırı uyarısı. Hareket azaltma tercihi kamera sarsıntısını kapatır.
- Bilgi Vuruşu ve XP ödülü önceki sunucu doğrulamasını kullanır.
- Dokunma iptali, sayfa/sekme odağı kaybı, soru, duraklatma, zafer ve yenilgi
  durumlarında giriş sıfırlanır. HTML ile Unity protokolü `isometric-arpg-1`.

## Mac mini: gerçek derleme

Mevcut Unity 6000.7.1f1 ve URP projesini, bu dalın yerel paketine bağla.
Mevcut `public/unity/avci/` klasörünü **değiştirme**.

```sh
Unity -batchmode -quit -projectPath ~/UnityProjects/AvciUnity \
  -buildTarget WebGL \
  -executeMethod Oyunbilgi.Avci.Editor.AvciBuild.CommandLine -logFile -
```

Varsayılan çıktı `public/unity/avci-arpg/Build/`. Loader, framework,
wasm ve data dosyalarının yeni `avci-arpg` adını taşıdığını kontrol et.
Derleme başarılıysa, bağımsız yerel test ortamında:

```sh
npm ci
npm test
npm start
```

`http://localhost:3000/avci-arpg.html` adresinde dene. WebGL aktarımları
Brotli ile mevcut sunucu tarafından servis edilir.
`npm run test:arpg-shell` sadece sahte Unity köprüsü ile HTML/dokunma
testidir (Chromium ve gerekirse `ARENA_CHROMIUM` gerekir); Unity oynanış
doğrulaması değildir.

## PR birleştirilmeden önce

- [ ] Unity Editor ve WebGL derlemesi hatasız; eksik/pembe materyal yok.
- [ ] Masaüstü ve gerçek Android/iOS: joystick ile devamlı hareket ederken
  saldırı/takla; parmak kaldırma, sekme değişikliği ve duraklatma sonrası
  kendiliğinden hareket ya da saldırı yok. Dikey ve yatay ekran.
- [ ] Hedefe yaklaşma ve kombo doğru zamanda hasar verir, duvar/saha sınırları
  aşılmaz; düşman uyarıları net; kamera ve HUD savaş alanını kapatmaz.
- [ ] Üç mühür, Muhafız, zafer, yenilgi ve yeniden başlatma; üç dalga dışında
  kendiliğinden sonsuz düşman çıkmaz; Bilgi Vuruşu ve sunucu XP'si doğrulanır.
- [ ] Gerçek tarayıcı ekran görüntüleri ve cihaz FPS/bellek/yükleme ölçümleri.
  Hedef orta sınıf telefonda 30 FPS, güçlü cihazda 60 FPS; ölçülmüş sonuç değil.
- [ ] Yeni WebGL dosyalarını ekle, tüm testleri ve CI'ı yeniden çalıştır;
  ancak görsel ve işlevsel doğrulama sonrası birleştir. Yeni sürümü lobide açma
  ayrı bir yayın kararıdır.

## Devam sırası

1. Cihaz üzerinde vuruş hissi, kamera, hareket ve düşman okunabilirliğini ayarla.
2. Görsel sanat: özgün yüksek kaliteli karakter ve Muhafız, çevre seti,
   daha iyi efekt ve animasyon; önceki PBR varlıklarını gerçek sahnede doğrula.
3. Ödül ve ilerleme: sunucu onaylı görev/ganimet, ekipman, yetenek ağacı,
   yeni bölgeler. İlk görev sağlamlaşmadan kapsamı büyütme.
