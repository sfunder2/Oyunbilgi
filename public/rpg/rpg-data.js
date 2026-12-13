// Gezilebilir 2D RPG prototipinin verisi: harita, karakterler, konuşmalar, sorular.
// Motor (rpg.js) bu dosyayı okur; yeni oda, NPC ya da soru eklemek için yalnızca burası değişir.

export const TILE = 16;

// Harita karakterleri:
//  # duvar  B kitaplık  T masa  . tahta zemin  r halı  , çimen  v uzun çimen  f çiçek
//  ~ su  t ağaç  = taş yol
export const MAP = [
  '################tttttttttttttttt',
  '#BBBB#BBBB#BBBB#t,,,,,,f,,,,,,,t',
  '#..............#t,vvv,,,,,,~~~,t',
  '#..............#t,vvv,,,,,,~~~,t',
  '#...TT.........#t,,,,,,f,,,~~,,t',
  '#...TT...rrrr..#t,,,,,,,,,,,,,,t',
  '#........rrrr..====,,,,,,vvvv,,t',
  '#........rrrr..====,,,,,,vvvv,,t',
  '#..............#t,,,f,,,,vvvv,,t',
  '#.BB.......BB..#t,,,,,,,,,,,,,,t',
  '#..............#t,,,,,tt,,,,f,,t',
  '#..............#t,vv,,tt,,,,,,,t',
  '#..............#t,vv,,,,,,,,,,,t',
  '#....rrrrrr....#t,,,,,,,f,,,,,,t',
  '#....rrrrrr....#t,,,~~,,,,,vv,,t',
  '#..............#t,,,~~,,,,,vv,,t',
  '################tttttttttttttttt',
];

export const SOLID = new Set(['#', 'B', 'T', '~', 't']);

export const START = { x: 7, y: 11, dir: 'up' };

// Haritadaki kişiler ve nesneler. talk: konuşma anahtarı (aşağıdaki DIALOG).
export const ENTITIES = [
  { id: 'baykus', kind: 'owl', x: 6, y: 4, talk: 'baykus', solid: true },
  { id: 'kayit', kind: 'save', x: 12, y: 3, talk: 'kayit', solid: true },
  { id: 'tabela', kind: 'sign', x: 18, y: 5, talk: 'tabela', solid: true },
  { id: 'kurbaga', kind: 'frog', x: 26, y: 7, talk: 'kurbaga', solid: true, battle: 'hafiz' },
];

// Konuşmalar. Her sayfa: { who, text } ya da seçimli { who, text, choices:[...], pick:'bayrak' }.
// Fonksiyon olan konuşmalar oyuncunun bayraklarına (flags) göre değişir.
export const DIALOG = {
  baykus(flags) {
    if (flags.kurbaga === 'affedildi') return [
      { who: 'Baykuş Bilge', text: 'Hafız Kurbağa\'yı affetmişsin. Şimdi bahçede herkese bilmece soruyor.' },
      { who: 'Baykuş Bilge', text: 'Bilgi, kılıçtan daha uzun yaşar. Bunu unutma.' },
    ];
    if (flags.kurbaga === 'yenildi') return [
      { who: 'Baykuş Bilge', text: 'Bahçe çok sessiz artık…' },
      { who: 'Baykuş Bilge', text: 'Her soruyu bilmek, her savaşı kazanmak zorunda olduğun anlamına gelmez.' },
    ];
    if (flags.kitap) return [
      { who: 'Baykuş Bilge', text: 'Kitap hâlâ sende mi? Kurbağaya KONUŞ menüsünden ver.' },
    ];
    return [
      { who: 'Baykuş Bilge', text: 'Hoş geldin, yolcu. Burası Oyunbilgi Kütüphanesi.' },
      { who: 'Baykuş Bilge', text: 'Bahçedeki Hafız Kurbağa bütün cevaplarını unuttu ve sinirli. Yanına giden herkese soru fırlatıyor.' },
      { who: 'Baykuş Bilge', text: 'Onunla dövüşebilirsin… ya da ona yardım edebilirsin. Bu kitabı ister misin?', choices: ['Al', 'Gerek yok'], pick: 'kitapSecim' },
    ];
  },
  kitapSecim: {
    0: [{ who: '', text: 'Eski Oyunlar Ansiklopedisi\'ni aldın.', set: { kitap: true } }],
    1: [{ who: 'Baykuş Bilge', text: 'Peki. Fikrini değiştirirsen buradayım.' }],
  },
  kayit(flags) {
    return [
      { who: '', text: 'Raflardaki kitapların kokusu sana güç veriyor.' },
      { who: '', text: 'Canın doldu. İlerlemen kaydedildi.', save: true },
    ];
  },
  tabela() {
    return [{ who: '', text: '"BAHÇE. Hafız Kurbağa\'yı uyandırmayın. Uyandırırsanız soruları bilin."' }];
  },
  kurbaga(flags) {
    if (flags.kurbaga === 'affedildi') return [
      { who: 'Hafız Kurbağa', text: 'Vırak! Bil bakalım: Pac-Man\'in kırmızı hayaleti kim? …Blinky! Hatırladım!' },
    ];
    return [
      { who: 'Hafız Kurbağa', text: 'Vıraaak! Cevaplarımı sen mi aldın?!' },
    ];
  },
};

// Savaşlar. Soru satırı: [soru, doğru, yanlış, yanlış, yanlış] (sunucudaki soru bankasıyla aynı biçim).
export const BATTLES = {
  hafiz: {
    name: 'Hafız Kurbağa',
    hp: 30,
    intro: 'Hafız Kurbağa yoluna zıpladı!',
    idle: [
      'Hafız Kurbağa bir şey hatırlamaya çalışıyor.',
      'Hafız Kurbağa dilini şaklatıyor. Havada soru işaretleri uçuşuyor.',
      'Hafız Kurbağa "Cevap neydi, cevap neydi…" diye mırıldanıyor.',
      'Kütüphane kokusu bahçeye kadar geliyor.',
    ],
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
    win: { gold: 15, xp: 20 },
    spare: { gold: 12, xp: 0 },
  },
};

export const ITEMS = [
  { id: 'cay', name: 'Demli Çay', heal: 10, count: 2 },
  { id: 'simit', name: 'Simit', heal: 6, count: 1 },
];

export const PLAYER = { name: 'Yolcu', hp: 20, lv: 1 };
