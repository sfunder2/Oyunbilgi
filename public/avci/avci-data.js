// Gölge Avcısı: Albastı'nın Sisi — 3D açık dünya RPG'nin verisi.
// Dünya yerleşimi, kişiler, konuşmalar, görevler, düşmanlar. Motor (avci.js) bu dosyayı okur.
//
// Hikâye: Kırkpınar köyüne sis çökmüş, geceleri bir Albastı köylüleri kaçırıyor. Sen bir gölge avcısısın:
// kılıcın, işaretlerin ve oyun bilginle canavarları avlarsın. Her savaşta "Bilgi Vuruşu" bir sorudur;
// köylülerle konuşurken bilginle ikna edersin, Albastı'nın mühürleri ancak doğru cevapla kırılır.
// Kimlikler (görev, bilgi taşı) src/avci.js ile aynıdır: XP sunucuda bunlara göre verilir.

export const TITLE = 'Gölge Avcısı';
export const SUBTITLE = "Albastı'nın Sisi";

// Dünyadaki yerler (x, z). Yükseklik araziden hesaplanır.
export const PLACES = {
  koy: { name: 'Kırkpınar Köyü', x: 0, z: 0, r: 30 },
  orman: { name: 'Kurtlu Orman', x: -70, z: -55, r: 40 },
  degirmen: { name: 'Değirmen', x: 68, z: -46, r: 9 },
  kamp: { name: 'Haydut Kampı', x: 104, z: 42, r: 16 },
  bataklik: { name: 'Sazlık Bataklık', x: -78, z: 78, r: 30 },
  harabe: { name: 'Eski Tapınak Harabesi', x: -10, z: -118, r: 20 },
};

export const START = { x: 9, z: 21, yaw: Math.atan2(3 - 9, 3 - 21) }; // köy girişi, muhtara bakar

// Yollar: köyden her yere toprak yol.
export const ROADS = [
  [[0, 0], [22, -2], [42, 0], [56, -18], [68, -40]],
  [[42, 0], [70, 18], [100, 38]],
  [[0, 0], [-20, -18], [-45, -40], [-62, -50]],
  [[0, 0], [-24, 30], [-50, 56], [-68, 70]],
  [[-20, -18], [-18, -60], [-12, -100]],
];

// Nehir: kuzeydoğudan güneye akar. Köyün doğusundan geçer, köprü (42, 0).
export const RIVER = [[130, -175], [62, -92], [46, -30], [42, 0], [36, 40], [22, 92], [8, 175]];
export const BRIDGE = { x: 42, z: 0, len: 18, w: 4.4 };

// Köy evleri: x, z, en, boy, dönüş
export const HOUSES = [
  [-12, -8, 7, 5, 0.2], [12, -10, 6, 5, -0.3], [-14, 10, 6, 6, 0.1], [14, 12, 7, 5, 0.4],
  [-2, -18, 8, 5, 0], [-22, 0, 5, 5, 1.5], [22, 2, 5, 6, -1.4],
];

// Kişiler
export const NPCS = [
  { id: 'muhtar', name: 'Muhtar Rıza', x: 3, z: 3, look: 'yasli', yaw: 2.6 },
  { id: 'ayse', name: 'Değirmenci Ayşe', x: -6, z: 6, look: 'kadin', yaw: 0.8 },
  { id: 'hasan', name: 'Değirmenci Hasan', x: 106, z: 46, look: 'esir', yaw: -2.2, hideIf: (S) => S.flags.hasan === 'kurtuldu' },
  { id: 'hasan2', name: 'Değirmenci Hasan', x: 64, z: -42, look: 'degirmenci', yaw: 2.2, hideIf: (S) => S.flags.hasan !== 'kurtuldu' },
  { id: 'yusuf', name: 'Kara Yusuf', x: 100, z: 40, look: 'reis', yaw: -2.4, hideIf: (S) => !!S.flags.yusuf },
  { id: 'koylu1', name: 'Köylü Emine', x: -9, z: -2, look: 'kadin2', yaw: 1.2, wander: 5 },
  { id: 'koylu2', name: 'Köylü Mehmet', x: 10, z: 4, look: 'koylu', yaw: -1.2, wander: 6 },
];

// İncelenebilir izler: Sezgi açıkken parlar.
export const CLUES = [
  { id: 'degirmen_iz', x: 72, z: -40, text: 'Kapıda çamurlu çizme izleri ve kırık bir kılıç kını. İzler güneydoğuya, haydut kampına gidiyor.', event: 'examine:degirmen_iz' },
  { id: 'tuy', x: -82, z: 86, text: 'Kara, uzun bir saç teli... ucu buz gibi. Albastı! İz kuzeydeki eski tapınağa gidiyor.', event: 'examine:tuy' },
];
// Değirmenden kampa giden ayak izleri (Sezgi ile görünür)
export const TRACKS = [[72, -38], [76, -30], [78, -20], [82, -8], [86, 4], [90, 16], [94, 26], [98, 34]];

// Bilgi Taşları: doğru cevap kalıcı güç verir (her biri bir kez).
export const STONES = [
  { id: 'tas1', x: -36, z: -76, theme: 'gizem' },
  { id: 'tas2', x: 92, z: -86, theme: 'genel' },
  { id: 'tas3', x: 126, z: 92, theme: 'savas' },
  { id: 'tas4', x: -118, z: 24, theme: 'diyalog' },
  { id: 'tas5', x: 30, z: 118, theme: 'gizem' },
];

// Kamp ateşleri: dinlen, kaydet, iksirleri doldur.
export const FIRES = [
  { id: 'koy', x: -3, z: 10 },
  { id: 'harabe', x: -6, z: -96 },
];

// Düşman türleri
export const ENEMY_TYPES = {
  kurt: { name: 'Kurt', hp: 45, speed: 6.4, dmg: 9, range: 2.0, aggro: 16, windup: 0.42, recover: 0.9, xp: 15, look: 'kurt', radius: 0.7 },
  haydut: { name: 'Haydut', hp: 70, speed: 4.4, dmg: 12, range: 2.3, aggro: 14, windup: 0.55, recover: 1.0, xp: 25, look: 'haydut', radius: 0.5 },
  reis: { name: 'Kara Yusuf', hp: 150, speed: 4.6, dmg: 16, range: 2.5, aggro: 14, windup: 0.6, recover: 0.9, xp: 60, look: 'reis', radius: 0.55, elite: true },
  gulyabani: { name: 'Gulyabani', hp: 85, speed: 4.8, dmg: 15, range: 2.4, aggro: 15, windup: 0.6, recover: 1.1, xp: 35, look: 'gulyabani', radius: 0.6 },
  albasti: { name: 'Albastı', hp: 700, speed: 5.4, dmg: 22, range: 3.2, aggro: 26, windup: 0.7, recover: 1.0, xp: 300, look: 'albasti', radius: 1.0, boss: true },
};

// Düşmanların yerleri. when: hangi durumda dünyada oldukları. unique: bir kez ölür, kayda yazılır.
export const SPAWNS = [
  { id: 'k1', type: 'kurt', x: -66, z: -52 }, { id: 'k2', type: 'kurt', x: -72, z: -60 }, { id: 'k3', type: 'kurt', x: -60, z: -62 },
  { id: 'k4', type: 'kurt', x: -96, z: -30 }, { id: 'k5', type: 'kurt', x: 40, z: -110 },
  { id: 'h1', type: 'haydut', x: 96, z: 46, unique: true, when: (S) => S.flags.yusuf === 'savas' },
  { id: 'h2', type: 'haydut', x: 108, z: 36, unique: true, when: (S) => S.flags.yusuf === 'savas' },
  { id: 'reis', type: 'reis', x: 100, z: 40, unique: true, when: (S) => S.flags.yusuf === 'savas' },
  { id: 'g1', type: 'gulyabani', x: -72, z: 74 }, { id: 'g2', type: 'gulyabani', x: -84, z: 70 }, { id: 'g3', type: 'gulyabani', x: -78, z: 88 },
  { id: 'albasti', type: 'albasti', x: -10, z: -122, unique: true, when: (S) => questStep(S, 'albasti') === 1 },
];

// Görevler: adımlar sırayla. on: hangi olay adımı ilerletir, count: kaç kez. at: haritadaki işaret.
export const QUESTS = {
  kurtlar: {
    title: 'Köyün Derdi', giver: 'muhtar',
    steps: [
      { text: 'Kurtlu Orman\'daki kurtları avla', on: 'kill:kurt', count: 3, at: 'orman' },
      { text: 'Muhtar Rıza\'ya dön', on: 'talk:muhtar', at: 'muhtar' },
    ],
    reward: { gold: 40, xp: 60 },
  },
  degirmenci: {
    title: 'Kayıp Değirmenci', giver: 'ayse',
    steps: [
      { text: 'Değirmene git, Sezgi (R) ile izleri incele', on: 'examine:degirmen_iz', at: 'degirmen' },
      { text: 'İzleri haydut kampına kadar takip et', on: 'talk:yusuf', at: 'kamp' },
      { text: 'Hasan\'ı kurtar', on: 'free:hasan', at: 'kamp' },
      { text: 'Ayşe\'ye müjdeyi ver', on: 'talk:ayse', at: 'ayse' },
    ],
    reward: { gold: 60, xp: 80 },
  },
  bataklik: {
    title: 'Bataklıktaki Fısıltı', giver: 'muhtar',
    steps: [
      { text: 'Bataklıktaki gulyabanileri yok et', on: 'kill:gulyabani', count: 3, at: 'bataklik' },
      { text: 'Bataklıkta Sezgi ile Albastı\'nın izini bul', on: 'examine:tuy', at: 'bataklik' },
      { text: 'Muhtar\'a ne bulduğunu anlat', on: 'talk:muhtar', at: 'muhtar' },
    ],
    reward: { gold: 70, xp: 90 },
  },
  albasti: {
    title: 'Albastı Sözleşmesi', giver: 'muhtar',
    steps: [
      { text: 'Eski Tapınak Harabesi\'ne git', on: 'enter:harabe', at: 'harabe' },
      { text: 'Albastı\'yı yen: mühürleri doğru cevaplarla kır', on: 'kill:albasti', at: 'harabe' },
      { text: 'Kırkpınar\'a dön, Muhtar\'a haber ver', on: 'talk:muhtar', at: 'muhtar' },
    ],
    reward: { gold: 150, xp: 200 },
  },
};

export function questStep(S, id) {
  const q = S.quests[id];
  return q ? (q.done ? -2 : q.step) : -1; // -1: alınmadı, -2: bitti
}

// Konuşmalar. Her düğüm: kim, metin, seçenekler. Seçenek: { text, next, event, start, ask: { theme, ok, fail } }
// "ask" bir bilgi sorusudur: doğru cevap ok düğümüne, yanlış fail düğümüne gider.
export const DIALOG = {
  muhtar_ilk: [
    { who: 'Muhtar Rıza', text: 'Bir gölge avcısı! Yüce Tanrım, dualarımız kabul oldu. Kırkpınar\'a hoş geldin evlat.' },
    { who: 'Muhtar Rıza', text: 'Kötü günler geçiriyoruz. Ormandaki kurtlar azdı, sürüleri basıyor. Geceleri de... sis çöküyor. Sisle birlikte biri geliyor.' },
    { who: 'Muhtar Rıza', text: 'Önce kurtlardan başla. Para az ama yürekten. Ne dersin?', options: [
      { text: 'Kurtları hallederim. (Görevi al)', start: 'kurtlar', next: 'muhtar_kabul' },
      { text: 'Bilgimi ölçmek ister misin? Doğru bilirsem ücret artar.', ask: { theme: 'diyalog', ok: 'muhtar_bilgi_ok', fail: 'muhtar_bilgi_no' } },
    ] },
  ],
  muhtar_kabul: [{ who: 'Muhtar Rıza', text: 'Orman köyün kuzeybatısında. Yolu takip et. Kılıcın keskin olsun!' }],
  muhtar_bilgi_ok: [{ who: 'Muhtar Rıza', text: 'Vay be! Hem kılıç hem akıl. Tamam, ücrete 20 altın ekliyorum. Kurtlar kuzeybatıda.', event: 'bonus:kurtlar', start: 'kurtlar' }],
  muhtar_bilgi_no: [{ who: 'Muhtar Rıza', text: 'Hmm, bilgin biraz paslanmış avcı. Olsun, kılıcın paslanmasın yeter. Kurtlar kuzeybatıda.', start: 'kurtlar' }],
  muhtar_kurt_bekle: [{ who: 'Muhtar Rıza', text: 'Kurtlar hâlâ ormanda uluyor. Kuzeybatıya, yolun sonuna git.' }],
  muhtar_kurt_bitti: [
    { who: 'Muhtar Rıza', text: 'Kurt postları! Sağ ol evlat, çobanlar artık rahat uyur.', event: 'talk:muhtar' },
    { who: 'Muhtar Rıza', text: 'Bir de Değirmenci Ayşe seni arıyordu. Kocası Hasan iki gündür kayıp. Kuyunun yanında bekliyor.' },
  ],
  muhtar_bekle: [{ who: 'Muhtar Rıza', text: 'Ayşe\'nin derdi büyük. Önce ona yardım et, sonra konuşalım.' }],
  muhtar_bataklik: [
    { who: 'Muhtar Rıza', text: 'Hasan\'ı kurtarmışsın! Köy sana minnettar.' },
    { who: 'Muhtar Rıza', text: 'Ama sis her gece biraz daha yaklaşıyor. Güneybatıdaki bataklıktan garip fısıltılar geliyor. Oraya giden kimse dönmedi.', options: [
      { text: 'Bataklığa bakacağım. (Görevi al)', start: 'bataklik', next: 'muhtar_bataklik_ok' },
    ] },
  ],
  muhtar_bataklik_ok: [{ who: 'Muhtar Rıza', text: 'Güneybatı yolu seni bataklığa götürür. Gulyabaniler... dikkat et, yalnız gece değil gündüz de gezerler artık.' }],
  muhtar_bataklik_bekle: [{ who: 'Muhtar Rıza', text: 'Bataklıkta ne buldun? Henüz bir şey yoksa, izleri Sezgi\'nle ara.' }],
  muhtar_albasti: [
    { who: 'Muhtar Rıza', text: 'Albastı... Ninem anlatırdı. Lohusaları, çocukları kaçıran, sisten doğan kadın. Demek masal değilmiş.', event: 'talk:muhtar' },
    { who: 'Muhtar Rıza', text: 'Kuzeydeki eski tapınağın harabesinde yaşar derler. Onu ancak bilgiyle bağlanmış mühürleri kırarak yenebilirsin.', options: [
      { text: 'Albastı\'yı avlayacağım. (Görevi al)', start: 'albasti', next: 'muhtar_albasti_ok' },
    ] },
  ],
  muhtar_albasti_ok: [{ who: 'Muhtar Rıza', text: 'Harabenin önünde eski bir kamp ateşi var. Orada dinlen, iksirlerini doldur. Allah yardımcın olsun.' }],
  muhtar_albasti_bekle: [{ who: 'Muhtar Rıza', text: 'Harabe kuzeyde. Albastı mühürlenince sorularını doğru cevapla, mühür kırılır.' }],
  muhtar_son: [
    { who: 'Muhtar Rıza', text: 'Sis... dağılıyor! Güneşi görüyor musun avcı? Albastı\'yı yendin!', event: 'talk:muhtar' },
    { who: 'Muhtar Rıza', text: 'Kırkpınar seni unutmayacak. Kapımız sana her zaman açık.' },
  ],
  muhtar_sonra: [{ who: 'Muhtar Rıza', text: 'Kırkpınar artık güvende. Bilgi taşlarını topladın mı? Eski tapınağın taşları hâlâ dünyada dağınık.' }],

  ayse_bos: [{ who: 'Değirmenci Ayşe', text: 'Muhtar\'la konuştun mu? Herkesin derdi var bu günlerde...' }],
  ayse_ilk: [
    { who: 'Değirmenci Ayşe', text: 'Avcı! Hasan\'ım iki gündür yok. Değirmene gitti, bir daha dönmedi.' },
    { who: 'Değirmenci Ayşe', text: 'Değirmen nehrin kıyısında, köprüden sonra kuzeydoğuda. Lütfen onu bul!', options: [
      { text: 'Hasan\'ı bulacağım. (Görevi al)', start: 'degirmenci' },
    ] },
  ],
  ayse_bekle: [{ who: 'Değirmenci Ayşe', text: 'Bir haber var mı? Değirmende bir iz bulabildin mi?' }],
  ayse_son: [
    { who: 'Değirmenci Ayşe', text: 'Hasan döndü! Haydutların elinden kurtarmışsın. Bu iyiliğini unutmam!', event: 'talk:ayse' },
  ],
  ayse_sonra: [{ who: 'Değirmenci Ayşe', text: 'Hasan değirmende yine un öğütüyor. Gel bir gün, sana sıcak ekmek yaparım.' }],

  yusuf_ilk: [
    { who: 'Kara Yusuf', text: 'Dur bakalım! Bir gölge avcısı, haa? Değirmenciyi mi arıyorsun? Fidyesi ödenmeden gitmez.', event: 'talk:yusuf' },
    { who: 'Kara Yusuf', text: 'Ama keyfim yerinde. Bana akıllı olduğunu göster, bir bilmece bil; değirmenciyi al git. Bilemezsen kılıçlar konuşur.', options: [
      { text: 'Sorunu sor. (Bilgiyle ikna et)', ask: { theme: 'diyalog', ok: 'yusuf_ikna', fail: 'yusuf_savas' } },
      { text: 'Kılıcımı çekerim. (Savaş)', next: 'yusuf_savas' },
    ] },
  ],
  yusuf_ikna: [{ who: 'Kara Yusuf', text: 'Hah! Bildin. Sözüm söz: değirmenciyi al, ama bir daha yoluma çıkma. Hadi çocuklar, toplanın!', event: 'yusuf:ikna' }],
  yusuf_savas: [{ who: 'Kara Yusuf', text: 'Demek öyle! Çocuklar, şunu bir haklayın!', event: 'yusuf:savas' }],

  hasan_esir: [{ who: 'Değirmenci Hasan', text: 'Avcı! Önce şu haydutları hallet, sonra beni çöz. Çabuk ol!' }],
  hasan_coz: [{ who: 'Değirmenci Hasan', text: 'Kurtuldum! Allah razı olsun. Ayşe\'ye söyle, değirmene dönüyorum!', event: 'free:hasan' }],
  hasan_mutlu: [{ who: 'Değirmenci Hasan', text: 'Değirmen yine dönüyor. Ayşe\'ye selam söyle!' }],

  emine: [{ who: 'Köylü Emine', text: 'Sis geceleri pencerelerden içeri sızıyor. Çocukları dışarı çıkarmıyoruz artık.' }],
  emine2: [{ who: 'Köylü Emine', text: 'Sis kalktı! Çocuklar yine meydanda oynuyor. Sağ ol avcı.' }],
  mehmet: [{ who: 'Köylü Mehmet', text: 'Bilgi taşlarını duydun mu? Eski tapınağın taşları dünyanın dört bir yanına dağılmış. Doğru bilene güç verirmiş.' }],

  tas: [{ who: 'Bilgi Taşı', text: 'Eski yazılar parlıyor. Taş, bilgini sınamak istiyor.', options: [
    { text: 'Taşa dokun. (Soru)', ask: { theme: 'gizem', ok: 'tas_ok', fail: 'tas_no' } },
    { text: 'Sonra gelirim.' },
  ] }],
  tas_ok: [{ who: 'Bilgi Taşı', text: 'Yazılar altın rengine döndü. İçine bir güç akıyor: en yüksek canın ve kılıç hasarın arttı!', event: 'stone' }],
  tas_no: [{ who: 'Bilgi Taşı', text: 'Yazılar söndü. Taş biraz sonra seni yeniden sınayabilir.' }],

  ates: [{ who: 'Kamp Ateşi', text: 'Ateşin başında dinlendin. Canın ve iksirlerin yenilendi, oyun kaydedildi.', event: 'rest' }],
};

// Kişiye göre hangi konuşma açılır.
export function dialogFor(id, S) {
  const k = (q) => questStep(S, q);
  if (id === 'muhtar') {
    if (k('kurtlar') === -1) return 'muhtar_ilk';
    if (k('kurtlar') === 0) return 'muhtar_kurt_bekle';
    if (k('kurtlar') === 1) return 'muhtar_kurt_bitti';
    if (k('degirmenci') !== -2) return 'muhtar_bekle';
    if (k('bataklik') === -1) return 'muhtar_bataklik';
    if (k('bataklik') === 0 || k('bataklik') === 1) return 'muhtar_bataklik_bekle';
    if (k('bataklik') === 2) return 'muhtar_albasti';
    if (k('albasti') === 0 || k('albasti') === 1) return 'muhtar_albasti_bekle';
    if (k('albasti') === 2) return 'muhtar_son';
    return 'muhtar_sonra';
  }
  if (id === 'ayse') {
    if (k('kurtlar') !== -2) return 'ayse_bos';
    if (k('degirmenci') === -1) return 'ayse_ilk';
    if (k('degirmenci') === 3) return 'ayse_son';
    if (k('degirmenci') === -2) return 'ayse_sonra';
    return 'ayse_bekle';
  }
  if (id === 'yusuf') return k('degirmenci') >= 1 ? 'yusuf_ilk' : null;
  if (id === 'hasan') {
    if (k('degirmenci') !== 2) return 'hasan_esir';
    return S.flags.yusuf === 'savas' && !['h1', 'h2', 'reis'].every((e) => S.dead.includes(e)) ? 'hasan_esir' : 'hasan_coz';
  }
  if (id === 'hasan2') return 'hasan_mutlu';
  if (id === 'koylu1') return k('albasti') === -2 ? 'emine2' : 'emine';
  if (id === 'koylu2') return 'mehmet';
  return null;
}

// Sunucuya ulaşılamazsa (çevrimdışı) kullanılan yedek sorular. Bunlar XP vermez.
export const FALLBACK_QUESTIONS = [
  ['RPG kısaltması ne anlama gelir?', 'Rol yapma oyunu', 'Hızlı yarış oyunu', 'Rakip oyuncu grubu', 'Resimli oyun rehberi'],
  ['Tetris\'i kim yaratmıştır?', 'Alexey Pajitnov', 'Shigeru Miyamoto', 'Hideo Kojima', 'Nolan Bushnell'],
  ['The Legend of Zelda serisinde oyuncunun kontrol ettiği karakter kimdir?', 'Link', 'Zelda', 'Ganon', 'Epona'],
  ['Minecraft\'ta gece ortaya çıkan, yaklaşınca patlayan yeşil canavar hangisidir?', 'Creeper', 'Enderman', 'Zombi', 'İskelet'],
  ['Final Fantasy serisini hangi şirket yapmıştır?', 'Square', 'Capcom', 'Konami', 'Bandai'],
  ['Sonic the Hedgehog hangi şirketin maskotudur?', 'Sega', 'Nintendo', 'Sony', 'Atari'],
  ['Super Mario 64 hangi konsol için çıkmıştır?', 'Nintendo 64', 'PlayStation', 'Sega Saturn', 'Super Nintendo'],
  ['"GPU" kısaltması neyi ifade eder?', 'Grafik İşlem Birimi', 'Genel Program Ünitesi', 'Oyun Güç Ünitesi', 'Görüntü Paylaşım Ünitesi'],
];
