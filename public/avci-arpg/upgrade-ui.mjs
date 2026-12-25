// Seviye ödülü kartları ve yeni düşman uyarıları (yalnızca sunum). Hangi kartların sunulacağına, üst
// sınırlara ve etkilere Unity karar verir: unity/com.oyunbilgi.avci/Runtime/RunUpgrades.cs
const P = (d, extra) => ['path', { d, ...extra }];
export const UPGRADES = {
  keskin: { title: 'Keskin Çelik', text: '+7 silah hasarı, menzil artar', icon: [P('M5 19 17 7l2-3-3 2L4 18z'), P('M6 14l4 4')] },
  hiz: { title: 'Çevik Adım', text: 'Daha hızlı saldırı ve hareket', icon: [P('M4 8h9M2 12h10M5 16h7'), P('M14 6l6 6-6 6')] },
  firtina: { title: 'Ruh Fırtınası', text: 'Düzenli aralıkla çevrendeki herkese vurur', icon: [P('M12 4a8 8 0 1 1-8 8'), P('M12 8a4 4 0 1 1-4 4')] },
  can: { title: 'Demir Yürek', text: '+22 azami can ve anında iyileşme', icon: [P('M12 20C5 15 3 11 4 8c1-4 6-4 8 0 2-4 7-4 8 0 1 3-1 7-8 12z')] },
  zirh: { title: 'Taş Deri', text: 'Alınan hasar %7 azalır', icon: [P('M12 3l8 3c0 7-3 12-8 15-5-3-8-8-8-15z')] },
  kritik: { title: 'Keskin Göz', text: '%8 şansla 1,8 kat hasar', icon: [P('M2 12c5-8 15-8 20 0-5 8-15 8-20 0z'), ['circle', { cx: '12', cy: '12', r: '3' }]] },
  bicak: { title: 'Dönen Bıçaklar', text: 'Etrafında dönen bıçak sayısı artar', first: 'Etrafında dönen iki ruh bıçağı', icon: [['circle', { cx: '12', cy: '12', r: '2.5' }], P('M12 2l2 5h-4zM22 12l-5 2v-4zM12 22l-2-5h4zM2 12l5-2v4z')] },
  'kor-yagmuru': { title: 'Kor Yağmuru', text: 'Daha sık ve daha güçlü düşer', first: 'Gökten rastgele düşmanların üstüne kor düşer', icon: [P('M20 3 11 12M22 9l-7 7M14 2 8 8'), ['circle', { cx: '7', cy: '17', r: '4' }]] },
  nefes: { title: 'Gece Nefesi', text: 'Saniyede 0,7 can yeniler', icon: [P('M12 21c-5-3-7-7-7-11 3 0 6 2 7 5 1-3 4-5 7-5 0 4-2 8-7 11z'), P('M12 9V3')] },
  miknatis: { title: 'Ruh Mıknatısı', text: 'Ruh cevherleri 2 metre daha uzaktan gelir', icon: [P('M5 4v8a7 7 0 0 0 14 0V4h-4v8a3 3 0 0 1-6 0V4z')] },
  odak: { title: 'Berrak Zihin', text: 'Bilgi Vuruşu %35 daha hızlı dolar', icon: [P('M12 2l2 7 7 3-7 3-2 7-2-7-7-3 7-3z')] },
  ates: { title: 'Ateş', text: 'Yanma hasarı artar', first: 'Vuruşların düşmanları 3 saniye yakar', icon: [P('M12 2c1 5 6 7 6 12a6 6 0 0 1-12 0c0-3 2-4 3-7 1 1 2 2 2 4 1-2 1-5 1-9z')] },
  buz: { title: 'Buz', text: 'Daha çok yavaşlatır, daha sık dondurur', first: 'Vuruşların yavaşlatır, bazen dondurur', icon: [P('M12 2v20M3 7l18 10M21 7 3 17'), P('M9 4l3 3 3-3M9 20l3-3 3 3')] },
  yildirim: { title: 'Yıldırım', text: 'Daha sık çakar, bir düşmana daha sıçrar', first: 'Vuruşların bazen iki düşmana daha sıçrar', icon: [P('M13 2 5 13h6l-2 9 9-12h-6z')] },
  kan: { title: 'Kan', text: 'Vuruş başına iyileşme artar', first: 'Vurduğun her düşman seni biraz iyileştirir', icon: [P('M12 2c4 6 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7 7-13z')] },
  bileme: { title: 'Bileme Taşı', text: '+4 silah hasarı', icon: [P('M3 16l12-9 6 4-12 9z')] }
};
const KINDS = ['yetenek', 'element'];
const own = id => typeof id === 'string' && Object.hasOwn(UPGRADES, id);
const count = n => Number.isSafeInteger(n) && n >= 0 && n < 1000;

// Yalnızca tanınan kimlikler kabul edilir. Bozuk ya da eski biçimli ileti null döner.
export function readUpgradeOffer(data) {
  let v; try { v = JSON.parse(data); } catch { return null; }
  if (!v || !Number.isSafeInteger(v.level) || v.level < 2 || !Array.isArray(v.options) || v.options.length < 1 || v.options.length > 4) return null;
  const seen = new Set(), options = [];
  for (const o of v.options) {
    if (!o || !own(o.id) || seen.has(o.id) || !KINDS.includes(o.kind) || !count(o.rank) || !count(o.max) || o.rank >= o.max) return null;
    seen.add(o.id);
    options.push({ id: o.id, kind: o.kind, rank: o.rank, max: o.max });
  }
  return { level: v.level, options };
}

// Sınıfın kendi adı olan üç yetenek o adla gösterilir (ör. Savaşçı: Deprem Darbesi).
const CLASS_SLOT = { keskin: 0, hiz: 1, firtina: 2 };
export function upgradeText(option, cls = null) {
  const u = UPGRADES[option.id], own = cls?.upgrades?.[CLASS_SLOT[option.id]];
  if (own) return { title: own[0], text: own[1] };
  return { title: u.title, text: option.rank === 0 && u.first || u.text };
}

const ENEMIES = {
  hortlak: 'Hortlak! Sıçramadan önce yana kaç',
  'kor-ceset': 'Kor Ceset! Yanında patlar, uzaktan öldür',
  cazi: 'Cazı! Yeşil büyüsünden kaç, sonra yakala',
  gulyabani: 'Gulyabani! Ağır vurur, arkasına geç',
  'alaz-cini': 'Alaz Cini! Üç kor birden atar, aralarından sıyrıl'
};
export const enemyWarning = id => typeof id === 'string' && Object.hasOwn(ENEMIES, id) ? ENEMIES[id] : null;
