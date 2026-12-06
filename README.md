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
src/questions.js     Soru bankası ve tur oluşturma
src/store.js         JSON dosyası tabanlı veri deposu
public/              Arayüz (HTML, CSS, JS)
test/                Testler
```

Yeni soru eklemek için `src/questions.js` içindeki ilgili kategoriye `[soru, doğru cevap, yanlış, yanlış, yanlış]` biçiminde bir satır eklemek yeterli (doğru cevabı hep ilk yazın, sıra maçta karışır).
