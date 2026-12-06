'use strict';
// Oyun odaklı soru bankası. Her soruda 4 şık var, "answer" doğru şıkkın sırası (0'dan başlar).
// Yeni soru eklemek için ilgili kategoriye bir satır eklemek yeterli.
const BANK = {
  'Retro ve Klasikler': [
    ['Pac-Man hangi yıl çıkmıştır?', ['1978', '1980', '1982', '1985'], 1],
    ['Tetris\'i kim yaratmıştır?', ['Shigeru Miyamoto', 'Alexey Pajitnov', 'Hideo Kojima', 'Nolan Bushnell'], 1],
    ['Super Mario Bros. (1985) hangi konsol için çıkmıştır?', ['Atari 2600', 'NES', 'Sega Master System', 'Game Boy'], 1],
    ['Space Invaders hangi ülkede geliştirilmiştir?', ['ABD', 'Japonya', 'Güney Kore', 'İngiltere'], 1],
    ['Sonic the Hedgehog hangi şirketin maskotudur?', ['Nintendo', 'Sega', 'Sony', 'Atari'], 1],
    ['Pong oyununu hangi şirket yayımlamıştır?', ['Atari', 'Nintendo', 'Sega', 'Namco'], 0],
    ['Donkey Kong oyununda Mario\'nun ilk adı neydi?', ['Jumpman', 'Luigi', 'Mr. Video', 'Plumber'], 0],
    ['The Legend of Zelda serisinde oyuncunun kontrol ettiği karakter kimdir?', ['Zelda', 'Link', 'Ganon', 'Epona'], 1],
  ],
  'Konsollar ve Donanım': [
    ['İlk PlayStation hangi yıl Japonya\'da satışa çıktı?', ['1990', '1992', '1994', '1996'], 2],
    ['Xbox 360 hangi yıl çıkmıştır?', ['2003', '2005', '2007', '2009'], 1],
    ['Nintendo Switch hangi yıl çıkmıştır?', ['2015', '2016', '2017', '2018'], 2],
    ['İlk Game Boy\'un ekranı nasıl bir görüntü veriyordu?', ['Tam renkli', 'Yeşilimsi tek renk', 'Mavi tonlu', 'Kırmızı tonlu'], 1],
    ['Sega\'nın piyasaya sürdüğü son ev konsolu hangisidir?', ['Saturn', 'Dreamcast', 'Genesis', 'Master System'], 1],
    ['PlayStation 5 hangi yıl çıkmıştır?', ['2018', '2019', '2020', '2021'], 2],
    ['Nintendo Wii hangi yıl çıkmıştır?', ['2004', '2006', '2008', '2010'], 1],
    ['"GPU" kısaltması neyi ifade eder?', ['Genel Program Ünitesi', 'Grafik İşlem Birimi', 'Oyun Güç Ünitesi', 'Görüntü Paylaşım Ünitesi'], 1],
  ],
  'Karakterler ve Seriler': [
    ['Pikachu hangi türden bir Pokémon\'dur?', ['Ateş', 'Su', 'Elektrik', 'Çim'], 2],
    ['Master Chief hangi oyun serisinin kahramanıdır?', ['Halo', 'Gears of War', 'Doom', 'Destiny'], 0],
    ['Lara Croft hangi serinin kahramanıdır?', ['Uncharted', 'Tomb Raider', 'Resident Evil', 'Assassin\'s Creed'], 1],
    ['Kratos hangi oyun serisinin kahramanıdır?', ['Devil May Cry', 'God of War', 'Dark Souls', 'Bayonetta'], 1],
    ['Minecraft\'ta Creeper oyuncuya yaklaşınca ne yapar?', ['Işınlanır', 'Patlar', 'Ok atar', 'Uçar'], 1],
    ['The Witcher serisinin baş karakteri kimdir?', ['Geralt of Rivia', 'Ezio Auditore', 'Aloy', 'Joel'], 0],
    ['Mario\'nun kardeşinin adı nedir?', ['Wario', 'Luigi', 'Toad', 'Yoshi'], 1],
    ['The Last of Us\'ta Ellie\'ye eşlik eden karakter kimdir?', ['Tommy', 'Joel', 'David', 'Abby'], 1],
  ],
  'PC Oyunları': [
    ['Steam platformunu hangi şirket işletir?', ['Valve', 'Epic Games', 'Microsoft', 'Blizzard'], 0],
    ['Minecraft\'ı ilk olarak kim geliştirmiştir?', ['Markus Persson', 'Gabe Newell', 'John Carmack', 'Sid Meier'], 0],
    ['Half-Life serisinin kahramanı kimdir?', ['Gordon Freeman', 'Master Chief', 'Duke Nukem', 'Marcus Fenix'], 0],
    ['Counter-Strike hangi oyunun modu olarak başlamıştır?', ['Quake', 'Half-Life', 'Doom', 'Unreal'], 1],
    ['Doom (1993) hangi stüdyonun oyunudur?', ['id Software', 'Valve', 'Epic Games', 'Blizzard'], 0],
    ['World of Warcraft\'ı hangi şirket yayımlamıştır?', ['Blizzard', 'Riot Games', 'Bethesda', 'Square Enix'], 0],
    ['The Elder Scrolls V: Skyrim\'i hangi stüdyo geliştirmiştir?', ['BioWare', 'Bethesda', 'CD Projekt', 'Obsidian'], 1],
    ['Valve\'in kurucusu Gabe Newell, Valve\'den önce hangi şirkette çalışıyordu?', ['Microsoft', 'Apple', 'Atari', 'Sega'], 0],
  ],
  'Espor ve Rekabet': [
    ['League of Legends\'ı hangi şirket geliştirmiştir?', ['Riot Games', 'Valve', 'Blizzard', 'Supercell'], 0],
    ['"The International" turnuvası hangi oyunun dünya şampiyonasıdır?', ['Counter-Strike', 'Dota 2', 'League of Legends', 'Valorant'], 1],
    ['Counter-Strike\'ta bomba kurmaya çalışan taraf hangisidir?', ['Teröristler', 'Anti-terörler', 'Kurtarıcılar', 'Hırsızlar'], 0],
    ['Fortnite\'ı hangi şirket geliştirmiştir?', ['Epic Games', 'Activision', 'Ubisoft', 'Electronic Arts'], 0],
    ['Rocket League hangi iki şeyi birleştirir?', ['Araba ve futbol', 'Uçak ve basketbol', 'Tank ve voleybol', 'Motor ve tenis'], 0],
    ['"Speedrun" ne demektir?', ['Oyunu en kısa sürede bitirmek', 'Oyunu gözü kapalı oynamak', 'Oyunu en çok kez oynamak', 'Oyunu en yüksek ayarda oynamak'], 0],
    ['Oyunlarda "GG" ne anlamına gelir?', ['Game Girl', 'Good Game', 'Great Gear', 'Go Guard'], 1],
    ['Apex Legends hangi oyun türündedir?', ['Battle royale', 'Bulmaca', 'Spor', 'Yarış'], 0],
  ],
  'Oyun Dünyası ve Tarih': [
    ['Minecraft 2014\'te hangi şirket tarafından satın alınmıştır?', ['Sony', 'Microsoft', 'Google', 'Amazon'], 1],
    ['Nintendo hangi ülkede kurulmuştur?', ['ABD', 'Japonya', 'Çin', 'Güney Kore'], 1],
    ['Atari 2600 hangi yıl çıkmıştır?', ['1972', '1977', '1983', '1990'], 1],
    ['Gamescom oyun fuarı hangi ülkede düzenlenir?', ['Almanya', 'Fransa', 'İtalya', 'İngiltere'], 0],
    ['"Indie oyun" ne demektir?', ['Bağımsız geliştiricilerin yaptığı oyun', 'Yalnızca Hindistan\'da yapılan oyun', 'İnternetsiz oynanan oyun', 'Çok oyunculu oyun'], 0],
    ['Pokémon GO hangi yıl çıkmıştır?', ['2014', '2015', '2016', '2018'], 2],
    ['Shigeru Miyamoto hangi şirkette çalışır?', ['Sega', 'Nintendo', 'Sony', 'Capcom'], 1],
    ['Hideo Kojima\'nın en bilinen serisi hangisidir?', ['Final Fantasy', 'Metal Gear', 'Street Fighter', 'Castlevania'], 1],
  ],
};

const CATEGORIES = Object.keys(BANK);

function shuffle(arr, rand = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Maç için turları hazırlar: her tur farklı bir kategori, her turda N soru.
 * Kategoriler tükenirse baştan döner ama aynı soru tekrar gelmez.
 */
function buildRounds(roundCount, perRound, rand = Math.random) {
  const pools = Object.fromEntries(CATEGORIES.map((c) => [c, shuffle(BANK[c], rand)]));
  const order = shuffle(CATEGORIES, rand);
  const rounds = [];
  for (let r = 0; r < roundCount; r++) {
    const category = order[r % order.length];
    const questions = pools[category].splice(0, perRound).map(([text, options, answer]) => ({
      category,
      text,
      options,
      answer,
    }));
    rounds.push({ category, questions });
  }
  return rounds;
}

module.exports = { BANK, CATEGORIES, buildRounds, shuffle };
