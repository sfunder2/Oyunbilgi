// Sınıf seçimi ve HUD etiketleri (yalnızca sunum). Değerlerin kaynağı Unity'deki
// unity/com.oyunbilgi.avci/Runtime/PlayerClasses.cs dosyasıdır; test/avci-classes.test.js ikisini karşılaştırır.
export const CLASSES = [
  {
    id: 'savasci', title: 'Savaşçı', weapon: 'Kılıç ve kalkan',
    maxHp: 150, speed: 7.5, damage: 30, interval: .66, maxMana: 0,
    evade: 'Kalkan', special: 'Deprem Darbesi', primary: 'Geniş kılıç yayı',
    summary: 'Önde durur. Kalkanla gelen darbeyi %85 azaltır ve ilk darbeye otomatik karşılık verir.',
    stats: { can: 5, hasar: 4, hiz: 2, menzil: 2 },
    upgrades: [['Ağır Kılıç', '+7 kılıç hasarı · yay genişler'], ['Savaş Ritmi', 'Daha hızlı hareket ve saldırı (üst sınırlı)'], ['Deprem Darbesi', 'Çevrene düzenli yer sarsıntısı']]
  },
  {
    id: 'suikastci', title: 'Suikastçı', weapon: 'Çift hançer',
    maxHp: 100, speed: 8.2, damage: 22, interval: .52, maxMana: 0,
    evade: 'Gölge Adımı', special: 'Ruh Fırtınası', primary: 'Hızlı hançer kombosu',
    summary: 'Hedefin arkasına ışınlanır; arkadan vuruşlar iki kat hasar verir ve zehirler.',
    stats: { can: 3, hasar: 3, hiz: 5, menzil: 2 },
    upgrades: [['Keskin Çelik', '+7 hançer hasarı · menzil artar'], ['Gölge Adımı', 'Daha hızlı hareket ve saldırı (üst sınırlı)'], ['Ruh Fırtınası', 'Otomatik alan fırtınası · kıvılcım güçlenir']]
  },
  {
    id: 'buyucu', title: 'Büyücü', weapon: 'Asa',
    maxHp: 80, speed: 7.9, damage: 24, interval: .62, maxMana: 100,
    evade: 'Işınlan', special: 'Buz Novası', primary: 'Güdümlü büyü mermisi',
    summary: 'Uzaktan vurur. Her üçüncü büyü manayla patlar; ışınlanırken arkasında nova bırakır.',
    stats: { can: 2, hasar: 4, hiz: 3, menzil: 5 },
    upgrades: [['Arkan Odak', '+7 büyü hasarı · menzil artar'], ['Hızlı Büyü', 'Daha hızlı hareket ve büyü (üst sınırlı)'], ['Buz Novası', 'Çevrene düzenli buz patlaması']]
  }
];
export const DEFAULT_CLASS = 'suikastci';
export const STORAGE_KEY = 'oyunbilgi.avci.sinif';
const byId = new Map(CLASSES.map(c => [c.id, c]));
export const findClass = id => (typeof id === 'string' && byId.get(id)) || null;

// Unity'nin "siniflar" olayı: yalnızca tanınan kimlikler, sırası korunur.
export function readClassList(data) {
  if (typeof data !== 'string' || data.length > 120) return [];
  const seen = new Set();
  return data.split(',').filter(id => byId.has(id) && !seen.has(id) && seen.add(id));
}

export function savedClass(storage, offered) {
  let id = null;
  try { id = storage?.getItem(STORAGE_KEY); } catch {}
  return offered.includes(id) ? id : offered.includes(DEFAULT_CLASS) ? DEFAULT_CLASS : offered[0] || null;
}
