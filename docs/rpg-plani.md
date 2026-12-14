# Oyunbilgi'yi gezilebilir 2D RPG'ye çevirme planı

Durum: Aralık 2026. Prototip: `/rpg.html` (`public/rpg/`). Mevcut oyuna dokunulmadı.

## Fikir: "bilgi kılıçtan güçlüdür"
Yukarıdan görünümlü bir dünyada yürürsün, kişilerle konuşursun, düşmanla karşılaşınca sıra tabanlı savaş açılır.
Oyunbilgi'yi türdeki benzerlerinden ayıran şey: **her savaş hamlesi bir bilgi sorusudur.**

| Menü | Ne yapar | Soru bağlantısı |
| --- | --- | --- |
| **BİL** | Saldırır | Doğru cevap hasar verir, hızlı cevap daha çok hasar verir. Yanlışta düşman güçlenir. |
| **KONUŞ** | Barış yolu | "Öğret": düşmanla birlikte soru çözersin, doğruysa BARIŞ çubuğu dolar. Diğer seçenekler hikâyeye bağlı (ör. NPC'den alınan kitap). |
| **ÇANTA** | Eşya | Çay, simit gibi can yenileyen eşyalar (altınla dükkândan). |
| **AFFET** | Savaşı barışla bitirir | BARIŞ çubuğu dolunca açılır. Daha az XP, ama dünya ve NPC'ler buna göre değişir. |

Düşmanın sırası bir **kaçınma mini oyunu**dur: kutunun içindeki yıldızı yön tuşlarıyla hareket ettirip düşen soru işaretlerinden
ve uçan sineklerden kaçarsın. Doğru cevap verdiysen bu sıra kısa ve kolay, yanlış verdiysen uzun ve hızlıdır.
Böylece bilgi hem saldırıyı hem de hayatta kalmayı belirler.

Dövüşmek ya da affetmek kalıcı bir bayrak (`flags.kurbaga = 'yenildi' | 'affedildi'`) bırakır; Baykuş'un sözleri,
haritada kurbağanın durup durmaması buna göre değişir. Hikâye bu bayraklarla dallanır.

## Oyunda şu an ne var (Hikâye modu, `/rpg.html`)
- **Hikâye: Unutuş Gölgesi.** Oyun tarihini silen bir gölge; Baykuş Bilge seni yola çıkarır. Üç Bilgi Taşı'nı toplayıp Gölge'nin salonuna girersin.
- **Dört bölge:** Kütüphane ve Bahçe, Retro Köyü (akşam ışığı, ateş böcekleri), Yankı Mağarası (karanlık, meşale ve kristal ışıkları), Unutuş Salonu.
  Kapılar, kilitli geçitler, bölge adı afişi ve kararma geçişleri.
- **Karakterler:** Baykuş Bilge, Muhtar Pikselbey, dükkâncı Nergis (çay ve simit satar), Ece (ipuçları), köyün kedisi; bekçiler Hafız Kurbağa,
  Kartuş Böceği, Pikselli Yarasa; boss Unutuş Gölgesi. Konuşmalar ilerlemeye göre değişir, konuşan kişinin portresi görünür.
- **Savaş:** BİL (doğru cevap hasar verir, hızlı cevap daha çok), KONUŞ (her düşmana özel 3 seçenek, biri soruyla barış), ÇANTA, AFFET.
  Düşman sırası 6 farklı kaçınma deseni: yağan soru işaretleri, uçan sinekler, uyarılı halka patlaması, seken kartuşlar, uyarılı lazerler, sarmal.
  Boss yarı canın altında iki deseni birleştirir. Yanlış cevap sonraki saldırıyı uzatır ve hızlandırır.
- **Üç son:** herkesi affedersen Barış, karışık seçimde Denge, Gölge'yi yenersen Sessiz son; ardından jenerik, Baykuş'un sözleri de buna göre değişir.
- **İlerleme:** XP ile seviye (her seviye +4 can), altın, çanta, kayıt yıldızları (`localStorage`). Giriş yapmış oyuncunun kahraman sınıfı rengi atkıya,
  sınıf bonusu (+%20 hasar) savaşa gelir.
- **Dokunmatik:** sanal joystick, A/B düğmeleri, haritada bir yere ya da kişiye dokununca oraya yürüyüp konuşma, ekranda parmak sürükleyerek yürüme,
  kaçınmada parmak sürükleyerek yıldızı taşıma, savaşta büyük dokunma hedefleri, titreşim. Telefon dikey ve yatay düzen.
- **Grafik:** koddan üretilen piksel sanat; 4 yön × 4 kare yürüme, döşeme türevleri, akan su, karanlık haritalarda gerçek zamanlı ışık,
  bölgeye göre parçacıklar ve renk tonu, her bölgeye özel savaş arka planı, karşılaşma geçişi, isabet parçacıkları.

Bilerek yapılmayanlar: sunucu bağlantısı (sorular yerel, ödül kaydedilmiyor), ses ve müzik, çizerden gelen gerçek piksel sanat.

## Mevcut yapıdan neyi yeniden kullanırız
- **Soru bankası** (`src/questions*.js`, 1.400+ soru, aynı `[soru, doğru, yanlış×3]` biçimi): düşman türüne göre kategori
  (ör. Retro bölgesinde Retro ve Klasikler soruları).
- **Hesap, XP, seviye, altın, kahraman sınıfı** (`src/hero.js`, `src/progress.js`, `src/shop.js`): RPG kahramanı aynı hesabın
  kahramanı olur. Altın aynı dükkânda harcanır, sınıf bonusları savaşta yetenek olur.
- **Macera diyarları ve aşamalar** (`src/campaign.js`): her diyar bir RPG bölgesi, her aşama bir oda/zindan katı, boss'lar bölüm sonu.
- **Sunucu otoriter savaş** (macera savaşındaki hasar hesabı): RPG savaşı da aynı kalıpla sunucuda.
- **PixiJS sahnesi** (`/sahne-2d.html`): bölüm sonu boss savaşlarında efektli büyük sahne olarak kalabilir.

## Teknik mimari
- **Motor:** prototipte bağımlılıksız Canvas 2D. Piksel sanat için yeterli ve en hafifi (tuval 320×240 sanal çözünürlük,
  tam sayı ölçek, yazılar gerçek çözünürlükte keskin). Efekt ihtiyacı büyürse aynı yapı PixiJS'e taşınabilir; Phaser gerekmez.
- **Haritalar:** el yazısı dizeler yerine **Tiled** editörü (ücretsiz) ile çizilip JSON olarak dışa aktarılır: katmanlar
  (zemin, duvar, süs, üst katman), çarpışma katmanı, kişi/kapı/tetik nesneleri.
- **Veri ile kod ayrı:** `rpg-data.js` gibi dosyalarda harita, NPC, konuşma, düşman; motor değişmeden içerik eklenir.
- **Sunucu (bir sonraki adım):**
  - `POST /api/rpg/battle/start` → sunucu savaşı açar, düşman ve ilk soruyu (doğru cevap olmadan) gönderir.
  - `POST /api/rpg/battle/act` → `{ action: 'bil'|'ogret'|..., choice }`; doğruluğu, hasarı, barışı, süreyi sunucu hesaplar.
  - Kaçınma sırası istemcide oynanır; alınan hasarın üst sınırını sunucu belirler (hile ile can kaybetmemek oyuncuyu ödüllendirmez).
  - `GET/POST /api/rpg/save` → konum, bayraklar, çanta; giriş yapmamış oyuncu için `localStorage` yedeği.
  - Ödüller (XP, altın) yalnız sunucudaki savaş sonucundan yazılır.

## Sanat yaklaşımı: piksel sanat
- 16×16 döşeme, karakterler 16×24 (ya da 24×32), 4 yön × 3–4 kare yürüme; düşmanlar 32–64 px, savaşta 3–4 kat büyütülür.
- Kısıtlı palet (ör. 24–32 renk) ile tüm oyun tutarlı görünür.
- Seçenekler: (a) Aseprite ile kendimiz / bir piksel sanatçıyla çizmek, (b) CC0 döşeme paketleriyle başlayıp karakterleri özel çizmek.
  Her dosyanın kaynağı `KAYNAK.md`'ye yazılır. Başka oyunların karakterleri, sanatı ya da müziği kullanılmaz.
- Türkçe karakterleri (ç ğ ı İ ö ş ü) destekleyen OFL lisanslı bir piksel yazı tipi seçilmeli.
- Müzik ve ses: chiptune tarzı özgün parçalar; diyalogda her karakterin kendine özgü "konuşma bip" sesi.

## Aşamalı yol haritası
| Aşama | İş | Tahmini süre |
| --- | --- | --- |
| 0 | Prototip (bu PR): bir oda, bir NPC, bir soru savaşı | yapıldı |
| 1 | Sunucu otoriter savaş + kayıt API'si, gerçek soru bankası, ödüllerin hesaba yazılması | 2–3 gün |
| 2 | Tiled harita yükleyici, oda geçişleri (kapılar), 3–4 oda, piksel yazı tipi, ses | 3–4 gün |
| 3 | İlk bölge "Retro Köyü": 5–6 NPC, 3 düşman türü (her biri farklı kaçınma deseni), 1 boss, dükkân | 1–2 hafta (sanata bağlı) |
| 4 | Sanat: gerçek piksel karakterler ve döşemeler, yürüme animasyonları | sanat yoluna bağlı |
| 5 | Diğer diyarlar (macera diyarlarıyla eşleşen bölgeler), hikâye dalları, barış/savaş sonları | sürekli |
| 6 | Ana menüye "Hikâye modu" girişi; mevcut modlar (Günlük, Düello, Klasik) olduğu gibi kalır | 1 gün |

## Karar bekleyenler
1. **Konum:** RPG yeni bir "Hikâye modu" olarak mı eklensin (önerilen), yoksa Macera modunun yerine mi geçsin?
2. **Sanat yolu:** CC0 paketle hızlı başlayıp karakterleri özel çizmek (önerilen) mi, baştan tamamen özel piksel sanat mı?
3. **Ana karakter:** oyuncunun mevcut kahraman sınıfı (Avcı vb.) mi olsun, yoksa hikâyeye özel tek bir kahraman mı?
