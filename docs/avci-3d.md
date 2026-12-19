# Gölge Avcısı: Albastı'nın Sisi (3D RPG)

Sayfa: `/avci.html` (`public/avci/`). Ana menüde **3D RPG** girişi (masaüstü yan menü ve telefon "diğer" satırı).

## Oyun
- Üçüncü şahıs açık dünya: Kırkpınar köyü, Kurtlu Orman, nehir ve köprü, yel değirmeni, haydut kampı, Sazlık Bataklık, Eski Tapınak Harabesi.
- Dövüş: 3'lü kılıç kombosu, takla (dokunulmazlık anı), Alev İşareti (koni hasar + yanma), dayanıklılık, şifalı çay (iksir), kamp ateşinde dinlenip kaydetme.
- Sezgi (R): ekran soluklaşır, izler ve ayak izleri parlar; görev ipuçları yalnız Sezgi ile incelenir.
- 4 görevlik ana hikâye (Köyün Derdi → Kayıp Değirmenci → Bataklıktaki Fısıltı → Albastı Sözleşmesi) ve 5 Bilgi Taşı.
- Düşmanlar: kurt, haydut, Kara Yusuf, gulyabani; boss Albastı (atılma, sis küreleri, iki mühür evresi). Türk halk mitolojisinden özgün yorum.

## Sorular nerede
| Yer | Soru teması | Sonuç |
| --- | --- | --- |
| Bilgi Vuruşu (Odak dolunca F / ? düğmesi) | savaş, boss | Doğru: ağır darbe (hızlı cevaba ek hasar). Yanlış: düşman öfkelenir. |
| Albastı mühürleri (canı %66 ve %33) | boss | Her mühür 2 doğru cevapla kırılır. Yanlışta Albastı can toplar. |
| Diyalog: Muhtar, Kara Yusuf | diyalog | Doğru: daha çok ücret / haydutlar savaşmadan çekilir. |
| Bilgi Taşları | gizem, genel, savaş... | Doğru: kalıcı +10 can, +2 kılıç hasarı. |

Sorular gerçek soru bankasından gelir (`GET /api/avci/soru?tema=`). Doğru cevap istemciye gönderilmez; `POST /api/avci/cevap`
sunucuda kontrol eder (her soru bir kez, 3 dk süre). Sunucuya ulaşılamazsa birkaç yerel yedek soru kullanılır (XP vermez).

## XP (src/xp.js)
- `avci_answer`: doğru cevap 5 XP, günlük 120 sınırı, 2 sn bekleme. Yalnız sunucu doğruladıktan sonra.
- `avci_quest`: görev başına bir kez (60/80/90/200). `avci_stone`: taş başına bir kez 20. `POST /api/xp/avci`, kimlikler sunucuda doğrulanır.
- Oyun içi seviye/altın yerel (localStorage `oyunbilgi.avci.v1`); hesap XP'si sunucuda.

## Teknik
- Three.js 0.187.0 (MIT, `public/vendor/three-0.187.0.min.mjs`, ~750 KB / ~190 KB gzip), derleme adımı yok.
- Tüm modeller, arazi, gökyüzü ve sesler koddan üretilir; dış dosya, görsel ya da başka oyunun sanatı yok.
- Grafik: Otomatik / Düşük / Orta / Yüksek (gölge, ağaç ve çimen sayısı, çözünürlük). Telefonda otomatik Düşük.
- Kamera, ağaç/ev/sütun araya girince oyuncuya yaklaşır.
- Testler: `test/avci.test.js` (sunucu, XP, veri tutarlılığı), `node test/browser/avci-smoke.cjs` (Playwright).

## Bilinen sınırlar
- Ölçülmüş FPS yok: bu ortam yalnız yazılımsal WebGL ile çalıştı. Gerçek telefonda denenmeli; gerekirse Düşük ayar.
- Animasyonlar prosedürel, modeller düşük poligon. Bir sonraki adım: gerçek rigged modeller (glTF) ve ses/müzik.
- Görev ilerlemesi ve dünya durumu tarayıcıda; hesaba bağlı kayıt sunucu tarafında henüz yok.
