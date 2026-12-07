# Arena 6.0 görselleri ve tarayıcı testi

`public/arena-6/` içindeki sahneler ve 30 portre Oyunbilgi için OpenAI ImageGen ile üretildi. Görseller Türkçe oyun arayüzüne arka plan, arazi veya portre olarak ayrı ayrı yerleştirildi. Harita bölgeleri, sağlık göstergeleri ve oyun metinleri uygulama tarafından çizilir.

| Varlık | Kullanım ve boyut |
| --- | --- |
| `hero*.webp` | Giriş ve lobi, 1800×1125 masaüstü ve 740×810 mobil |
| `boss.webp`, `boss-small.webp` | Alev Muhafızı şeffaf ön planı, 1440×900 ve 600×375 |
| `boss-frost*.webp`, `boss-shadow*.webp` | Kristal Ejderha ve Gölge Lordu şeffaf sprite’ları, 1440×900 ve 600×375 |
| `arena-frost*.webp`, `arena-shadow*.webp` | Buz ve gölge arenaları, 1200×730 ve 640×389 |
| `boss-cavern*.webp` | Boss Rush mağarası, 1200×730 ve 640×389 |
| `conquest.webp`, `royale.webp`, `hall.webp` | Harita, eleme arenası ve oyuncu vitrini, 1000×600 |
| `match-hall*.webp`, `match-results*.webp` | Bekleme odası, maç girişi ve sonuç sahneleri, 1440×810 ve 720×540 |
| `boss-pounce*.webp` | Alev Muhafızı saldırı pozu, 1120×700 ve 576×360 |
| `boss-fx-*.webp` | Çizgi roman tarzı oyuncu darbesi ve ejderha pençesi, şeffaf WebP |
| `boss-ice-shatter.webp` | Kristal Ejderha kalkanının kırılma efekti, 449×440, 103.552 bayt |
| `expedition-road*.webp` | Küllerden Şafağa görev günlüğü, 1439×810 ve 900×507, 142.650 ve 55.872 bayt |
| `mastery.webp` | Ustalık grafiğinin yıldız haritası, 1200×740 |
| `deck-*.webp` | Klasik, Sprint ve Multimedya seçim sahneleri, 1440×810 ve 720×480 |
| `mode-*.webp` | Yedi mod kapağı ve soru sahneleri, 640×360 |
| `portrait-*.webp` | Otuz oyuncu görünümü, 256×256 |

Portreler görünür alana yaklaşırken yüklenir. Bir portre yüklenemezse aynı kayıt numarasına sahip önceki vektör portresi açılır. Portre numarası ve kayıt biçimi mevcut veritabanlarıyla uyumludur.

## Yerel doğrulama

```sh
npm ci
npm test
npx playwright-core install chromium
npm run test:browser
```

`ARENA_CHROMIUM` ile mevcut bir Chromium çalıştırılabilir dosyasını seçebilirsin. `ARENA_SCREENSHOT_DIR` ayarlandığında senaryo PNG dosyalarını o dizine yazar. GitHub Actions bu ekran görüntülerini çalışma çıktısı olarak saklar.

Tarayıcı senaryosu geçici veri dosyası ve rastgele yerel port kullanır. Kare hızı 60 karelik lobi örneğidir. Aktarılan görsel baytları ve JavaScript öbek kullanımı aynı Chromium oturumundan ölçülür. Bu metrikler tarayıcı koşusunu betimler ve gerçek telefon ya da çok oyunculu yük ölçümü yerine geçmez.

Dağıtım denetimi için `/api/version` adresi `arena-6.4` değerini ve varsa Render commit kimliğini döndürür.
