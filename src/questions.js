'use strict';
// Oyun odaklı soru bankası. Her satır: [soru, doğru cevap, yanlış, yanlış, yanlış].
// Şıkların sırası maç sırasında karışır, o yüzden doğru cevabı hep ilk yazın.
// Yeni soru eklemek için ilgili kategoriye bir satır eklemek yeterli.
const BANK = {
  'Retro ve Klasikler': [
    ['Pac-Man hangi yıl çıkmıştır?', '1980', '1978', '1982', '1985'],
    ['Tetris\'i kim yaratmıştır?', 'Alexey Pajitnov', 'Shigeru Miyamoto', 'Hideo Kojima', 'Nolan Bushnell'],
    ['Super Mario Bros. (1985) hangi konsol için çıkmıştır?', 'NES', 'Atari 2600', 'Sega Master System', 'Game Boy'],
    ['Space Invaders hangi ülkede geliştirilmiştir?', 'Japonya', 'ABD', 'Güney Kore', 'İngiltere'],
    ['Sonic the Hedgehog hangi şirketin maskotudur?', 'Sega', 'Nintendo', 'Sony', 'Atari'],
    ['Pong oyununu hangi şirket yayımlamıştır?', 'Atari', 'Nintendo', 'Sega', 'Namco'],
    ['Donkey Kong oyununda Mario\'nun ilk adı neydi?', 'Jumpman', 'Luigi', 'Mr. Video', 'Plumber'],
    ['The Legend of Zelda serisinde oyuncunun kontrol ettiği karakter kimdir?', 'Link', 'Zelda', 'Ganon', 'Epona'],
    ['Street Fighter II hangi şirketin oyunudur?', 'Capcom', 'Namco', 'SNK', 'Konami'],
    ['Pac-Man\'deki kırmızı hayaletin adı nedir?', 'Blinky', 'Pinky', 'Inky', 'Clyde'],
    ['Metroid serisinin kahramanı Samus Aran hangi şirketin karakteridir?', 'Nintendo', 'Sega', 'Capcom', 'Konami'],
    ['Mortal Kombat\'ta "Fatality" nedir?', 'Rakibi bitiren son hamle', 'Özel bir kalkan', 'Gizli bir bölüm', 'Bonus puan'],
    ['Super Mario 64 hangi konsol için çıkmıştır?', 'Nintendo 64', 'PlayStation', 'Sega Saturn', 'Super Nintendo'],
    ['Prince of Persia\'nın ilk oyunu hangi yıl çıkmıştır?', '1989', '1985', '1993', '1997'],
    ['Frogger oyununda amaç nedir?', 'Kurbağayı yolun karşısına geçirmek', 'Sinek yakalamak', 'Gölde yüzmek', 'Bulmaca çözmek'],
    ['Castlevania serisinde vampir avcısı aile hangisidir?', 'Belmont', 'Cullen', 'Van Helsing', 'Morrigan'],
    ['Sega Genesis Japonya\'da hangi adla satılmıştır?', 'Mega Drive', 'Master System', 'Saturn', 'Game Gear'],
    ['Final Fantasy serisini hangi şirket yapmıştır?', 'Square', 'Capcom', 'Konami', 'Bandai'],
    ['Duck Hunt oyunu hangi konsolun ışık tabancasıyla oynanırdı?', 'NES', 'Atari 2600', 'Game Boy', 'Sega Genesis'],
    ['"Yukarı, yukarı, aşağı, aşağı, sol, sağ, sol, sağ, B, A" hile kodu hangi şirketin adını taşır?', 'Konami', 'Capcom', 'Sega', 'Taito'],
  ],
  'Konsollar ve Donanım': [
    ['İlk PlayStation hangi yıl Japonya\'da satışa çıktı?', '1994', '1990', '1992', '1996'],
    ['Xbox 360 hangi yıl çıkmıştır?', '2005', '2003', '2007', '2009'],
    ['Nintendo Switch hangi yıl çıkmıştır?', '2017', '2015', '2016', '2018'],
    ['İlk Game Boy\'un ekranı nasıl bir görüntü veriyordu?', 'Yeşilimsi tek renk', 'Tam renkli', 'Mavi tonlu', 'Kırmızı tonlu'],
    ['Sega\'nın piyasaya sürdüğü son ev konsolu hangisidir?', 'Dreamcast', 'Saturn', 'Genesis', 'Master System'],
    ['PlayStation 5 hangi yıl çıkmıştır?', '2020', '2018', '2019', '2021'],
    ['Nintendo Wii hangi yıl çıkmıştır?', '2006', '2004', '2008', '2010'],
    ['"GPU" kısaltması neyi ifade eder?', 'Grafik İşlem Birimi', 'Genel Program Ünitesi', 'Oyun Güç Ünitesi', 'Görüntü Paylaşım Ünitesi'],
    ['PlayStation 2 hangi yıl Japonya\'da çıkmıştır?', '2000', '1998', '2002', '2004'],
    ['İlk Xbox hangi yıl çıkmıştır?', '2001', '1999', '2003', '2005'],
    ['Nintendo DS\'in en belirgin özelliği nedir?', 'İki ekranlı olması', 'Üç boyutlu ekranı', 'Katlanabilmesi', 'Ekranının olmaması'],
    ['Meta Quest ne tür bir cihazdır?', 'Sanal gerçeklik başlığı', 'Oyun kolu', 'Klavye', 'Ekran kartı'],
    ['DualSense hangi konsolun kumandasıdır?', 'PlayStation 5', 'Xbox Series X', 'Nintendo Switch', 'Steam Deck'],
    ['PlayStation 5\'teki SSD en çok neyi sağlar?', 'Hızlı yükleme süreleri', 'Daha yüksek ses', 'Kablosuz şarj', 'Daha küçük kutu'],
    ['Oyun bilgisayarlarında RAM nedir?', 'Geçici çalışma belleği', 'Oyun diski', 'Ekran kartı', 'İşlemci soğutucusu'],
    ['60 Hz bir ekran saniyede kaç kez yenilenir?', '60', '30', '90', '120'],
    ['Xbox Series X ve S hangi yıl çıkmıştır?', '2020', '2019', '2021', '2022'],
    ['Joy-Con kumandaları hangi konsola aittir?', 'Nintendo Switch', 'Wii U', 'GameCube', 'Nintendo DS'],
    ['PlayStation Portable (PSP) hangi yıl Japonya\'da çıkmıştır?', '2004', '2002', '2006', '2008'],
    ['Nintendo Switch 2 hangi yıl çıkmıştır?', '2025', '2023', '2024', '2026'],
  ],
  'Karakterler ve Seriler': [
    ['Pikachu hangi türden bir Pokémon\'dur?', 'Elektrik', 'Ateş', 'Su', 'Çim'],
    ['Master Chief hangi oyun serisinin kahramanıdır?', 'Halo', 'Gears of War', 'Doom', 'Destiny'],
    ['Lara Croft hangi serinin kahramanıdır?', 'Tomb Raider', 'Uncharted', 'Resident Evil', 'Assassin\'s Creed'],
    ['Kratos hangi oyun serisinin kahramanıdır?', 'God of War', 'Devil May Cry', 'Dark Souls', 'Bayonetta'],
    ['Minecraft\'ta Creeper oyuncuya yaklaşınca ne yapar?', 'Patlar', 'Işınlanır', 'Ok atar', 'Uçar'],
    ['The Witcher serisinin baş karakteri kimdir?', 'Geralt of Rivia', 'Ezio Auditore', 'Aloy', 'Joel'],
    ['Mario\'nun kardeşinin adı nedir?', 'Luigi', 'Wario', 'Toad', 'Yoshi'],
    ['The Last of Us\'ta Ellie\'ye eşlik eden karakter kimdir?', 'Joel', 'Tommy', 'David', 'Abby'],
    ['Sonic\'in iki kuyruklu tilki dostunun adı nedir?', 'Tails', 'Knuckles', 'Shadow', 'Amy'],
    ['The Legend of Zelda serisinin baş kötüsü kimdir?', 'Ganondorf', 'Bowser', 'Sephiroth', 'Dracula'],
    ['Cloud Strife hangi oyunun kahramanıdır?', 'Final Fantasy VII', 'Kingdom Hearts', 'Chrono Trigger', 'Tekken'],
    ['Nathan Drake hangi serinin kahramanıdır?', 'Uncharted', 'Tomb Raider', 'Far Cry', 'Prince of Persia'],
    ['Solid Snake hangi serinin kahramanıdır?', 'Metal Gear', 'Splinter Cell', 'Hitman', 'Resident Evil'],
    ['Kirby hangi renktedir?', 'Pembe', 'Mavi', 'Sarı', 'Yeşil'],
    ['Pokémon\'da Ash Ketchum\'un ilk Pokémon\'u hangisidir?', 'Pikachu', 'Charmander', 'Bulbasaur', 'Squirtle'],
    ['Super Mario serisinin baş kötüsü olan kaplumbağa kral kimdir?', 'Bowser', 'Wario', 'King Boo', 'Donkey Kong'],
    ['Geralt\'ın atının adı nedir?', 'Roach', 'Epona', 'Shadowfax', 'Binky'],
    ['Minecraft\'ta yenilmesi gereken ejderhanın adı nedir?', 'Ender Ejderhası', 'Wither', 'Warden', 'Ghast'],
    ['Assassin\'s Creed II\'nin kahramanı Ezio hangi ülkede maceraya atılır?', 'İtalya', 'Fransa', 'Mısır', 'Japonya'],
    ['Crash Bandicoot hangi hayvandır?', 'Bandikot', 'Tilki', 'Kedi', 'Fare'],
  ],
  'PC Oyunları': [
    ['Steam platformunu hangi şirket işletir?', 'Valve', 'Epic Games', 'Microsoft', 'Blizzard'],
    ['Minecraft\'ı ilk olarak kim geliştirmiştir?', 'Markus Persson', 'Gabe Newell', 'John Carmack', 'Sid Meier'],
    ['Half-Life serisinin kahramanı kimdir?', 'Gordon Freeman', 'Master Chief', 'Duke Nukem', 'Marcus Fenix'],
    ['Counter-Strike hangi oyunun modu olarak başlamıştır?', 'Half-Life', 'Quake', 'Doom', 'Unreal'],
    ['Doom (1993) hangi stüdyonun oyunudur?', 'id Software', 'Valve', 'Epic Games', 'Blizzard'],
    ['World of Warcraft\'ı hangi şirket yayımlamıştır?', 'Blizzard', 'Riot Games', 'Bethesda', 'Square Enix'],
    ['The Elder Scrolls V: Skyrim\'i hangi stüdyo geliştirmiştir?', 'Bethesda', 'BioWare', 'CD Projekt', 'Obsidian'],
    ['Valve\'in kurucusu Gabe Newell, Valve\'den önce hangi şirkette çalışıyordu?', 'Microsoft', 'Apple', 'Atari', 'Sega'],
    ['Portal oyunundaki kötü yapay zekânın adı nedir?', 'GLaDOS', 'SHODAN', 'HAL', 'Cortana'],
    ['Civilization serisinin yaratıcısı kimdir?', 'Sid Meier', 'Will Wright', 'Peter Molyneux', 'Richard Garriott'],
    ['The Sims serisinin yaratıcısı kimdir?', 'Will Wright', 'Sid Meier', 'Gabe Newell', 'Todd Howard'],
    ['Cyberpunk 2077\'yi hangi stüdyo geliştirmiştir?', 'CD Projekt Red', 'Bethesda', 'Rockstar', 'Ubisoft'],
    ['Grand Theft Auto serisini hangi stüdyo geliştirmektedir?', 'Rockstar Games', 'Ubisoft', 'Electronic Arts', 'Square Enix'],
    ['Dota 2, hangi oyunun modundan doğmuştur?', 'Warcraft III', 'StarCraft', 'Quake', 'Half-Life'],
    ['Minecraft ilk olarak hangi programlama diliyle yazılmıştır?', 'Java', 'C#', 'Python', 'Lua'],
    ['Oyunlarda "mod" ne demektir?', 'Topluluğun oyuna eklediği değişiklik', 'Oyunun fiyatı', 'Oyunun müziği', 'Oyunun kutusu'],
    ['RPG kısaltması ne anlama gelir?', 'Rol yapma oyunu', 'Hızlı yarış oyunu', 'Rakip oyuncu grubu', 'Resimli oyun rehberi'],
    ['The Witcher 3: Wild Hunt hangi yıl çıkmıştır?', '2015', '2013', '2017', '2019'],
    ['Baldur\'s Gate 3\'ü hangi stüdyo geliştirmiştir?', 'Larian Studios', 'BioWare', 'Obsidian', 'Bethesda'],
    ['Hollow Knight\'ı geliştiren Team Cherry hangi ülkeden bir stüdyodur?', 'Avustralya', 'Kanada', 'Japonya', 'İsveç'],
  ],
  'Espor ve Rekabet': [
    ['League of Legends\'ı hangi şirket geliştirmiştir?', 'Riot Games', 'Valve', 'Blizzard', 'Supercell'],
    ['"The International" turnuvası hangi oyunun dünya şampiyonasıdır?', 'Dota 2', 'Counter-Strike', 'League of Legends', 'Valorant'],
    ['Counter-Strike\'ta bomba kurmaya çalışan taraf hangisidir?', 'Teröristler', 'Anti-terörler', 'Kurtarıcılar', 'Hırsızlar'],
    ['Fortnite\'ı hangi şirket geliştirmiştir?', 'Epic Games', 'Activision', 'Ubisoft', 'Electronic Arts'],
    ['Rocket League hangi iki şeyi birleştirir?', 'Araba ve futbol', 'Uçak ve basketbol', 'Tank ve voleybol', 'Motor ve tenis'],
    ['"Speedrun" ne demektir?', 'Oyunu en kısa sürede bitirmek', 'Oyunu gözü kapalı oynamak', 'Oyunu en çok kez oynamak', 'Oyunu en yüksek ayarda oynamak'],
    ['Oyunlarda "GG" ne anlamına gelir?', 'Good Game', 'Game Girl', 'Great Gear', 'Go Guard'],
    ['Apex Legends hangi oyun türündedir?', 'Battle royale', 'Bulmaca', 'Spor', 'Yarış'],
    ['Counter-Strike\'ın 2023\'te çıkan yeni sürümünün adı nedir?', 'Counter-Strike 2', 'Counter-Strike: Source', 'Counter-Strike Online', 'Counter-Strike Nexon'],
    ['League of Legends\'ın klasik Summoner\'s Rift haritasında bir takımda kaç oyuncu bulunur?', '5', '3', '4', '6'],
    ['Valorant\'ı hangi şirket geliştirmiştir?', 'Riot Games', 'Valve', 'Epic Games', 'Blizzard'],
    ['Esporda "MVP" ne anlama gelir?', 'En değerli oyuncu', 'En yavaş oyuncu', 'Takım kaptanı', 'Hakem'],
    ['Oyunlarda "ping" yüksekse ne olur?', 'Bağlantıda gecikme artar', 'Grafikler güzelleşir', 'Ses yükselir', 'Oyun hızlanır'],
    ['"Rage quit" ne demektir?', 'Sinirlenip oyundan çıkmak', 'Oyunu bitirmek', 'Yeni karakter açmak', 'Takım kurmak'],
    ['Oyunlarda "AFK" ne demektir?', 'Klavyeden uzakta', 'Hızlı koşma', 'Takım dostu', 'Ek oyuncu'],
    ['"Noob" kime denir?', 'Yeni başlayan oyuncuya', 'Profesyonel oyuncuya', 'Takım lideri', 'Hile yapana'],
    ['Oyun denge güncellemelerinde "nerf" ne demektir?', 'Bir şeyi zayıflatmak', 'Bir şeyi güçlendirmek', 'Bir şeyi silmek', 'Bir şeyi yeniden adlandırmak'],
    ['Oyunlarda "respawn" ne demektir?', 'Öldükten sonra yeniden doğmak', 'Seviye atlamak', 'Eşya satmak', 'Oyunu kaydetmek'],
    ['Twitch nedir?', 'Canlı yayın platformu', 'Oyun mağazası', 'Konsol markası', 'Espor takımı'],
    ['"Streamer" kime denir?', 'Oyununu canlı yayınlayan kişiye', 'Oyun tasarımcısına', 'Turnuva hakemine', 'Sponsora'],
  ],
  'Oyun Dünyası ve Tarih': [
    ['Minecraft 2014\'te hangi şirket tarafından satın alınmıştır?', 'Microsoft', 'Sony', 'Google', 'Amazon'],
    ['Nintendo hangi ülkede kurulmuştur?', 'Japonya', 'ABD', 'Çin', 'Güney Kore'],
    ['Atari 2600 hangi yıl çıkmıştır?', '1977', '1972', '1983', '1990'],
    ['Gamescom oyun fuarı hangi ülkede düzenlenir?', 'Almanya', 'Fransa', 'İtalya', 'İngiltere'],
    ['"Indie oyun" ne demektir?', 'Bağımsız geliştiricilerin yaptığı oyun', 'Yalnızca Hindistan\'da yapılan oyun', 'İnternetsiz oynanan oyun', 'Çok oyunculu oyun'],
    ['Pokémon GO hangi yıl çıkmıştır?', '2016', '2014', '2015', '2018'],
    ['Shigeru Miyamoto hangi şirkette çalışır?', 'Nintendo', 'Sega', 'Sony', 'Capcom'],
    ['Hideo Kojima\'nın en bilinen serisi hangisidir?', 'Metal Gear', 'Final Fantasy', 'Street Fighter', 'Castlevania'],
    ['Tetris hangi ülkede yaratılmıştır?', 'Sovyetler Birliği', 'Japonya', 'ABD', 'Almanya'],
    ['Ubisoft hangi ülkede kurulmuştur?', 'Fransa', 'Almanya', 'Kanada', 'Japonya'],
    ['The Witcher serisinin yapımcısı CD Projekt hangi ülkenin şirketidir?', 'Polonya', 'Çekya', 'Rusya', 'Macaristan'],
    ['Pokémon\'un ilk oyunları hangi yıl Japonya\'da çıkmıştır?', '1996', '1994', '1998', '2000'],
    ['Grand Theft Auto V hangi yıl çıkmıştır?', '2013', '2011', '2015', '2017'],
    ['Fortnite Battle Royale hangi yıl çıkmıştır?', '2017', '2016', '2018', '2019'],
    ['Among Us hangi yıl dünya çapında patlama yapmıştır?', '2020', '2018', '2019', '2022'],
    ['Valve\'in merkezi hangi ABD eyaletindedir?', 'Washington', 'Kaliforniya', 'Texas', 'New York'],
    ['Game Boy hangi yıl çıkmıştır?', '1989', '1985', '1993', '1996'],
    ['Atari\'nin Pong oyunu hangi yıl çıkmıştır?', '1972', '1962', '1982', '1992'],
    ['Kojima Productions\'ın kurucusu kimdir?', 'Hideo Kojima', 'Shigeru Miyamoto', 'Yu Suzuki', 'Hidetaka Miyazaki'],
    ['Dark Souls ve Elden Ring\'in geliştiricisi hangi stüdyodur?', 'FromSoftware', 'Capcom', 'Platinum Games', 'Atlus'],
  ],
  'Türk Oyun Dünyası': [
    ['Mount & Blade serisinin geliştiricisi TaleWorlds hangi şehirdedir?', 'Ankara', 'İstanbul', 'İzmir', 'Bursa'],
    ['Mount & Blade\'in ilk oyunu hangi yıl çıkmıştır?', '2008', '2006', '2010', '2012'],
    ['Mount & Blade II: Bannerlord\'u hangi şirket geliştirmiştir?', 'TaleWorlds', 'Paradox', 'Larian', 'Obsidian'],
    ['Royal Match hangi Türk stüdyosunun oyunudur?', 'Dream Games', 'Peak Games', 'Gram Games', 'Spyke Games'],
    ['Royal Match hangi oyun türündedir?', 'Eşleştirme bulmacası', 'Savaş', 'Yarış', 'Spor'],
    ['Toy Blast hangi Türk şirketinin oyunudur?', 'Peak Games', 'Dream Games', 'Gram Games', 'Playtika'],
    ['Zynga 2020\'de Peak Games\'i yaklaşık kaç milyar dolara satın almıştır?', '1,8', '0,5', '3', '5'],
    ['Zynga 2018\'de hangi Türk mobil oyun stüdyosunu satın almıştır?', 'Gram Games', 'Dream Games', 'Peak Games', 'Spyke Games'],
  ],
  'Emojiden Oyun Bul': [
    ['⛏️🧱🐷🌳 emojileri hangi oyunu anlatıyor?', 'Minecraft', 'Terraria', 'Roblox', 'Fortnite'],
    ['🍄👨‍🔧🏰 emojileri hangi oyunu anlatıyor?', 'Super Mario', 'The Legend of Zelda', 'Sonic', 'Kirby'],
    ['🟡👻🍒 emojileri hangi oyunu anlatıyor?', 'Pac-Man', 'Space Invaders', 'Tetris', 'Frogger'],
    ['⚡🐭🔴⚪ emojileri hangi oyun serisini anlatıyor?', 'Pokémon', 'Digimon', 'Yu-Gi-Oh!', 'Bakugan'],
    ['🧟🌻🌱 emojileri hangi oyunu anlatıyor?', 'Plants vs. Zombies', 'Resident Evil', 'Left 4 Dead', 'Minecraft'],
    ['🏎️🍄🐢 emojileri hangi oyunu anlatıyor?', 'Mario Kart', 'Need for Speed', 'Forza', 'Gran Turismo'],
    ['🔺🟦⭕❌ emojileri hangi konsol markasının tuşlarını anlatıyor?', 'PlayStation', 'Xbox', 'Nintendo', 'Sega'],
    ['🐦🐷💥 emojileri hangi oyunu anlatıyor?', 'Angry Birds', 'Flappy Bird', 'Crossy Road', 'Fruit Ninja'],
    ['🚀👩‍🚀🔪 emojileri hangi oyunu anlatıyor?', 'Among Us', 'Fall Guys', 'Overcooked', 'Spaceteam'],
    ['🏝️🦝🔔🎣 emojileri hangi oyunu anlatıyor?', 'Animal Crossing', 'Stardew Valley', 'The Legend of Zelda', 'The Sims'],
    ['🧩⬜🟦 emojileri hangi oyunu anlatıyor?', 'Tetris', 'Candy Crush', 'Bejeweled', '2048'],
    ['🦔💨💍 emojileri hangi oyunu anlatıyor?', 'Sonic', 'Mario', 'Crash Bandicoot', 'Rayman'],
  ],
};

Object.assign(BANK, require('./questions-extra'));
// Preserve original rows and skip exact duplicate prompts across the expansion.
const knownPrompts = new Set(Object.values(BANK).flat().map(row => row[0].trim().toLocaleLowerCase('tr')));
for (const [category, rows] of Object.entries({ ...require('./questions-gaming'), ...require('./questions-gameplay'), ...require('./questions-expert'), ...require('./questions-classics') })) {
  BANK[category] ||= [];
  for (const row of rows) {
    const key = row[0].trim().toLocaleLowerCase('tr');
    if (knownPrompts.has(key)) continue;
    if (row.length !== 5 || new Set(row.slice(1)).size !== 4) throw new Error('Invalid gaming question: ' + row[0]);
    knownPrompts.add(key);
    BANK[category].push(row);
  }
}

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
/** Satırdan soru üretir. İki şıklı (Doğru/Yanlış) sorularda şık sırası sabit kalır, diğerlerinde karışır. */
function makeQuestion(category, row, rand = Math.random) {
  const [text, correct, ...wrong] = row;
  const options = wrong.length === 1 ? ['Doğru', 'Yanlış'] : shuffle([correct, ...wrong], rand);
  return { category, text, options, answer: options.indexOf(correct), ...(row.image ? { image: row.image } : {}), ...(row.audio ? {audio:row.audio}: {}) };
}

// Çalışma zamanında dolan kategoriler (görsel sorular): ad -> () => satırlar. Satır yoksa kategori görünmez.
const dynamicCategories = {};
function registerDynamic(map) { Object.assign(dynamicCategories, map); }
function activeCategories() {
  return [...CATEGORIES, ...Object.keys(dynamicCategories).filter((c) => dynamicCategories[c]().length >= 3)];
}
const poolOf = (cat) => (BANK[cat] || (dynamicCategories[cat] && dynamicCategories[cat]()) || []);

function buildRounds(roundCount, perRound, rand = Math.random, variant, theme) {
  if (variant==='media') {
    const local=require('./media-questions').dynamic();
    const media={...local,...Object.fromEntries(Object.entries(dynamicCategories).filter(([cat])=>/Ekran Görüntüsü|Kapak/.test(cat)))};
    return shuffle(Object.entries(media),rand).filter(([,load])=>load().length>=perRound).slice(0,roundCount).map(([category,load])=>({category,questions:shuffle(load(),rand).slice(0,perRound).map(row=>makeQuestion(category,row,rand))}));
  }
  const all=activeCategories();
  // Macera diyarları kendi temasındaki kategorilerden soru seçer; yetmezse tüm kategoriler kullanılır.
  const themed=theme instanceof RegExp?all.filter(c=>theme.test(c)&&poolOf(c).length>=perRound):[];
  const preferred=themed.length?themed:variant==='boss'?all.filter(c=>/Boss|Uzman|Mekanik/i.test(c)):all;
  const cats=(preferred.length?preferred:all).filter(c=>poolOf(c).length>=perRound);
  if(!cats.length)return [];
  const pools=Object.fromEntries(cats.map(c=>[c,shuffle(poolOf(c),rand)]));
  const order=shuffle(cats,rand);
  const eligible=order.filter(c=>pools[c].length>=perRound);
  const rounds = [];
  for (let r = 0; r < roundCount; r++) {
    const available=eligible.filter(c=>pools[c].length>=perRound);
    if(!available.length)break;
    const category = available.find(c=>!rounds.some(round=>round.category===c)) || available[0];
    const questions = pools[category].splice(0, perRound).map((row) => makeQuestion(category, row, rand));
    rounds.push({ category, questions });
  }
  return rounds;
}

module.exports = { BANK, CATEGORIES, buildRounds, shuffle, makeQuestion, registerDynamic, activeCategories };
