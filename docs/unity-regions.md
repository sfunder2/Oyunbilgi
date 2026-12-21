# Gölge Avcısı — Bölgeler ve bölge sonu canavarları (ilk dilim)

Yol haritası “Hedef 5: Bölgeler, zindanlar, boss'lar” için ilk PR. Kapsam:
yol haritasındaki 5.1 (RegionDef ile genel sahne üreticisi), 5.2'nin ilk yarısı
(ikinci bölge) ve 5.4 (boss çerçevesi + ilk özgün boss). Zindan oda akışı (5.3),
üçüncü bölge, bölge haritası ekranı ve sunucuda kilit açma (5.5) sonraki PR'lardır.

## Ne değişti

- `RegionDef.cs`: bölge verisi (atmosfer, ışık, renk, düşman çarpanları, boss).
  Katalog: `mezarlik` (varsayılan, eski görünüm ve değerler korunur) ve `donmus-orman`.
- `SceneryKit.cs`: `CemeteryScenery.cs` içindeki hücre birleştirici ve ilkel ağ
  üreticileri ortak kite taşındı. Mezarlık aynı tohum ve aynı geometriyle kurulur.
- `FrozenForestScenery.cs`: özgün Donmuş Orman dekoru. Karla örtülü çamlar,
  soluk ölü huşlar, sınırın hemen dışında buz kristali kümeleri (düşmanların çıktığı
  yerler), dışarıda yay şeklinde dizilmiş balbal taşları, uzakta buzla sarılı Ayaz
  Kapısı, düzleme gömülü donmuş su birikintileri, kar yağışı ve mavi ayaz ocağı.
  Yürünebilir dairenin içinde yüksek nesne yok.
- `World.cs`: atmosfer, sis, gökyüzü (çalışma anı kopyası), son işlem, merkez ışığı ve
  zemin/taş/kabuk renkleri bölgeden okunur.
- `BossBrain.cs`: boss çerçevesi. Faz eşiği, desen sırası, zemin telegrafları ve
  hasar aynı `InZone` hesabını kullanır. Atılma dokunulmazlığı ve duraklatma
  `Hunter.Hurt` ile korunur. En fazla 10 eşzamanlı alan, halkalar havuzdan gelir.
- İlk özgün boss **Kırağan, Ayaz Bekçisi** (640 can, mevcut muhafız iskeleti buz
  renkli derisi ve 1.72 ölçekle):
  - Faz 1: *Buz Dikenleri* (oyuncunun altında ve çevresinde sıralı 4 daire),
    *Ayaz Halkası* (boss çevresinde 5.2 m alan).
  - Faz 2 (%50 can): hız +%15, telegraflar %12 kısa, 4 donmuş ölü çağırır;
    *Çifte Ayaz* (önce iç halka, sonra dış halka: dışarı çık, sonra içeri gir) ve
    *Kırağı Fırtınası* (oyuncunun çevresinde tek boşluklu kapalı diken halkası).
- `AvciGame.Regions.cs` (partial): bölge seçimi, düşman derisi (kaynak malzeme başına
  bir kopya), bölge çarpanları, boss bağlantısı ve köprü olayları.
  `AvciGame.cs` içinde yalnızca 6 satır değişti.
- Sayfa: `region-ui.mjs`, giriş panelinde bölge seçici, boss adı ve olay bildirimleri.
  Seçici yalnızca derleme `bolge` olayını gönderirse görünür; bugünkü yayımlanmış
  `avci-forge` derlemesinde ekran değişmez.

## Köprü sözleşmesi (horde-forge-1 korunur)

| Yön | Mesaj | Veri |
|---|---|---|
| Unity → sayfa | `bolge` | `{id,title,subtitle,boss,bossEpithet,scripted}` |
| Unity → sayfa | `boss-yetenek` | desen adı (ör. `Buz Dikenleri`) |
| Unity → sayfa | `boss-faz` | `2` |
| sayfa → Unity | adres | `/avci-forge.html?bolge=donmus-orman` (dünya yüklemede kurulur) |

Editörde bölge `AvciGame.editorRegion` alanından seçilir.

## Doğrulama

- `npm test`: bölge kataloğu, URL ayrıştırma, olay doğrulama ve C# kaynak sözleşmeleri.
- `npm run test:region-shell`: Unity taklit edilerek (mock) bölge seçici, yeniden yükleme,
  boss çubuğu, bildirimler ve eski derleme uyumluluğu; telefon dikey/yatay ve masaüstü.
  Bu test oynanış ya da 3B sahne kanıtı değildir.
- C# kodu bu ortamda Unity olmadan, UnityEngine 2021.3 modül referansları ve URP/glTFast
  için küçük taslaklarla `dotnet build` ile derlendi (0 hata). Unity 6000.7.1f1'de gerçek
  derleme yapılmadı.

## Mac mini'de birleştirmeden önce

```sh
Unity -batchmode -quit -projectPath ~/UnityProjects/AvciUnity \
  -buildTarget WebGL -executeMethod Oyunbilgi.Avci.Editor.AvciBuild.CommandLine -logFile -
```

- Temiz derleme; `?bolge=donmus-orman` ve varsayılan adresle iki bölgeyi aç.
- Mezarlığın önceki derlemeyle aynı göründüğünü karşılaştır.
- Donmuş Orman: kar zemin rengi, buz malzemesi parlaklığı, kar yağışı yoğunluğu ve
  telefonda FPS. Kırağan'ın dört deseni, telegraf okunabilirliği, atılma ile kaçış,
  faz 2 geçişi ve çağrılan düşmanlar. Gerçek ekran görüntüsü ve kısa video ekle.
