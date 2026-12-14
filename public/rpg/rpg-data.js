// Gezilebilir 2D RPG'nin verisi: haritalar, kişiler, konuşmalar, savaşlar, sorular.
// Motor (rpg.js) bu dosyayı okur; yeni oda, NPC ya da soru eklemek için çoğunlukla yalnızca burası değişir.
//
// Hikâye: "Unutuş Gölgesi" oyun tarihini siliyor. Kütüphaneci Baykuş seni yola çıkarır. Üç Bilgi Taşı'nı
// (Hafız Kurbağa, Kartuş Böceği, Pikselli Yarasa) toplayıp mağaranın dibindeki mor kapıdan Gölge'nin salonuna girersin.
// Her savaş ya dövüşerek (BİL) ya da barışla (KONUŞ → AFFET) biter; son, seçimlerine göre değişir.

export const TILE = 16;

// Döşemeler:  # duvar  B kitaplık  T masa  . tahta  r halı  , çimen  v uzun çimen  f çiçek  ~ su  t ağaç
//  = taş yol  s toprak yol  b köprü  F çit  H ev duvarı  _ pencere  D ev kapısı  R çatı  m pazar tezgâhı  o kuyu
//  W kaya  c mağara zemini  C kristal  x meşale  Z mağara ağzı  Q mor geçit  P sütun  u salon zemini  K mor halı
export const SOLID = new Set(['#', 'B', 'T', '~', 't', 'F', 'H', '_', 'D', 'R', 'm', 'o', 'W', 'C', 'x', 'P']);
// Işık veren döşemeler (karanlık haritalarda): yarıçap, renk
export const LIGHTS = { x: { r: 46, color: 'rgba(255,170,80,' }, C: { r: 30, color: 'rgba(110,210,255,' }, Q: { r: 34, color: 'rgba(170,110,255,' } };

export const MAPS = {
  bahce: {
    name: 'Oyunbilgi Kütüphanesi ve Bahçe',
    rows: [
      '################tttttttttttttttt',
      '#BBBB#BBBB#BBBB#t,,,,,,f,,,,,,,t',
      '#..............#t,vvv,,,,,,~~~,t',
      '#..............#t,vvv,,,,,,~~~,t',
      '#...TT.........#t,,,,,,f,,,~~,,t',
      '#...TT...rrrr..#t,,,,,,,,,,,,,,t',
      '#........rrrr..=================',
      '#........rrrr..=================',
      '#..............#t,,,f,,,,vvvv,,t',
      '#.BB.......BB..#t,,,,,,,,vvvv,,t',
      '#..............#t,,,,,tt,,,,f,,t',
      '#..............#t,vv,,tt,,,,,,,t',
      '#..............#t,vv,,,,,,,,,,,t',
      '#....rrrrrr....#t,,,,,,,f,,,,,,t',
      '#....rrrrrr....#t,,,~~,,,,,vv,,t',
      '#..............#t,,,~~,,,,,vv,,t',
      '################tttttttttttttttt',
    ],
    particles: 'dust', battleBg: 'garden',
    doors: [{ x: 31, y: 6, h: 2, to: 'koy', tx: 1, ty: 8, dir: 'right', need: 'kurbaga', msg: 'Hafız Kurbağa yolu kapatıyor. Önce onunla konuş.' }],
    entities: [
      { id: 'baykus', kind: 'owl', x: 6, y: 4, talk: 'baykus' },
      { id: 'kayit1', kind: 'save', x: 12, y: 3, talk: 'kayit' },
      { id: 'tabela1', kind: 'sign', x: 18, y: 5, talk: 'tabelaBahce' },
      { id: 'kurbaga', kind: 'frog', x: 28, y: 6, talk: 'kurbaga', battle: 'hafiz', hideIf: (f) => f.kurbaga === 'yenildi' },
    ],
  },
  koy: {
    name: 'Retro Köyü',
    rows: [
      'tttttttttttttttttttttWWWWWWWWt',
      't,,,,,,,,,,,,,,,,,,,,WWWWZWWWt',
      't,RRRRR,,,,,RRRRRR,,,,,,,s,,,t',
      't,RRRRR,,f,,RRRRRR,,f,,,,s,,,t',
      't,H_D_H,,,,,H_HD_H,,,,,,,s,,,t',
      't,,,s,,,,,,,,,,s,,,,,,,,,s,,,t',
      't,,,ssssssssssssssssssssss,,,t',
      't,,,,,,,,,,,s,,,,,,,,,,,,,,,,t',
      'sssssssssssssos,,,mm,,,,,,,,,t',
      'sssssssssssssss,,,,s,,,,,,,,,t',
      't,,,,,,,,,,,s,,,,,,s,,,,,f,,,t',
      't,FFFFF,,,,,s,,,,,,s,,,,,,,,,t',
      't,F,,,F,,,,,ssssssss,,,,,,,,,t',
      't,F,f,F,,,,,,,,,,,,,,,~~~~,,,t',
      't,F,,,F,,,,f,,,,,,,,,~~~~~,,,t',
      't,FF,FF,,,,,,,,,,,,,,,~~~,,,,t',
      't,,,,,,,,,,,,,,,,,,,,,,,,,,,,t',
      'tttttttttttttttttttttttttttttt',
    ],
    tint: 'rgba(255,140,60,0.10)', particles: 'fireflies', battleBg: 'village',
    doors: [
      { x: 0, y: 8, h: 2, to: 'bahce', tx: 30, ty: 6, dir: 'left' },
      { x: 25, y: 1, to: 'magara', tx: 11, ty: 15, dir: 'up', need: 'bocek', msg: 'Kartuş Böceği mağaranın ağzını tutuyor.' },
    ],
    entities: [
      { id: 'muhtar', kind: 'elder', x: 6, y: 5, talk: 'muhtar' },
      { id: 'nergis', kind: 'shop', x: 20, y: 8, talk: 'nergis' },
      { id: 'ece', kind: 'kid', x: 10, y: 10, talk: 'ece' },
      { id: 'pisi', kind: 'cat', x: 4, y: 13, talk: 'pisi' },
      { id: 'kayit2', kind: 'save', x: 14, y: 7, talk: 'kayit' },
      { id: 'tabela2', kind: 'sign', x: 2, y: 7, talk: 'tabelaKoy' },
      { id: 'bocek', kind: 'beetle', x: 25, y: 3, talk: 'bocek', battle: 'bocek', hideIf: (f) => f.bocek === 'yenildi' },
    ],
  },
  magara: {
    name: 'Yankı Mağarası',
    rows: [
      'WWWWWWWWWWWQWWWWWWWWWWWW',
      'WWWWxWWWWWWcWWWWWxWWWWWW',
      'WWccccccccccccccccccccWW',
      'WWcCccccccccccccccccCcWW',
      'WWccccWWWWccccWWWWccccWW',
      'WWccccWWWWccccWWWWccccWW',
      'WxccccccccccccccccccccxW',
      'WWcccc~~~~cccc~~~~ccccWW',
      'WWcccc~~~~cccc~~~~ccccWW',
      'WWccccccccccccccccccccWW',
      'WWcCccWWccccccccWWccCcWW',
      'WWccccWWccccccccWWccccWW',
      'WxccccccccccccccccccccxW',
      'WWccccccccccccccccccccWW',
      'WWWWWWWWWWccccWWWWWWWWWW',
      'WWWWWWWWWWccccWWWWWWWWWW',
      'WWWWWWWWWWccccWWWWWWWWWW',
      'WWWWWWWWWWccccWWWWWWWWWW',
    ],
    dark: 0.8, particles: 'sparks', battleBg: 'cave',
    doors: [
      { x: 10, y: 17, w: 4, to: 'koy', tx: 25, ty: 2, dir: 'down' },
      { x: 11, y: 0, to: 'taht', tx: 7, ty: 11, dir: 'up', need: 'yarasa', msg: 'Mor geçit kapalı. Üç Bilgi Taşı gerekiyor.' },
    ],
    entities: [
      { id: 'yarasa', kind: 'bat', x: 11, y: 9, talk: 'yarasa', battle: 'yarasa', hideIf: (f) => f.yarasa === 'yenildi' },
      { id: 'kayit3', kind: 'save', x: 19, y: 12, talk: 'kayit' },
      { id: 'tabela3', kind: 'sign', x: 3, y: 13, talk: 'tabelaMagara' },
    ],
  },
  taht: {
    name: 'Unutuş Salonu',
    rows: [
      '################',
      '#uuuuuuuuuuuuuu#',
      '#uPuuuuuuuuuuPu#',
      '#uuuuuuKKuuuuuu#',
      '#uPuuuuKKuuuuPu#',
      '#uuuuuuKKuuuuuu#',
      '#uPuuuuKKuuuuPu#',
      '#uuuuuuKKuuuuuu#',
      '#uPuuuuKKuuuuPu#',
      '#uuuuuuKKuuuuuu#',
      '#uuuuuuKKuuuuuu#',
      '#uuuuuuKKuuuuuu#',
      '#######KK#######',
      '#######QQ#######',
    ],
    dark: 0.55, particles: 'sparks', battleBg: 'throne',
    doors: [{ x: 7, y: 13, w: 2, to: 'magara', tx: 11, ty: 2, dir: 'down' }],
    entities: [
      { id: 'golge', kind: 'shadow', x: 7, y: 3, w: 2, talk: 'golge', battle: 'golge', hideIf: (f) => !!f.golge },
    ],
  },
};

export const START = { map: 'bahce', x: 7, y: 11, dir: 'up' };

const tas = (f) => ['kurbaga', 'bocek', 'yarasa'].filter((k) => f[k]).length;
const affedilen = (f) => ['kurbaga', 'bocek', 'yarasa'].filter((k) => f[k] === 'affedildi').length;
export const STONES = tas;

// Konuşmalar. Sayfa: { who, text } · seçimli: { who, text, choices:[…], pick:'anahtar' }
// set: bayrak koy · give: { gold, item } · save: kaydet ve canı doldur.
// Fonksiyon olan konuşmalar oyuncunun durumuna (P: bayraklar, altın, çanta) göre değişir.
export const DIALOG = {
  baykus(P) {
    const f = P.flags;
    if (f.son) return [
      { who: 'Baykuş Bilge', text: f.son === 'baris' ? 'Gölge bile sonunda hatırlamayı seçti. Senin sayende raflar yeniden dolu.' : f.son === 'sessiz' ? 'Gölge gitti… ama onunla birlikte bazı hikâyeler de sustu.' : 'Bazılarını affettin, bazılarını yendin. Tarih de böyle yazılır.' },
      { who: 'Baykuş Bilge', text: 'Hikâye bitti, ama sorular hiç bitmez. İstersen kaydı silip baştan oyna, bu sefer başka bir yol seç.' },
    ];
    if (!f.gorev) return [
      { who: 'Baykuş Bilge', text: 'Hoş geldin, yolcu. Burası Oyunbilgi Kütüphanesi. Ya da… eskiden öyleydi.' },
      { who: 'Baykuş Bilge', text: 'Unutuş Gölgesi denen bir şey oyun tarihini siliyor. Raflardaki kitapların yarısı bembeyaz kaldı.' },
      { who: 'Baykuş Bilge', text: 'Gölge\'nin salonuna girmek için üç Bilgi Taşı lazım. Biri bahçedeki Hafız Kurbağa\'da, biri Retro Köyü\'nde, biri mağarada.' },
      { who: 'Baykuş Bilge', text: 'Her bekçiyi bilginle yenebilirsin… ya da onlara yardım edebilirsin. Bu kitabı ister misin?', choices: ['Al', 'Gerek yok'], pick: 'kitapSecim', set: { gorev: true } },
    ];
    const n = tas(f);
    if (n === 0) return [{ who: 'Baykuş Bilge', text: f.kitap ? 'Kitap hâlâ sende mi? Kurbağaya KONUŞ menüsünden verebilirsin.' : 'Bahçedeki Hafız Kurbağa ilk taşı tutuyor. Doğu kapısının önünde.' }];
    if (n < 3) return [{ who: 'Baykuş Bilge', text: `${n} taşın var. Doğudaki Retro Köyü\'nde Muhtar Pikselbey sana yol gösterir.` }];
    return [{ who: 'Baykuş Bilge', text: 'Üç taş da sende! Mağaranın dibindeki mor geçit artık açılır. Kendine iyi bak.' }];
  },
  kitapSecim: {
    0: [{ who: '', text: 'Eski Oyunlar Ansiklopedisi\'ni aldın.', set: { kitap: true } }],
    1: [{ who: 'Baykuş Bilge', text: 'Peki. Fikrini değiştirirsen buradayım.' }],
  },
  kayit() {
    return [
      { who: '', text: 'Yıldızın ışığı içini ısıtıyor.' },
      { who: '', text: 'Canın doldu. İlerlemen kaydedildi.', save: true },
    ];
  },
  tabelaBahce: () => [{ who: '', text: '"BAHÇE. Doğu kapısı Retro Köyü\'ne çıkar. Hafız Kurbağa\'yı uyandırmayın; uyandırırsanız soruları bilin."' }],
  tabelaKoy: () => [{ who: '', text: '"RETRO KÖYÜ · Nüfus: 8 bit. Kuyuya bozuk para atmayın, kartuş üflemeyin."' }],
  tabelaMagara: () => [{ who: '', text: '"YANKI MAĞARASI. Burada söylenen her cevap üç kez geri döner. Yanlışlar da."' }],
  kurbaga(P) {
    if (P.flags.kurbaga === 'affedildi') return [{ who: 'Hafız Kurbağa', text: 'Vırak! Bil bakalım: Pac-Man\'in kırmızı hayaleti kim? …Blinky! Hatırladım! Geçebilirsin, dostum.' }];
    return [{ who: 'Hafız Kurbağa', text: 'Vıraaak! Cevaplarımı sen mi aldın?! Bu taşı kimseye vermem!' }];
  },
  muhtar(P) {
    const f = P.flags, n = tas(f);
    if (f.son) return [{ who: 'Muhtar Pikselbey', text: 'Köy yeniden renklendi. Çocuklar kartuş üflemeyi bile hatırladı, hah!' }];
    if (!f.muhtar) return [
      { who: 'Muhtar Pikselbey', text: 'Bir yolcu! Hem de kütüphaneden. Baykuş seni yolladı, değil mi?' },
      { who: 'Muhtar Pikselbey', text: 'Gölge her gece köyden bir şey siliyor. Dün kuyunun adı gitti. Bugün Ece en sevdiği oyunun adını hatırlamıyor.' },
      { who: 'Muhtar Pikselbey', text: 'Mağaranın ağzında Kartuş Böceği bekliyor. Tozdan çıldırmış. Onu geçersen mağarada son taşı bulursun.' },
      { who: 'Muhtar Pikselbey', text: 'Nergis\'in tezgâhından çay ve simit al. Mağara uzun, yarasa da huysuzdur.', set: { muhtar: true } },
    ];
    if (n >= 3) return [{ who: 'Muhtar Pikselbey', text: 'Üç taş! Gölge\'nin salonu mor geçidin ardında. Unutma: Gölge de bir zamanlar bir hikâyeydi.' }];
    return [{ who: 'Muhtar Pikselbey', text: `${n} taşın var. Böcek mağaranın ağzında, yarasa da içeride.` }];
  },
  nergis(P) {
    return [{ who: 'Nergis', text: `Hoş geldin! Taze çay 6, simit 4 altın. Sende ${P.gold} altın var.`, choices: ['Çay', 'Simit', 'Sağ ol'], pick: 'alisveris' }];
  },
  alisveris(P, i) {
    if (i === 2) return [{ who: 'Nergis', text: 'Yolun açık olsun!' }];
    const item = i === 0 ? { id: 'cay', price: 6 } : { id: 'simit', price: 4 };
    if (P.gold < item.price) return [{ who: 'Nergis', text: 'Altının yetmiyor, canım. Bekçilerden biraz altın kazan, gel.' }];
    return [{ who: 'Nergis', text: i === 0 ? 'Buyur, ince belli bardakta demli çay.' : 'Buyur, susamlı, sıcacık.', give: { gold: -item.price, item: item.id } }];
  },
  ece(P) {
    const lines = [
      'Biliyor musun? Game Boy\'un ilk yeşil ekranı aslında dört tonluydu!',
      'Muhtar dedem her şeyi bilir ama oyunların adını karıştırır. Mario\'ya "Marko" diyor.',
      'Yarasa yanlış cevapları sever. Doğru bilirsen saldırısı kısalıyor, gördüm!',
      'Savaşta "KONUŞ"u denedin mi? Bazen dövüşmek zorunda değilsin.',
    ];
    P.flags.eceSay = ((P.flags.eceSay || 0) + 1) % lines.length;
    return [{ who: 'Ece', text: lines[P.flags.eceSay] }];
  },
  pisi: () => [{ who: '', text: 'Kedi sana bakıp uzun uzun esniyor. Sonra kuyruğuyla mağarayı gösteriyor.' }],
  bocek(P) {
    if (P.flags.bocek === 'affedildi') return [{ who: 'Kartuş Böceği', text: 'Bzzt. Tozum alındı, pinlerim parlıyor. Mağarada dikkatli ol, yarasa çok gürültücü.' }];
    return [{ who: 'Kartuş Böceği', text: 'BZZT! Kim üfledi beni?! Kimse geçemez! Önce konsollarını say bakalım!' }];
  },
  yarasa(P) {
    if (P.flags.yarasa === 'affedildi') return [{ who: 'Pikselli Yarasa', text: 'Ii-iik! Artık karanlıktan korkmuyorum. Mor geçit kuzeyde.' }];
    return [{ who: 'Pikselli Yarasa', text: 'İİİK! Karanlıkta korku hikâyeleri anlatırım! Dinlemezsen ısırırım!' }];
  },
  golge(P) {
    return [
      { who: 'Unutuş Gölgesi', text: '…Bir yolcu. Taşlarla. Ne kadar da… sıkıcı.' },
      { who: 'Unutuş Gölgesi', text: 'Hikâyeler biter, oyunlar unutulur, sunucular kapanır. Ben sadece bunu hızlandırıyorum.' },
      { who: 'Unutuş Gölgesi', text: affedilen(P.flags) === 3 ? 'Bekçilerin hepsi seni sevmiş. Belki… bir şey hatırlatabilirsin bana. Ama önce dayan!' : 'Bakalım ne kadarını hatırlıyorsun!' },
    ];
  },
};

// Bitiş konuşmaları (Gölge savaşından sonra)
export function ENDING(P) {
  const f = P.flags, peace = f.golge === 'affedildi';
  const all = peace && affedilen(f) === 3;
  f.son = all ? 'baris' : peace ? 'denge' : 'sessiz';
  if (all) return [
    { who: 'Unutuş Gölgesi', text: 'Blinky… Jumpman… Alucard… Hepsini… hatırlıyorum.' },
    { who: 'Unutuş Gölgesi', text: 'Ben bir zamanlar kimsenin bitirmediği bir oyundum. Unutulmak istemedim, o yüzden her şeyi unutturdum.' },
    { who: '', text: 'Gölge yumuşak bir ışığa dönüşüyor. Kütüphanenin bembeyaz sayfalarına yazılar geri akıyor.' },
    { who: '', text: 'BARIŞ SONU · Herkesi affettin. Oyun tarihi geri döndü, Gölge de artık bir hikâye.' },
  ];
  if (peace) return [
    { who: 'Unutuş Gölgesi', text: 'Bazılarını affettin, bazılarını yendin. Belki ben de… biraz hatırlanabilirim.' },
    { who: '', text: 'Gölge dağılıyor. Sayfaların çoğu geri geliyor, ama bazı satırlar silik kalıyor.' },
    { who: '', text: 'DENGE SONU · Yolunu hem bilgiyle hem merhametle açtın.' },
  ];
  return [
    { who: 'Unutuş Gölgesi', text: 'Demek… böyle bitiyor. Unutulan… ben oluyorum.' },
    { who: '', text: 'Gölge sessizce yok oluyor. Kütüphane geri geliyor, ama bahçe her zamankinden sessiz.' },
    { who: '', text: 'SESSİZ SON · Bilgin her savaşı kazandı. Başka bir yol var mıydı?' },
  ];
}

// Savaşlar. Soru satırı: [soru, doğru, yanlış, yanlış, yanlış] (sunucudaki soru bankasıyla aynı biçim).
// patterns: düşman sırasında kullanılan saldırı desenleri (rain, fly, ring, bounce, laser, spiral).
export const BATTLES = {
  hafiz: {
    name: 'Hafız Kurbağa', sprite: 'frog', hp: 30, flag: 'kurbaga', bg: 'garden', patterns: ['rain', 'fly'],
    intro: 'Hafız Kurbağa yoluna zıpladı!',
    idle: ['Hafız Kurbağa bir şey hatırlamaya çalışıyor.', 'Hafız Kurbağa dilini şaklatıyor. Havada soru işaretleri uçuşuyor.', 'Hafız Kurbağa "Cevap neydi, cevap neydi…" diye mırıldanıyor.'],
    calm: 'Hafız Kurbağa artık sana kızgın değil gibi.',
    acts: [
      { id: 'ogret', label: 'Öğret', text: 'Bir soruyu birlikte çözmeyi teklif ettin.', question: true, mercy: 45 },
      { id: 'selam', label: 'Selamla', text: 'Kurbağaya kibarca selam verdin. Biraz şaşırdı.', mercy: 15, once: true },
      { id: 'kitap', label: 'Kitap ver', text: 'Ansiklopediyi uzattın. Kurbağa sayfaları hevesle karıştırıyor!', mercy: 60, needs: 'kitap', once: true },
    ],
    questions: [
      ['Pac-Man\'deki kırmızı hayaletin adı nedir?', 'Blinky', 'Pinky', 'Inky', 'Clyde'],
      ['Minecraft\'ta Nether geçidi hangi bloktan yapılır?', 'Obsidiyen', 'Elmas', 'Taş', 'Kum'],
      ['Tetris\'i kim yaratmıştır?', 'Alexey Pajitnov', 'Shigeru Miyamoto', 'Hideo Kojima', 'Nolan Bushnell'],
      ['Sonic the Hedgehog hangi şirketin maskotudur?', 'Sega', 'Nintendo', 'Sony', 'Atari'],
      ['Donkey Kong\'da Mario\'nun ilk adı neydi?', 'Jumpman', 'Luigi', 'Mr. Video', 'Plumber'],
      ['Street Fighter II hangi şirketin oyunudur?', 'Capcom', 'Namco', 'SNK', 'Konami'],
      ['Sega Genesis Japonya\'da hangi adla satıldı?', 'Mega Drive', 'Master System', 'Saturn', 'Game Gear'],
      ['Half-Life serisinin sessiz kahramanı kimdir?', 'Gordon Freeman', 'Alyx Vance', 'Barney Calhoun', 'G-Man'],
    ],
    win: { gold: 15, xp: 20 }, spare: { gold: 12, xp: 12 },
  },
  bocek: {
    name: 'Kartuş Böceği', sprite: 'beetle', hp: 40, flag: 'bocek', bg: 'village', patterns: ['bounce', 'rain', 'laser'],
    intro: 'Kartuş Böceği pinlerini şakırdatarak saldırıya geçti!',
    idle: ['Kartuş Böceği tozunu silkeliyor. Ortalık toz duman.', 'Böcek "Bzzt! Kaydın silindi!" diye bağırıyor.', 'Kartuş Böceği yerinde titriyor. Biri onu üflemiş olmalı.'],
    calm: 'Kartuş Böceği sakinleşti, pinleri parlıyor.',
    acts: [
      { id: 'ogret', label: 'Konsol say', text: 'Birlikte eski konsolları saymayı önerdin.', question: true, mercy: 40 },
      { id: 'temizle', label: 'Tozunu al', text: 'Kartuşun pinlerini nazikçe sildin. Böcek mutlulukla vızıldadı.', mercy: 35, once: true },
      { id: 'ufle', label: 'Üfle', text: 'Kartuşa üfledin. Böcek: "Bunun işe yaradığı hiç kanıtlanmadı!" diye kızdı.', mercy: -10, once: true },
    ],
    questions: [
      ['NES Japonya\'da hangi adla satıldı?', 'Famicom', 'Super Famicom', 'Mega Drive', 'PC Engine'],
      ['İlk Game Boy hangi yıl çıktı?', '1989', '1985', '1992', '1995'],
      ['Atari 2600 hangi yıl piyasaya çıktı?', '1977', '1972', '1982', '1986'],
      ['PlayStation 2 ilk olarak hangi yıl çıktı?', '2000', '1998', '2002', '2004'],
      ['Nintendo 64 oyunları hangi ortamda satılırdı?', 'Kartuş', 'CD', 'DVD', 'Disket'],
      ['Sega Dreamcast Japonya\'da hangi yıl çıktı?', '1998', '1995', '2000', '2002'],
      ['Nintendo Switch hangi yıl çıktı?', '2017', '2015', '2016', '2019'],
      ['Xbox konsollarını hangi şirket üretir?', 'Microsoft', 'Sony', 'Sega', 'Nintendo'],
    ],
    win: { gold: 22, xp: 30 }, spare: { gold: 18, xp: 18 },
  },
  yarasa: {
    name: 'Pikselli Yarasa', sprite: 'bat', hp: 45, flag: 'yarasa', bg: 'cave', patterns: ['ring', 'fly', 'spiral'],
    intro: 'Karanlıktan Pikselli Yarasa fırladı!',
    idle: ['Yarasa tavanda ters asılıp korku hikâyesi fısıldıyor.', 'Yankı: "…yanlış… yanlış… yanlış…"', 'Pikselli Yarasa kanatlarını çırpınca ekran bir an titredi.'],
    calm: 'Pikselli Yarasa artık titremiyor. Karanlıkta yalnız olmadığını anladı.',
    acts: [
      { id: 'ogret', label: 'Hikâye çöz', text: 'Yarasanın korku hikâyesinin sonunu birlikte bulmayı önerdin.', question: true, mercy: 40 },
      { id: 'isik', label: 'Işık tut', text: 'Elini kaldırıp kristalin ışığını yansıttın. Yarasa önce kaçtı, sonra merakla yaklaştı.', mercy: 30, once: true },
      { id: 'dinle', label: 'Dinle', text: 'Yarasanın uzun, karışık hikâyesini sonuna kadar dinledin.', mercy: 25, once: true },
    ],
    questions: [
      ['İlk Resident Evil oyunu hangi yıl çıktı?', '1996', '1993', '1999', '2002'],
      ['İlk Silent Hill oyununu hangi şirket yayımladı?', 'Konami', 'Capcom', 'Square', 'Sega'],
      ['Castlevania\'da Dracula\'nın oğlunun adı nedir?', 'Alucard', 'Simon', 'Trevor', 'Richter'],
      ['Five Nights at Freddy\'s\'te oyuncu nerede gece bekçisidir?', 'Pizza restoranında', 'Hastanede', 'Okulda', 'Otelde'],
      ['Minecraft\'ta yaklaşınca patlayan yeşil yaratık hangisidir?', 'Creeper', 'Zombie', 'Enderman', 'Skeleton'],
      ['Dead Space serisinin kahramanı kimdir?', 'Isaac Clarke', 'Leon Kennedy', 'Alan Wake', 'Chris Redfield'],
      ['Alan Wake oyununda Alan\'ın mesleği nedir?', 'Yazar', 'Polis', 'Doktor', 'Gazeteci'],
      ['Amnesia: The Dark Descent\'i hangi stüdyo geliştirdi?', 'Frictional Games', 'Red Barrels', 'Bloober Team', 'Supermassive Games'],
    ],
    win: { gold: 28, xp: 40 }, spare: { gold: 22, xp: 24 },
  },
  golge: {
    name: 'Unutuş Gölgesi', sprite: 'shadow', hp: 70, flag: 'golge', bg: 'throne', boss: true,
    patterns: ['spiral', 'laser', 'ring', 'rain'],
    intro: 'Unutuş Gölgesi salonu karanlığa boğdu!',
    idle: ['Gölge\'nin içinden silinmiş oyun adları fısıldanıyor.', 'Salonun duvarlarındaki yazılar bir görünüp bir kayboluyor.', 'Gölge: "Kimse ikinci bölümü bitirmedi. Kimse."'],
    calm: 'Gölge kıpırdamadan sana bakıyor. Bir şey hatırlamak üzere.',
    acts: [
      { id: 'ogret', label: 'Hatırlat', text: 'Gölge\'ye unuttuğu bir oyunu hatırlatmaya çalıştın.', question: true, mercy: 30 },
      { id: 'taslar', label: 'Taşları göster', text: 'Üç Bilgi Taşı\'nı havaya kaldırdın. Işıkları Gölge\'nin içine işledi.', mercy: 30, once: true },
      { id: 'dostlar', label: 'Dostları an', text: 'Kurbağayı, böceği ve yarasayı anlattın. Gölge ilk kez sustu.', mercy: 35, once: true, needsAllSpared: true },
    ],
    questions: [
      ['The Witcher serisinin ana kahramanı kimdir?', 'Geralt', 'Ciri', 'Dandelion', 'Yennefer'],
      ['Portal\'daki yapay zekânın adı nedir?', 'GLaDOS', 'SHODAN', 'HAL 9000', 'Cortana'],
      ['Hollow Knight\'ı hangi stüdyo geliştirdi?', 'Team Cherry', 'Supergiant Games', 'Motion Twin', 'Moon Studios'],
      ['Dark Souls serisini hangi stüdyo geliştirdi?', 'FromSoftware', 'Capcom', 'PlatinumGames', 'Team Ninja'],
      ['"The cake is a lie" sözü hangi oyundan çıktı?', 'Portal', 'Half-Life 2', 'BioShock', 'Fallout 3'],
      ['Halo\'daki Master Chief\'in asıl adı nedir?', 'John-117', 'Noble Six', 'Avery Johnson', 'Jameson Locke'],
      ['Stardew Valley\'i tek başına geliştiren kişi kimdir?', 'Eric Barone', 'Markus Persson', 'Edmund McMillen', 'Lucas Pope'],
      ['Minecraft\'ı ilk olarak kim geliştirdi?', 'Markus Persson', 'Gabe Newell', 'Hideo Kojima', 'Shigeru Miyamoto'],
      ['Mario\'nun kardeşinin adı nedir?', 'Luigi', 'Wario', 'Toad', 'Yoshi'],
      ['The Legend of Zelda: Breath of the Wild hangi yıl çıktı?', '2017', '2015', '2019', '2020'],
      ['Grand Theft Auto serisinin yayıncısı hangisidir?', 'Rockstar Games', 'Ubisoft', 'Electronic Arts', 'Bethesda'],
      ['BioShock oyunu hangi su altı şehrinde geçer?', 'Rapture', 'Columbia', 'Atlantis', 'Aquarion'],
    ],
    win: { gold: 50, xp: 80 }, spare: { gold: 40, xp: 0 },
  },
};

export const ITEMS = [
  { id: 'cay', name: 'Demli Çay', heal: 10, count: 2 },
  { id: 'simit', name: 'Simit', heal: 6, count: 1 },
];

export const PLAYER = { name: 'Yolcu', hp: 20, lv: 1 };
// Seviye eşikleri: toplam XP
export const LEVELS = [0, 20, 50, 90, 150, 230];
