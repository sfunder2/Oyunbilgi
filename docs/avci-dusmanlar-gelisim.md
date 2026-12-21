# Avcı: düşman türleri ve koşu içi gelişim

## Düşmanlar

Tanımlar `Runtime/EnemyKinds.cs`, davranış `Runtime/Skeleton.cs` içindedir.

| Tür | İlk çıkış | Davranış | Karşılığı |
|---|---|---|---|
| İskelet | 0 sn | Yaklaşır, vurur | Sürünün tabanı |
| Hortlak | 12 sn | Kısa hazırlık, düz çizgide sıçrama | Yana çekil |
| Kor Ceset | 30 sn | Yaklaşınca şişer ve patlar | Uzaktan öldür: patlama yalnızca düşmana vurur |
| Cazı | 50 sn | Mesafesini korur, yavaş büyü atar | Büyüden kaç, üstüne git |
| Gulyabani | 70 sn | Yavaş, 5 kat can, geniş yer vuruşu | Arkasına geç ya da geri çekil |

![Yeni düşmanlar](art/enemy-lineup.webp)

Görsel Blender çıktısıdır, oyun içi görüntü değildir. Modeller oyunun kendi
üretimidir; `scripts/blender/build_enemies.py` yeniden üretir.
Modeller arka planda iner; inmemiş tür seçilmez, yerine iskelet gelir.

## Seviye ödülü

- Seviye eşiği `12 + (seviye - 1) * 10` ruhtur (eskisi `5 + (seviye - 1) * 3`).
- Her seviyede 3 rastgele yetenek ve 1 rastgele silah elementi (Ateş, Buz,
  Yıldırım, Kan) birlikte sunulur; oyuncu dördünden birini seçer.
- Bütün elementler dolduysa dördüncü kart `bileme` olur.
- Unity `gelisim` olayında `{level, options:[{id,kind,rank,max}]}` yollar.
  Kart metinleri `public/avci-arpg/upgrade-ui.mjs` dosyasındadır.

## Denetim

`npm test`, `npm run test:avci-upgrades` ve Unity tarafında
`Oyunbilgi.Avci.Editor.CombatChecks.Run`.
