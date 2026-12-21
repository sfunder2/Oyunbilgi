# Gölge Avcısı — Savaşçı, Suikastçı, Büyücü

Gece Hücumu (Forge derlemesi) artık üç sınıfla oynanır. Sınıf koşu başlamadan seçilir ve
koşu boyunca değişmez. Bu belge sınıf değerlerini, Unity kod yapısını ve modelcilerle
paylaşılan klip/soket sözleşmesini anlatır.

## Sınıflar

| | Savaşçı | Suikastçı | Büyücü |
|---|---|---|---|
| Silah | Kılıç ve kalkan | Çift hançer | Asa |
| Can | 150 | 100 | 80 |
| Hız | 7,5 | 8,2 | 7,9 |
| Birincil hasar | 30 | 22 | 24 |
| Saldırı aralığı | 0,66 sn | 0,52 sn | 0,62 sn |
| Birincil saldırı | Yakın, geniş yay (110°, ağır vuruşta 150°) | Yakın, dar yay (87°, ağır vuruşta 120°) | Güdümlü büyü mermisi, ~10 m |
| Kaçınma (Boşluk / sağ alt düğme) | **Kalkan**: 0,75 sn blok, gelen hasar %85 azalır, ilk darbeye otomatik karşı saldırı (×1,4, 3,3 m). Bekleme 2,4 sn | **Gölge Adımı**: 7 m içindeki düşmanın arkasına geçer, 1,6 sn kesin kritik. Hedef yoksa normal atılma. Bekleme 0,95 sn | **Işınlan**: 5,5 m ileri, 20 mana, çıkış noktasında küçük nova. Bekleme 0,9 sn |
| Pasif | %10 hasar azaltma | Arkadan vuruş ×2 · zehir (3 sn, 4/sn; elitte 6/sn) · otomatik ruh kıvılcımı | 100 mana, 14/sn dolum · her 3. büyü 25 manayla alan patlaması (×1,3, 2,6 m) |
| Özel (3. gelişim) | Deprem Darbesi | Ruh Fırtınası | Buz Novası |

Suikastçının temel değerleri önceki tek sınıflı Avcı ile birebir aynıdır. Sınıf seçmeyen
eski sayfa ya da eski Unity derlemesi aynı oyunu oynamaya devam eder.

Ekipman tüm sınıflara uygulanır: silah hasarı birincil saldırıya, menzil yakın dövüş yayına
(büyücüde mermi menziline), zırh cana ve hasar azaltmaya, tılsım ruh/özel yetenek hasarına
eklenir. Eşya kataloğunun sınıfa göre filtrelenmesi envanter işine aittir.

## Kod yapısı

- `Runtime/PlayerClasses.cs`
  - `ClassDef`: sınıf verisi (can, hız, hasar, menzil, aralık, kaçınma beklemesi, mana, renkler, klip listeleri).
  - `PlayerClasses`: üç sınıfın değerleri, `Find(id)`, varsayılan sınıf.
  - `PlayerClass`: sınıf davranışı arayüzü. `Strike`, `Evade`, `CritMultiplier`, `OnHit`,
    `Incoming`, `MoveScale`, `TargetRange`, `Tick`. Uygulamalar: `WarriorClass`, `AssassinClass`, `MageClass`.
- `Hunter.cs`: hareket, girdi, can, ekipman ve animasyon çağrıları ortak kaldı; saldırı, kaçınma
  ve gelen hasar `Kit` (PlayerClass) üzerinden gider. `SetClass(def)` yalnızca koşu başlamadan çağrılır.
- `AvciGame.cs`: `PlayerStrike` sınıfın yay açısını ve kritik çarpanını kullanır; `FireBolt`
  büyücü mermisi; `Burst` ortak alan hasarı (fırtına, nova, karşı saldırı); HUD'a `mana`,
  `maxMana`, `cls` alanları eklendi.
- `CombatRules.cs`: kombo kodları 1–3 hançer, 4–6 kılıç (`IsHeavy`, `MirrorSwing`, `IsBehind`).
- `Skeleton.cs`: zehir (`Poison`), saldırıyı bölmeyen hasar tikleri; havuza dönen düşman zehri unutur.

### Köprü (HTML ↔ Unity)

Protokol sürümü değişmedi (`horde-forge-1`). Yeni olaylar:

| Yön | Olay | Anlamı |
|---|---|---|
| Unity → sayfa | `siniflar` = `savasci,suikastci,buyucu` | Derleme sınıfları destekliyor; sayfa seçiciyi gösterir |
| Sayfa → Unity | `sinif\|<id>` | Koşu başlamadan sınıf seçimi; bilinmeyen kimlik ve koşu sırasında gelen istek yok sayılır |
| Unity → sayfa | `sinif` = `<id>` | Seçim uygulandı |
| Unity → sayfa | `kritik`, `karsi-saldiri` | Arkadan kritik / kalkan karşılığı geri bildirimi |

Seçim tarayıcıda `oyunbilgi.avci.sinif` anahtarıyla hatırlanır. Giriş yapmış oyuncuda koşu başlarken
`POST /api/avci/yetenek { islem: 'sec', sinif }` ile `user.avci.class` alanına da yazılır; yetenek ağacı
sayfası "Etkin" sınıfı buradan okur. Sınıf kimlikleri yetenek ağacıyla aynıdır (`savasci`, `suikastci`, `buyucu`).
Yetenek düğümlerinin savaş değerlerine uygulanması ayrı bir iştir.

## Model sözleşmesi (klipler ve soketler)

İskelet aynı kalır: 18 eklem (`root`, `hips`, `spine` … `foot.l`), ekipman düğümleri
`weapon_*`, `armor_*`, `charm_*` (bkz. `docs/blender-hero.md`). Bütün sınıflar şimdilik
aynı yer tutucu kahraman modelini (`forge/hero.glb`) kullanır; sınıf halka rengiyle ayrılır.

Hunter her eylem için klip listesini sırayla dener ve modelde bulunan ilkini oynatır. Listenin son
adı bugünkü 11 klipten biridir, yani yeni klip gelene kadar oyun çalışır. Sınıf modelleri aşağıdaki
adlarla klip eklerse kod değişmeden kullanılır:

| Sınıf | Eylem | Tercih edilen klip | Bugünkü yedek |
|---|---|---|---|
| Savaşçı | Kombo 1 / 2 / 3 | `Sword_Attack_Slash` / `Sword_Attack_Backhand` / `Shield_Bash` | `Dualwield_Melee_Attack_Chop` / `_Slice` / `_Stab` |
| Savaşçı | Kalkan | `Block` | `Hit_A` |
| Suikastçı | Kombo 1 / 2 / 3 | — | `Dualwield_Melee_Attack_Slice` / `_Chop` / `_Stab` |
| Suikastçı | Gölge Adımı | `Shadow_Step` | `Dodge_Forward` |
| Büyücü | Mermi / patlama | `Staff_Cast_Missile` / `Staff_Cast_Nova` | `Spellcast_Shoot` |
| Büyücü | Işınlan | `Teleport` | `Spellcast_Shoot` |

Saldırı klipleri üst gövdeye (`spine` altı) karıştırılır; vuruş anı klibin %32'sidir.
Ortak klipler (`Idle`, `Running_A`, `Walking_A`, `Dodge_Forward`, `Death_A`, `Cheer`, `Hit_A`)
her sınıf modelinde aynı adla bulunmalıdır.

## Test

- `node --test test/avci-classes.test.js`: C# değerleri ile sayfa kartlarının aynı olması, yedek kliplerin
  modelde bulunması, köprü kuralları.
- `ARENA_CHROMIUM=… npm run test:avci-classes`: sınıf seçici masaüstü, telefon dikey ve yatayda; seçimin
  koşudan önce bir kez gönderilmesi, mana çubuğu, sınıf etiketleri, eski derlemede seçicinin gizli kalması.
  Unity köprüsü taklittir; oynanış kanıtı değildir.
- Unity: `Oyunbilgi > Savaş sunumu testleri` sınıf verisi ve arkadan vuruş kontrollerini de çalıştırır.

## Sınırlar

- C# bu ortamda Unity olmadan, Unity 2021.3 başvuru derlemeleri ve URP/Input System/glTFast için küçük
  taslaklarla derlenip hatasız geçti. Unity 6 Editor'da derleme, WebGL derlemesi ve cihazda oynanış Mac mini'de yapılmalı.
- Sınıf başına ayrı model ve animasyon yok (ayrı model işi). Kalkan ve asa görsel olarak görünmez.
- Denge değerleri ilk tahmindir; gerçek oynanışla ayarlanmalı.
