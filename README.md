# Oyunbilgi

Kayıtlı kullanıcıların tek başına ya da takım halinde (1vs1'den 5vs5'e kadar) yarıştığı gerçek zamanlı **oyun bilgi yarışması**. Tüm sorular video oyunları hakkındadır.

## Nasıl çalışır?

- **Maç yapısı:** 5 tur, her turda 3 soru. Her tur farklı bir kategoriden gelir (Retro ve Klasikler, Konsollar ve Donanım, Karakterler ve Seriler, PC Oyunları, Espor ve Rekabet, Oyun Dünyası ve Tarih, Türk Oyun Dünyası, Emojiden Oyun Bul; 140 soru). Şıkların sırası her maçta karışır.
- **Süre:** Her soru için 15 saniye. Herkes cevap verirse soru erken kapanır.
- **Puanlama:** Doğru cevap 100 puan, hızlı cevaba 50 puana kadar bonus (süre azaldıkça bonus azalır). Yanlış ya da cevapsız: 0.
- **Takım puanı:** Takım üyelerinin puan ortalamasıdır. Böylece bir takım eksik kalsa bile maç adil olur.
- **Modlar:** Tek Başına (antrenman), 1vs1, 2vs2, 3vs3, 4vs4, 5vs5. Oda sahibi her takımda en az bir oyuncu varken oyunu başlatabilir.
- **Rastgele eşleşme:** Lobide mod seçip "Rastgele oda bul"a basan oyuncu, aynı moddaki bekleyen bir odaya yerleştirilir; yoksa yeni oda açılıp rakip beklenir. Takımlar dengeli dolar (1. oyuncu Kırmızı, 2. Mavi, 3. Kırmızı...) ve oda dolunca oyun 3 saniye sonra kendiliğinden başlar. Arkadaşlarla hazır oda kurmak (oda kodu ile katılma) de aynen duruyor; rastgele eşleşme yalnızca hızlı eşleşme odalarına yerleştirir, arkadaş odalarına yabancı girmez.
- **ELO ve ligler:** İki takımlı maçlarda ELO değişir (başlangıç 1000, takım derecesi üyelerin ortalaması, K=32). Bronz, Gümüş (1100), Altın (1250), Platin (1400) ve Elmas (1550) ligleri var. Tek başına mod antrenmandır, ELO değiştirmez.
- **Joker hakları:** Her oyuncu her jokeri maç başına bir kez kullanır: 50:50 (iki yanlış şıkkı eler), +5 sn (soruya herkes için 5 saniye ekler), Pas (cevapsız 50 puan garanti).
- **Sohbet ve emoji:** Bekleme odasında ve oyun sırasında oda sohbeti, emoji tepkileri. Odaya davet linki (`/?oda=KOD`) ile girilir.
- **Ses ve mobil:** Ses efektleri tarayıcıda üretilir (dosya yok), sağ üstten kapatılabilir. Arayüz telefonda kullanılabilir.
- **Günün 3 sorusu:** Her gün herkese aynı 3 soru (Türkiye saatine göre gece yarısı yenilenir), günde yalnızca 1 hak. Soru başına 15 saniye, puanlama canlı oyunla aynı (doğru 100 + hız bonusu en fazla 50). Bugünün ve haftanın tablosu, günlük seri (🔥) ve paylaşılabilir sonuç (🟩🟥🟩) var. Süre dolarsa soru cevapsız (0 puan) sayılır; yarım bırakılan oturum devam eder ve süre işlemeye devam eder.
- **Takımlar ve düello:** Takım kur ya da takım koduyla katıl (1-5 kişi, bir kişi tek takımda). Kaptan, aynı büyüklükteki başka bir takıma düello isteyebilir (1vs1'den 5vs5'e). Rakip kaptan kabul edince kadrolar kilitlenir ve her üye günün 3 sorusunu kendi zamanında oynar. Takım puanı üyelerin ortalamasıdır (oynamayan üye 0 sayılır). Herkes oynayınca ya da gün bitince düello sonuçlanır; takımların ELO'su değişir ve "Takımlar" tablosuna yansır. Düello bugün kimse oynamadıysa bugüne, oynayan varsa adil olsun diye yarına planlanır. Planlı düello varken takımdan ayrılınamaz.
- **Liderlik tablosu:** Lig (ELO), bu haftanın puanı ve tüm zamanların puanı sekmeleri. Lobide son maçların da listelenir.
- Oyun sırasında sayfa yenilenirse oyuncu kaldığı yerden devam eder.

## İnternette yayınlama

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/sfunder2/Oyunbilgi)

Butona tıklayıp GitHub hesabınla Render'a giriş yap, "Deploy Blueprint" de. Birkaç dakika sonra `https://oyunbilgi-xxxx.onrender.com` gibi bir adres verilir.

Ücretsiz planda iki sınırlama var: 15 dakika kimse girmezse sunucu uyur (ilk açılış ~1 dakika sürer) ve sunucu yeniden başladığında `data/db.json` silinir, yani kullanıcılar ve skorlar sıfırlanır. Kalıcı veri için ücretli bir disk eklenmeli ya da bir veritabanına geçilmeli.

## Çalıştırma

Node.js 18 veya üzeri gerekir.

```bash
npm install
npm start          # http://localhost:3000
npm test
```

Ortam değişkenleri:

| Değişken | Varsayılan | Açıklama |
| --- | --- | --- |
| `PORT` | `3000` | Sunucu portu |
| `DATA_FILE` | `data/db.json` | Kullanıcı ve maç verisinin tutulduğu dosya |

## Yapı

```
server.js            Giriş noktası
src/app.js           HTTP API (kayıt, giriş, liderlik tablosu) ve Socket.IO olayları
src/game.js          Oda, takım ve maç akışı
src/scoring.js       Puanlama kuralları
src/daily.js         Günün 3 sorusu (oturumlar, seri, günlük/haftalık tablo)
src/teams.js         Kalıcı takımlar ve günlük takım düellosu
src/ranking.js       ELO, ligler, haftalık anahtar
src/routes.js        Günlük soru ve takım HTTP uçları
src/questions.js     Soru bankası ve tur oluşturma
src/store.js         JSON dosyası tabanlı veri deposu
public/              Arayüz (HTML, CSS, JS)
test/                Testler
```

Yeni soru eklemek için `src/questions.js` içindeki ilgili kategoriye `[soru, doğru cevap, yanlış, yanlış, yanlış]` biçiminde bir satır eklemek yeterli (doğru cevabı hep ilk yazın, sıra maçta karışır).

## Takım bulma
- Genel **takım dizini**: boş yeri olan takımlar listelenir, aranabilir.
- Katılım modları: **açık** (anında katıl), **istekle** (kaptan onaylar), **kapalı**.
- Oyuncu en fazla 3 bekleyen istek gönderebilir; kaptan kullanıcı adıyla davet gönderebilir.
- Kaptan istekleri kabul/red eder, üyeyi çıkarır, kaptanlığı devreder; açık düellodaki kadro kilitlidir.

## Takım liderliği ve karşılaştırma
- Liderlik tablosu → **Takımlar**: tüm takımlar ELO, bugünkü ve haftalık üye ortalaması, G-M-B ile listelenir.
- Bir takıma tıkla: profil (üyeler, form). İkinci takıma tıkla: yan yana karşılaştırma ve aralarındaki düello geçmişi.
- API: `GET /api/teams/:id/profile`, `GET /api/teams/compare?a=&b=`.

## Takım sohbeti, bildirimler, Rakip bul
- Takım sohbeti (kalıcı, son 100 mesaj; katılma/ayrılma sistem mesajları), okunmamış sayacı.
- 🔔 Bildirimler: davetler, bekleyen istekler, düello istekleri, oynanmamış düello günü, yeni sohbet mesajları.
- 🎯 Rakip bul: kaptan tek tıkla ELO'su en yakın, aynı büyüklükte, boştaki takıma düello isteği gönderir.

## Arayüz (paket 1)
Koyu/açık/otomatik tema (🌗 düğmesi, seçim saklanır), yumuşak geçişler, yükleme iskeletleri, odak halkaları, "hareketi azalt" desteği ve mobilde alt gezinme çubuğu (Günlük, Oyna, Takım, Sıralama).

## Arayüz (paket 2): ana sayfa özeti
Lobi'nin üstünde günlük soru kartı (canlı geri sayım, seri ateşi), kişisel özet (lig, ELO, isabet), takım/aktif düello kartı ve hızlı eylem düğmeleri (Günlük, Hızlı eşleşme, Rakip bul, Takımım).

## Arayüz (paket 3): soru ekranı
Daire geri sayım (yeşilden kırmızıya), doğru cevapta konfeti ve uçan puan, yanlışta sarsıntı, combo rozeti (art arda doğrular), cevap sonrası "doğru cevap" kartı ve joker animasyonu. Günlük sorularda ve canlı odalarda çalışır; "hareketi azalt" ayarına uyar.

## Arayüz (paket 4): sonuç ekranı
Skor sayma animasyonu, lig ilerleme çubuğu ve lig atlama kutlaması, soruları gözden geçirme (günlük), paylaşılabilir sonuç görseli (PNG) ve canlı oyunlarda Rövanş düğmesi.

## Arena tasarımı
Lobi, verilen tasarıma göre yeniden düzenlendi: sol menü (masaüstü), üstte oda arama / "Oda Koduyla Katıl" / "Oda Oluştur", hero banner, oyun modu kartları (Klasik, Sprint, Maraton, Bilgi İmparatorluğu), takım boyutu seçici, açık odalar tablosu ve sağda profil, liderlik, arkadaşlar ve kategori koçu paneli. Mobilde tek sütun ve alt gezinme. Mor-altın koyu tema; tüm özellikler (günlük sorular, takımlar, düello, sohbet, turnuva) yerinde.

## Arena ekranları: bekleme odası, canlı yarışma, sonuç
Bekleme odasında iki takım yan yana (VS rozeti, oyuncu kartları, boş yer kutuları, oda kodu); canlı yarışmada harf rozetli 2x2 seçenekler ve takım skor payı çubukları; sonuç ekranında kazanan takım bandı, MVP ve kazanılan XP (10 + 10 × doğru).

## Rekabet ligi ve oyuncu profili
- Ligler: Bronz, Gümüş (1100), Altın (1250), Platin (1400), Elmas (1550), **Şampiyon (1750)**.
- Profil ekranı (`GET /api/profile`): lig merdiveni ve sıradaki lige kalan ELO, ELO geçmişi grafiği (son 30 dereceli maç), kategori isabeti, seviye/XP, 11 başarı ve rozet (3'ü gizli: kazanılana kadar "❓ Gizli başarı").
- Başarılar kayıtlı sayaçlardan türetilir (galibiyet serisi, kusursuz günlük, günlük seri vb.).

## Google'da görünürlük (SEO)
- `index.html`: başlık, açıklama, canonical, robots, Open Graph/Twitter kartı (`/og.jpg`), JSON-LD (WebSite, WebApplication, SSS) ve giriş/lobi ekranının altında arama motorlarının okuyabildiği tanıtım metni.
- `/robots.txt` (API ve socket kapalı) ve `/sitemap.xml`.
- Search Console doğrulaması için sunucu ortam değişkenleri: `GOOGLE_SITE_VERIFICATION` (meta etiketi içeriği) veya `GOOGLE_SITE_VERIFICATION_FILE` (örn. `google1a2b3c.html`). Değişkenler boşsa hiçbir şey eklenmez.

## Soru bankası (paket 1)
`src/questions.js` ana banka, `src/questions-extra.js` ek kategoriler: Steam ve PC Platformu, Counter-Strike ve Valorant, FIFA/EA FC/PES, Minecraft, Call of Duty ve Battlefield, Assassin's Creed, RPG ve Açık Dünya, Korku, Oyun Karakterleri, Oyun Müzikleri (bilgi soruları), Oyun Şirketleri, Çıkış Tarihleri (sıralama soruları dahil), Oyun Evrenleri, Nintendo, PlayStation, Rockstar ve Red Dead, "Hangisi Yanlış?" ve "Doğru mu Yanlış mı?" (iki şıklı). `test/questions.test.js` her satırı denetler (şık sayısı, tekrar, kategoriler arası aynı soru).
Not: sorular el ile, yaygın bilgilerle yazılmıştır; hata görürsen söyle, düzeltilir.

## Kahraman seviyesi ve düello (Arena 6.1)
- **Tek seviye:** Profil ve Arena paneli aynı kahraman seviyesini gösterir (`src/hero.js`). Seviye L için toplam XP = 50 × (L − 1) × (L + 2); ilk adım 200 XP, her adım 100 XP büyür. Unvanlar: Çırak, Maceracı (5), Savaşçı (10), Şövalye (20), Kahraman (35), Efsane (50). Sezon yolundaki 50 basamak artık “kademe” diye geçer.
- **Lig eşikleri tek yerde:** `src/platform.js` artık `src/ranking.js` liglerini kullanır (önceden Altın 1150'den başlıyordu).
- **Düello sahnesi:** Klasik, Sprint, Maraton ve Multimedya'daki iki takımlı maçlarda iki kahraman ve can barı görünür (`src/duel.js`, `public/arena-duel.*`). Can = soru sayısı × 100 − rakibin puanı. Doğru cevap saldırı, hasar sayısı ve kıvılcım olarak görünür; canı biten taraf K.O. olur. Puan, ELO ve kazanan kuralı değişmedi.

## Kahraman sınıfı ve yetenekler (Arena 6.2)
- **Kahramanım** (Benim alanım): beş sınıf ustalık dallarıyla eşleşir: Nişancı (FPS), Büyücü (RPG), Stratejist (Strateji), Pilot (Yarış), Gölge Avcısı (Korku). Sınıf, Boss Rush'ta kendi dalındaki sorularda boss hasarını %20 artırır.
- **Yetenekler** seviyeyle açılır: Kalkan (2), Kritik Vuruş (4), Zaman Bükücü (6), Delici Vuruş (9). En fazla iki tanesi kuşanılır, her biri Boss Rush maçında bir kez kullanılır.
- Sınıf ve yetenekler yalnızca boss hasarını değiştirir; oyuncu puanı, ELO ve diğer modlar etkilenmez. Seçimler `user.hero` alanında saklanır, sunucu seviyeye göre doğrular (`src/hero.js`, `GET/POST /api/hero`, `game:skill` olayı).

## Hazine ve tek Kahramanım sayfası (Arena 6.3)
- **Kahramanım** artık tek sayfa ve dört sekme: Kahraman, İstatistikler (eski profil ekranı: ELO, lig, kategori isabeti, rozetler), Hazine ve Koleksiyon (favoriler, avatarlar, ustalık). Ayrı profil ekranı kaldırıldı; “İstatistikler ve başarılar” düğmesi bu sekmeyi açar.
- **Altın:** her maç sonunda 5 + doğru başına 2, galibiyete +10, boss zaferine +25. Günde en fazla 300 altın (Türkiye saatiyle). Sonuç ekranında “+N altın” görünür.
- **Sandık:** her 3 maçta bir (en fazla 5 bekleyen). Açınca %40 sahip olmadığın bir eşya (destansı hariç), yoksa 40–120 altın.
- **Mağaza:** 12 kozmetik eşya, üç yuva: vuruş efekti (düelloda kılıç izi ve kıvılcım rengi), unvan (kahraman kartı ve düello), portre halkası. Eşyalar yalnızca görünüştür; gerçek parayla satış yoktur. Sunucu fiyatı, sahipliği ve kuşanmayı doğrular (`src/shop.js`, `/api/shop`, `/api/shop/buy`, `/api/shop/equip`, `/api/shop/chest`).

## Macera (Arena 6.4)
- Menüde **Macera**: fetih haritasının altı diyarı tek kişilik kampanya oldu (`src/campaign.js`, `GET /api/campaign`). Her diyarda dört soru savaşı ve bir boss var; bölümler sırayla, diyarlar bir öncekinin boss'u yenilince açılır.
- Soru savaşı 5 sorudur, sorular diyarın temasından gelir (ör. Buz Krallığı: retro ve konsollar, Ateş Ülkesi: FPS). Doğru ve hızlı cevaplar düşmanın canını düşürür, sınıf bonusu burada da geçerli. Can biterse savaş kazanılır.
- Yıldız: kazanınca 1, en fazla bir yanlışla 2, hatasız 3. En iyi sonuç saklanır. Her bölümün ilk zaferi altın verir (savaş 20, boss 60).
- Boss bölümleri mevcut Boss Rush'ı diyarın boss'u ve temasıyla açar; kahraman yetenekleri burada da kullanılır.
- `/api/version` artık `arena-6.4` döndürür.
