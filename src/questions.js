'use strict';
// Soru bankası. Her soruda 4 şık var, "answer" doğru şıkkın sırası (0'dan başlar).
// Yeni soru eklemek için ilgili kategoriye bir satır eklemek yeterli.
const BANK = {
  'Genel Kültür': [
    ['Artık yıl olmayan bir yılda kaç gün vardır?', ['364', '365', '366', '360'], 1],
    ['Gökkuşağında kaç renk vardır?', ['5', '6', '7', '8'], 2],
    ['Türkiye\'nin başkenti neresidir?', ['İstanbul', 'İzmir', 'Bursa', 'Ankara'], 3],
    ['"Çölün gemisi" olarak bilinen hayvan hangisidir?', ['At', 'Deve', 'Fil', 'Eşek'], 1],
    ['Bir düzine kaç tanedir?', ['10', '12', '20', '24'], 1],
    ['Pi sayısı yaklaşık olarak kaçtır?', ['2,71', '3,14', '1,61', '4,20'], 1],
    ['Bir haftada kaç saat vardır?', ['148', '158', '168', '178'], 2],
    ['2023\'ten bu yana nüfusu en kalabalık ülke hangisidir?', ['Çin', 'ABD', 'Endonezya', 'Hindistan'], 3],
  ],
  'Tarih': [
    ['İstanbul hangi yıl fethedilmiştir?', ['1071', '1299', '1453', '1517'], 2],
    ['TBMM hangi tarihte açılmıştır?', ['23 Nisan 1920', '19 Mayıs 1919', '29 Ekim 1923', '30 Ağustos 1922'], 0],
    ['Cumhuriyet hangi yıl ilan edilmiştir?', ['1920', '1921', '1922', '1923'], 3],
    ['Malazgirt Savaşı hangi yıl yapılmıştır?', ['1071', '1176', '1243', '1402'], 0],
    ['Osmanlı Devleti\'nin kurucusu kimdir?', ['Orhan Bey', 'Osman Bey', 'Ertuğrul Gazi', 'I. Murad'], 1],
    ['Mustafa Kemal Samsun\'a hangi tarihte çıkmıştır?', ['23 Nisan 1920', '19 Mayıs 1919', '9 Eylül 1922', '4 Eylül 1919'], 1],
    ['Fransız İhtilali hangi yıl başlamıştır?', ['1648', '1776', '1789', '1815'], 2],
    ['Kanuni Sultan Süleyman\'ın babası kimdir?', ['Fatih Sultan Mehmed', 'II. Bayezid', 'Yavuz Sultan Selim', 'II. Selim'], 2],
  ],
  'Coğrafya': [
    ['Tamamı Türkiye topraklarında bulunan en uzun nehir hangisidir?', ['Fırat', 'Sakarya', 'Kızılırmak', 'Yeşilırmak'], 2],
    ['Türkiye\'nin en yüksek dağı hangisidir?', ['Erciyes', 'Ağrı Dağı', 'Uludağ', 'Süphan Dağı'], 1],
    ['Türkiye\'nin en büyük gölü hangisidir?', ['Tuz Gölü', 'Beyşehir Gölü', 'Van Gölü', 'Eğirdir Gölü'], 2],
    ['Dünyanın en büyük okyanusu hangisidir?', ['Atlas', 'Hint', 'Arktik', 'Pasifik'], 3],
    ['Avustralya\'nın başkenti neresidir?', ['Sidney', 'Melbourne', 'Kanberra', 'Perth'], 2],
    ['Kanada\'nın başkenti neresidir?', ['Toronto', 'Ottawa', 'Vancouver', 'Montreal'], 1],
    ['Peri bacalarıyla ünlü Kapadokya bölgesi en çok hangi ilimizle özdeşleşmiştir?', ['Nevşehir', 'Konya', 'Sivas', 'Kayseri'], 0],
    ['Türkiye kaç coğrafi bölgeye ayrılır?', ['5', '6', '7', '8'], 2],
  ],
  'Bilim': [
    ['Suyun kimyasal formülü nedir?', ['CO2', 'H2O', 'O2', 'NaCl'], 1],
    ['Güneş\'e en yakın gezegen hangisidir?', ['Venüs', 'Mars', 'Merkür', 'Dünya'], 2],
    ['İnsan vücudunun en büyük organı hangisidir?', ['Karaciğer', 'Akciğer', 'Beyin', 'Deri'], 3],
    ['Işığın boşluktaki hızı yaklaşık kaçtır?', ['3.000 km/s', '30.000 km/s', '300.000 km/s', '3.000.000 km/s'], 2],
    ['Altının kimyasal sembolü nedir?', ['Ag', 'Au', 'Al', 'At'], 1],
    ['"Kızıl gezegen" olarak bilinen gezegen hangisidir?', ['Jüpiter', 'Mars', 'Satürn', 'Neptün'], 1],
    ['Yetişkin bir insanda (yirmilik dişler dahil) kaç diş bulunur?', ['28', '30', '32', '34'], 2],
    ['Penisilini kim keşfetmiştir?', ['Louis Pasteur', 'Alexander Fleming', 'Marie Curie', 'Robert Koch'], 1],
  ],
  'Spor': [
    ['Bir futbol takımı sahada kaç oyuncuyla oynar?', ['9', '10', '11', '12'], 2],
    ['Basketbolda başarılı bir serbest atış kaç sayıdır?', ['1', '2', '3', '4'], 0],
    ['Olimpiyat bayrağında kaç halka vardır?', ['4', '5', '6', '7'], 1],
    ['Voleybolda bir takım sahada kaç oyuncuyla oynar?', ['5', '6', '7', '8'], 1],
    ['Wimbledon tenis turnuvası hangi zeminde oynanır?', ['Toprak', 'Sert kort', 'Çim', 'Halı'], 2],
    ['Maraton koşusu kaç kilometredir?', ['21,097', '40', '42,195', '50'], 2],
    ['Satrançta oyun başında her oyuncunun kaç piyonu vardır?', ['6', '8', '10', '16'], 1],
    ['FIFA Dünya Kupası kaç yılda bir düzenlenir?', ['2', '3', '4', '5'], 2],
  ],
  'Sanat ve Edebiyat': [
    ['Mona Lisa tablosunu kim yapmıştır?', ['Michelangelo', 'Rafael', 'Leonardo da Vinci', 'Rembrandt'], 2],
    ['İstiklal Marşı\'nın şairi kimdir?', ['Namık Kemal', 'Mehmet Akif Ersoy', 'Tevfik Fikret', 'Ziya Gökalp'], 1],
    ['"Suç ve Ceza" romanının yazarı kimdir?', ['Tolstoy', 'Dostoyevski', 'Çehov', 'Gogol'], 1],
    ['Orhan Pamuk Nobel Edebiyat Ödülü\'nü hangi yıl almıştır?', ['2002', '2004', '2006', '2008'], 2],
    ['"Çalıkuşu" romanının yazarı kimdir?', ['Reşat Nuri Güntekin', 'Halide Edib Adıvar', 'Yakup Kadri', 'Sabahattin Ali'], 0],
    ['"Yıldızlı Gece" tablosu hangi ressama aittir?', ['Claude Monet', 'Pablo Picasso', 'Vincent van Gogh', 'Salvador Dalí'], 2],
    ['"İnce Memed" romanının yazarı kimdir?', ['Orhan Kemal', 'Yaşar Kemal', 'Kemal Tahir', 'Fakir Baykurt'], 1],
    ['"Romeo ve Juliet" kimin eseridir?', ['Charles Dickens', 'Victor Hugo', 'Goethe', 'William Shakespeare'], 3],
  ],
};

BANK['Genel Kültür'].push(['Bir saatte kaç saniye vardır?',['60','600','3600','86400'],2],['Bir yüzyıl kaç yıldır?',['10','50','100','1000'],2]);
BANK['Tarih'].push(['Berlin Duvarı hangi yıl yıkıldı?',['1979','1989','1999','2009'],1],['Türkiye Cumhuriyeti ilk cumhurbaşkanı kimdir?',['İsmet İnönü','Mustafa Kemal Atatürk','Celal Bayar','Cemal Gürsel'],1]);
BANK['Coğrafya'].push(['Japonya hangi kıtadadır?',['Asya','Avrupa','Afrika','Okyanusya'],0],['Ekvator Dünya’yı hangi iki yarımküreye ayırır?',['Doğu ve Batı','Kuzey ve Güney','Asya ve Avrupa','Kara ve Deniz'],1]);
BANK['Bilim'].push(['Suyun kimyasal formülü nedir?',['CO2','H2O','O2','NaCl'],1],['Elektrik akımının SI birimi nedir?',['Volt','Watt','Amper','Ohm'],2]);
BANK['Spor'].push(['Satranç tahtasında kaç kare vardır?',['32','48','64','81'],2],['Teniste sıfır puana ne denir?',['Ace','Love','Set','Deuce'],1]);
BANK['Sanat ve Edebiyat'].push(['Don Kişot kimin eseridir?',['Cervantes','Dante','Hugo','Kafka'],0],['Küçük Prens kimin eseridir?',['Jules Verne','Antoine de Saint-Exupéry','Victor Hugo','Albert Camus'],1]);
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
