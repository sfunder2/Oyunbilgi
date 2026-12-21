'use strict';
// Gölge Avcısı: kalıcı yetenek ağacı ve uzmanlaşma.
//
// Ağaçlar tamamen veriyle tanımlanır: sınıf -> 3 dal -> 7 düğüm. Kod hiçbir sınıfın adını bilmez,
// yeni bir sınıf yalnızca TREES'e bir kayıt eklenerek gelir. Puanlar hesap seviyesinden (hero.js)
// türetilir, saklanmaz; böylece XP sistemiyle çelişemez ve kopyalanamaz. Her sınıfın ağacı ayrı
// harcanır: sınıf değiştiren oyuncu diğer sınıftaki seçimlerini kaybetmez.
//
// Kayıt: user.avci.talents (envanterin user.avci v1 nesnesi içinde; envanter, altın ve sınıf
// alanlarına dokunulmaz, yalnızca sıfırlama ücreti user.avci.gold'dan düşülür):
//   talents: {
//     ranks:  { [düğümAnahtarı]: kademe },   anahtarlar sınıf önekli: 'savasci.demir-deri'
//     spec:   { [sınıf]: dalKimliği },
//     resets: { [sınıf]: sıfırlamaSayısı },
//   }
//
// Kurallar sunucuda: ön koşul, dal kademesi eşiği, uzmanlık kilidi ve puan sayısı burada
// doğrulanır. İstemci yalnızca hangi düğümü açmak istediğini bildirir.
const hero = require('./hero');

const MAX_POINTS = 30; // seviye 31'de dolar; uzmanlık dalı + diğer dalların alt kademeleri ~36 puan ister, seçim yapmak gerekir
const SPEC_LEVEL = 10; // uzmanlık seçimi bu hesap seviyesinde açılır
const TIER_POINTS = Object.freeze([0, 0, 2, 5, 8, 12]); // kademe t için dalda harcanmış en az puan
const SPEC_TIER = 4; // bu kademe ve üstü yalnızca uzmanlık dalında açılır
const RESET_STEP = 150; // ilk sıfırlama ücretsiz, sonra 150, 300, ... altın
const RESET_MAX = 1500;

// Etki türleri. Unity tarafı bu anahtarları savaş değerlerine uygular; oranlar 0.05 = %5.
// İlk altı anahtar envanterin eşya statlarıyla (src/items.js, Unity GearItem) aynı adı taşır; ağaç
// bunları oran olarak büyütür. Diğerleri yalnızca yetenek ağacından gelir.
const STATS = Object.freeze({
  damage: 'Hasar',
  reach: 'Menzil',
  health: 'Can',
  defense: 'Zırh',
  spirit: 'Ruh (kaynak yenilenmesi)',
  radius: 'Alan etkisi',
  attackSpeed: 'Saldırı hızı',
  moveSpeed: 'Hareket hızı',
  critChance: 'Kritik şansı',
  critDamage: 'Kritik hasarı',
  cooldown: 'Bekleme süresi azalması',
  lifesteal: 'Can çalma',
  dodge: 'Kaçınma',
  block: 'Blok şansı',
  dot: 'Süreli hasar',
});

const n = (id, name, tier, max, effect, desc, req = []) => ({ id, name, tier, max, effect, desc, req });
const stat = (key, per) => ({ stat: key, per });
const active = (key) => ({ active: key });

const TREES = Object.freeze({
  savasci: {
    name: 'Savaşçı',
    color: '#e0794f',
    resource: 'Öfke',
    branches: [
      {
        id: 'kale', name: 'Kale', role: 'Savunma', color: '#c9a65b',
        spec: { name: 'Yıkılmaz Kale', desc: 'Can %15, blok şansı %8 artar.', effects: [stat('health', 0.15), stat('block', 0.08)] },
        nodes: [
          n('demir-deri', 'Demir Deri', 1, 3, stat('defense', 0.04), 'Zırhın her kademede %4 artar.'),
          n('kalkan-ustasi', 'Kalkan Ustası', 1, 3, stat('block', 0.03), 'Blok şansın her kademede %3 artar.'),
          n('dayaniklilik', 'Dayanıklılık', 2, 3, stat('health', 0.05), 'Canın her kademede %5 artar.', ['demir-deri']),
          n('kalkan-darbesi', 'Kalkan Darbesi', 3, 1, active('kalkan-darbesi'), 'Önündeki düşmanları sersemleten kalkan vuruşu açılır.', ['kalkan-ustasi']),
          n('karsi-saldiri', 'Karşı Saldırı', 3, 2, stat('damage', 0.04), 'Blok sonrası vuruşların daha sert iner: hasar her kademede %4.', ['kalkan-ustasi']),
          n('son-siper', 'Son Siper', 4, 2, stat('defense', 0.08), 'Zırhın her kademede %8 daha artar.', ['dayaniklilik']),
          n('demir-kale', 'Demir Kale', 5, 1, active('demir-kale'), 'Birkaç saniye hasar almayan duruş açılır.', ['son-siper', 'kalkan-darbesi']),
        ],
      },
      {
        id: 'kasap', name: 'Kasap', role: 'Yakın hasar', color: '#d9503f',
        spec: { name: 'Kan Fırtınası', desc: 'Hasar %10, saldırı hızı %8 artar.', effects: [stat('damage', 0.1), stat('attackSpeed', 0.08)] },
        nodes: [
          n('keskin-kilic', 'Keskin Kılıç', 1, 3, stat('damage', 0.04), 'Hasarın her kademede %4 artar.'),
          n('hizli-el', 'Hızlı El', 1, 3, stat('attackSpeed', 0.03), 'Saldırı hızın her kademede %3 artar.'),
          n('genis-savurus', 'Geniş Savuruş', 2, 2, stat('radius', 0.08), 'Kılıç yayın her kademede %8 genişler.', ['keskin-kilic']),
          n('yarma', 'Yarma', 3, 1, active('yarma'), 'Zırhı yok sayan dikey güçlü vuruş açılır.', ['genis-savurus']),
          n('kan-tadi', 'Kan Tadı', 3, 2, stat('lifesteal', 0.02), 'Vurduğun hasarın %2’si kadar can kazanırsın (kademe başına).', ['hizli-el']),
          n('ofke-patlamasi', 'Öfke Patlaması', 4, 2, stat('critDamage', 0.12), 'Kritik hasarın her kademede %12 artar.', ['yarma']),
          n('kasirga', 'Kasırga', 5, 1, active('kasirga'), 'Etrafında dönerek herkese vuran kasırga açılır.', ['ofke-patlamasi', 'kan-tadi']),
        ],
      },
      {
        id: 'komutan', name: 'Komutan', role: 'Destek ve kontrol', color: '#7fa7d8',
        spec: { name: 'Savaş Borusu', desc: 'Bekleme süreleri %10 kısalır, öfke %15 hızlı dolar.', effects: [stat('cooldown', 0.1), stat('spirit', 0.15)] },
        nodes: [
          n('savas-cigligi', 'Savaş Çığlığı', 1, 1, active('savas-cigligi'), 'Yakındaki düşmanları korkutan çığlık açılır.'),
          n('kararlilik', 'Kararlılık', 1, 3, stat('spirit', 0.05), 'Öfken her kademede %5 hızlı dolar.'),
          n('hucum', 'Hücum', 2, 2, stat('moveSpeed', 0.04), 'Hareket hızın her kademede %4 artar.', ['kararlilik']),
          n('sancak', 'Sancak', 3, 1, active('sancak'), 'Yere dikilen, çevresinde hasarı artıran sancak açılır.', ['savas-cigligi']),
          n('disiplin', 'Disiplin', 3, 3, stat('cooldown', 0.03), 'Bekleme sürelerin her kademede %3 kısalır.', ['hucum']),
          n('demir-irade', 'Demir İrade', 4, 2, stat('health', 0.06), 'Canın her kademede %6 artar.', ['disiplin']),
          n('ordu-ruhu', 'Ordu Ruhu', 5, 1, active('ordu-ruhu'), 'Yanında savaşan hayalet askerler çağırırsın.', ['demir-irade', 'sancak']),
        ],
      },
    ],
  },
  suikastci: {
    name: 'Suikastçı',
    color: '#9c7ce0',
    resource: 'Enerji',
    branches: [
      {
        id: 'golge', name: 'Gölge', role: 'Gizlilik ve kaçınma', color: '#7a6ad0',
        spec: { name: 'Gece Örtüsü', desc: 'Kaçınma %10, hareket hızı %8 artar.', effects: [stat('dodge', 0.1), stat('moveSpeed', 0.08)] },
        nodes: [
          n('sessiz-adim', 'Sessiz Adım', 1, 3, stat('moveSpeed', 0.03), 'Hareket hızın her kademede %3 artar.'),
          n('ceviklik', 'Çeviklik', 1, 3, stat('dodge', 0.03), 'Kaçınman her kademede %3 artar.'),
          n('golge-adimi', 'Gölge Adımı', 2, 1, active('golge-adimi'), 'Hedefin arkasına ışınlanan adım açılır.', ['sessiz-adim']),
          n('duman-bombasi', 'Duman Bombası', 3, 1, active('duman-bombasi'), 'Düşmanları kör eden duman açılır.', ['ceviklik']),
          n('pusu', 'Pusu', 3, 2, stat('critChance', 0.04), 'Kritik şansın her kademede %4 artar.', ['golge-adimi']),
          n('karanlik-perde', 'Karanlık Perde', 4, 2, stat('dodge', 0.05), 'Kaçınman her kademede %5 daha artar.', ['duman-bombasi']),
          n('gece-yuruyusu', 'Gece Yürüyüşü', 5, 1, active('gece-yuruyusu'), 'Kısa süre görünmez olup ilk vuruşunda üç kat hasar verirsin.', ['karanlik-perde', 'pusu']),
        ],
      },
      {
        id: 'zehir', name: 'Zehir', role: 'Süreli hasar', color: '#6fc35a',
        spec: { name: 'Zehir Ustası', desc: 'Süreli hasar %20, alan etkisi %10 artar.', effects: [stat('dot', 0.2), stat('radius', 0.1)] },
        nodes: [
          n('zehirli-uc', 'Zehirli Uç', 1, 3, stat('dot', 0.06), 'Zehir hasarın her kademede %6 artar.'),
          n('hizli-damla', 'Hızlı Damla', 1, 2, stat('attackSpeed', 0.03), 'Saldırı hızın her kademede %3 artar.'),
          n('zehir-bulutu', 'Zehir Bulutu', 2, 1, active('zehir-bulutu'), 'Yere zehirli bulut bırakırsın.', ['zehirli-uc']),
          n('yayilma', 'Yayılma', 3, 2, stat('radius', 0.08), 'Zehir alanın her kademede %8 genişler.', ['zehir-bulutu']),
          n('kan-zehri', 'Kan Zehri', 3, 2, stat('lifesteal', 0.015), 'Zehir hasarının bir kısmı sana can olarak döner.', ['hizli-damla']),
          n('olumcul-doz', 'Ölümcül Doz', 4, 2, stat('dot', 0.1), 'Zehir hasarın her kademede %10 daha artar.', ['yayilma']),
          n('veba', 'Veba', 5, 1, active('veba'), 'Ölen zehirli düşman zehri yanındakilere bulaştırır.', ['olumcul-doz', 'kan-zehri']),
        ],
      },
      {
        id: 'bicak', name: 'Bıçak', role: 'Kritik vuruş', color: '#e0c06a',
        spec: { name: 'Kanlı Hançer', desc: 'Kritik şansı %8, kritik hasarı %20 artar.', effects: [stat('critChance', 0.08), stat('critDamage', 0.2)] },
        nodes: [
          n('keskin-hancer', 'Keskin Hançer', 1, 3, stat('damage', 0.04), 'Hasarın her kademede %4 artar.'),
          n('zayif-nokta', 'Zayıf Nokta', 1, 3, stat('critChance', 0.03), 'Kritik şansın her kademede %3 artar.'),
          n('arkadan-vurus', 'Arkadan Vuruş', 2, 2, stat('critDamage', 0.1), 'Kritik hasarın her kademede %10 artar.', ['zayif-nokta']),
          n('hancer-yagmuru', 'Hançer Yağmuru', 3, 1, active('hancer-yagmuru'), 'Önündeki yelpazeye hançer fırlatırsın.', ['keskin-hancer']),
          n('ritim', 'Ritim', 3, 3, stat('attackSpeed', 0.03), 'Saldırı hızın her kademede %3 artar.', ['arkadan-vurus']),
          n('infaz', 'İnfaz', 4, 2, stat('damage', 0.08), 'Canı az düşmanlara hasarın her kademede %8 artar.', ['ritim']),
          n('olum-dansi', 'Ölüm Dansı', 5, 1, active('olum-dansi'), 'Yakındaki düşmanlar arasında zıplayarak art arda vurursun.', ['infaz', 'hancer-yagmuru']),
        ],
      },
    ],
  },
  buyucu: {
    name: 'Büyücü',
    color: '#5fb4e6',
    resource: 'Mana',
    branches: [
      {
        id: 'ates', name: 'Ateş', role: 'Patlayıcı hasar', color: '#f07a3a',
        spec: { name: 'Alev Çağıran', desc: 'Hasar %12, alan etkisi %10 artar.', effects: [stat('damage', 0.12), stat('radius', 0.1)] },
        nodes: [
          n('kivilcim', 'Kıvılcım', 1, 3, stat('damage', 0.04), 'Büyü hasarın her kademede %4 artar.'),
          n('yanik', 'Yanık', 1, 3, stat('dot', 0.06), 'Yanma hasarın her kademede %6 artar.'),
          n('ates-topu', 'Ateş Topu', 2, 1, active('ates-topu'), 'Çarptığı yerde patlayan ateş topu açılır.', ['kivilcim']),
          n('genis-patlama', 'Geniş Patlama', 3, 2, stat('radius', 0.08), 'Patlama alanın her kademede %8 genişler.', ['ates-topu']),
          n('kor', 'Kor', 3, 2, stat('critChance', 0.03), 'Kritik şansın her kademede %3 artar.', ['yanik']),
          n('cehennem', 'Cehennem', 4, 2, stat('critDamage', 0.12), 'Kritik hasarın her kademede %12 artar.', ['genis-patlama']),
          n('meteor', 'Meteor', 5, 1, active('meteor'), 'Gökten büyük bir meteor indirirsin.', ['cehennem', 'kor']),
        ],
      },
      {
        id: 'buz', name: 'Buz', role: 'Kontrol ve savunma', color: '#7fd6f2',
        spec: { name: 'Kış Kalbi', desc: 'Zırh %12, bekleme süreleri %10 kısalır.', effects: [stat('defense', 0.12), stat('cooldown', 0.1)] },
        nodes: [
          n('ayaz', 'Ayaz', 1, 3, stat('defense', 0.04), 'Zırhın her kademede %4 artar.'),
          n('buz-oku', 'Buz Oku', 1, 1, active('buz-oku'), 'Düşmanı yavaşlatan buz oku açılır.'),
          n('donma', 'Donma', 2, 3, stat('cooldown', 0.03), 'Bekleme sürelerin her kademede %3 kısalır.', ['buz-oku']),
          n('buz-zirhi', 'Buz Zırhı', 3, 1, active('buz-zirhi'), 'Vuranı donduran buz kabuğu açılır.', ['ayaz']),
          n('sogukluk', 'Soğukluk', 3, 2, stat('reach', 0.06), 'Büyü menzilin her kademede %6 artar.', ['donma']),
          n('kar-firtinasi', 'Kar Fırtınası', 4, 2, stat('radius', 0.1), 'Buz alanın her kademede %10 genişler.', ['sogukluk']),
          n('mutlak-sifir', 'Mutlak Sıfır', 5, 1, active('mutlak-sifir'), 'Çevrendeki her şeyi kısa süre dondurursun.', ['kar-firtinasi', 'buz-zirhi']),
        ],
      },
      {
        id: 'ruh', name: 'Ruh', role: 'Mana ve büyü akışı', color: '#c38bf0',
        spec: { name: 'Ruh Bilgesi', desc: 'Mana %20 hızlı dolar, menzil %10 artar.', effects: [stat('spirit', 0.2), stat('reach', 0.1)] },
        nodes: [
          n('derin-nefes', 'Derin Nefes', 1, 3, stat('spirit', 0.05), 'Manan her kademede %5 hızlı dolar.'),
          n('isinlanma', 'Işınlanma', 1, 1, active('isinlanma'), 'Kısa mesafeye ışınlanma açılır.'),
          n('akis', 'Akış', 2, 3, stat('attackSpeed', 0.03), 'Büyü hızın her kademede %3 artar.', ['derin-nefes']),
          n('ruh-kalkani', 'Ruh Kalkanı', 3, 1, active('ruh-kalkani'), 'Hasarı manayla emen kalkan açılır.', ['isinlanma']),
          n('ruh-emme', 'Ruh Emme', 3, 2, stat('lifesteal', 0.015), 'Büyü hasarının bir kısmı sana can olarak döner.', ['akis']),
          n('bilgelik', 'Bilgelik', 4, 2, stat('cooldown', 0.05), 'Bekleme sürelerin her kademede %5 kısalır.', ['ruh-emme']),
          n('ruh-firtinasi', 'Ruh Fırtınası', 5, 1, active('ruh-firtinasi'), 'Etrafında dönen ruh mermileri düşmanları kovalar.', ['bilgelik', 'ruh-kalkani']),
        ],
      },
    ],
  },
});

// Hızlı arama: 'sinif.dugum' -> { classId, branch, node }
const INDEX = new Map();
for (const [classId, tree] of Object.entries(TREES)) {
  for (const branch of tree.branches) {
    for (const node of branch.nodes) INDEX.set(classId + '.' + node.id, { classId, branch, node });
  }
}

/** Ağaç verisinin kendi içinde tutarlı olduğunu doğrular (testler ve açılış için). */
function validateTrees(trees = TREES) {
  const problems = [];
  for (const [classId, tree] of Object.entries(trees)) {
    if (tree.branches.length !== 3) problems.push(classId + ': 3 dal olmalı');
    for (const b of tree.branches) {
      const ids = new Set(b.nodes.map((x) => x.id));
      if (b.nodes.length < 6 || b.nodes.length > 8) problems.push(`${classId}.${b.id}: 6–8 düğüm olmalı`);
      for (const node of b.nodes) {
        if (!(node.tier >= 1 && node.tier < TIER_POINTS.length)) problems.push(`${classId}.${node.id}: geçersiz kademe`);
        if (!(node.max >= 1)) problems.push(`${classId}.${node.id}: geçersiz en çok kademe`);
        const e = node.effect || {};
        if (e.stat ? !Object.hasOwn(STATS, e.stat) : !e.active) problems.push(`${classId}.${node.id}: geçersiz etki`);
        for (const r of node.req) {
          const dep = b.nodes.find((x) => x.id === r);
          if (!ids.has(r)) problems.push(`${classId}.${node.id}: ön koşul ${r} aynı dalda yok`);
          else if (dep.tier >= node.tier) problems.push(`${classId}.${node.id}: ön koşul daha alt kademede olmalı`);
        }
      }
    }
  }
  return problems;
}

function treeOf(classId) {
  if (!Object.hasOwn(TREES, classId)) throw Error('Geçersiz sınıf.');
  return TREES[classId];
}

/** user.avci kaydını hazırlar; envanter ya da sınıf alanlarına dokunmaz. */
function profile(user) {
  const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  if (!obj(user.avci)) user.avci = {};
  const a = user.avci;
  if (!obj(a.talents)) a.talents = {};
  const t = a.talents;
  if (!obj(t.ranks)) t.ranks = {};
  if (!obj(t.spec)) t.spec = {};
  if (!obj(t.resets)) t.resets = {};
  return a;
}

function levelOf(user) {
  return hero.levelOf(user?.platform?.xp || 0);
}

function pointsFor(level) {
  return Math.max(0, Math.min(MAX_POINTS, level - 1));
}

function rankOf(skills, classId, nodeId) {
  const r = Math.floor(Number(skills?.[classId + '.' + nodeId]) || 0);
  return r > 0 ? r : 0;
}

function spentIn(skills, classId, branch) {
  return branch.nodes.reduce((s, x) => s + Math.min(x.max, rankOf(skills, classId, x.id)), 0);
}

function spentTotal(skills, classId) {
  return treeOf(classId).branches.reduce((s, b) => s + spentIn(skills, classId, b), 0);
}

function resetCost(resets) {
  return Math.min(RESET_MAX, Math.max(0, Math.floor(resets || 0)) * RESET_STEP);
}

/** Bir düğüm neden açılamıyor? null ise açılabilir. */
function blocker(state, classId, branch, node) {
  const { skills, spec, level, available } = state;
  const rank = rankOf(skills, classId, node.id);
  if (rank >= node.max) return 'Bu yetenek en üst kademede.';
  if (available < 1) return 'Yetenek puanın kalmadı.';
  const need = TIER_POINTS[node.tier];
  if (spentIn(skills, classId, branch) < need) return `Bu kademe için ${branch.name} dalında ${need} puan gerekir.`;
  if (node.tier >= SPEC_TIER) {
    if (level < SPEC_LEVEL) return `Uzmanlık ${SPEC_LEVEL}. seviyede açılır.`;
    if (spec !== branch.id) return `Yalnızca ${branch.name} uzmanlığında açılır.`;
  }
  const missing = node.req.find((r) => rankOf(skills, classId, r) < 1);
  if (missing) return `Önce ${branch.nodes.find((x) => x.id === missing).name} açılmalı.`;
  return null;
}

function stateOf(user, classId) {
  const a = profile(user);
  treeOf(classId);
  const level = levelOf(user);
  const points = pointsFor(level);
  const spent = spentTotal(a.talents.ranks, classId);
  const spec = Object.hasOwn(a.talents.spec, classId) ? a.talents.spec[classId] : null;
  return { a, level, points, spent, available: Math.max(0, points - spent), spec, skills: a.talents.ranks };
}

/** Savaşa uygulanacak toplam etkiler: Unity koşu başında bunu okur. */
function effects(user, classId) {
  const s = stateOf(user, classId);
  const tree = treeOf(classId);
  const stats = {};
  const actives = [];
  for (const b of tree.branches) {
    for (const node of b.nodes) {
      const rank = Math.min(node.max, rankOf(s.skills, classId, node.id));
      if (!rank) continue;
      if (node.effect.stat) stats[node.effect.stat] = (stats[node.effect.stat] || 0) + node.effect.per * rank;
      else actives.push(node.effect.active);
    }
    if (s.spec === b.id) for (const e of b.spec.effects) stats[e.stat] = (stats[e.stat] || 0) + e.per;
  }
  for (const k of Object.keys(stats)) stats[k] = Math.round(stats[k] * 1000) / 1000;
  return { class: classId, specialization: s.spec, stats, actives };
}

/** Ağaç ekranı için tam görünüm. */
function snapshot(user, classId) {
  const a = profile(user);
  const id = classId ?? (Object.hasOwn(TREES, a.class) ? a.class : Object.keys(TREES)[0]);
  const s = stateOf(user, id);
  const tree = treeOf(id);
  const resets = Math.floor(a.talents.resets[id] || 0);
  return {
    class: id,
    activeClass: Object.hasOwn(TREES, a.class) ? a.class : null,
    classes: Object.entries(TREES).map(([cid, t]) => ({ id: cid, name: t.name, color: t.color, resource: t.resource, spent: spentTotal(a.talents.ranks, cid) })),
    name: tree.name,
    color: tree.color,
    level: s.level,
    points: s.points,
    spent: s.spent,
    available: s.available,
    maxPoints: MAX_POINTS,
    specLevel: SPEC_LEVEL,
    specTier: SPEC_TIER,
    tierPoints: TIER_POINTS,
    specialization: s.spec,
    canSpecialize: s.level >= SPEC_LEVEL && !s.spec,
    reset: { count: resets, cost: resetCost(resets), gold: Math.floor(a.gold || 0) },
    stats: STATS,
    branches: tree.branches.map((b) => ({
      id: b.id, name: b.name, role: b.role, color: b.color, spec: b.spec,
      spent: spentIn(s.skills, id, b),
      nodes: b.nodes.map((node) => {
        const rank = Math.min(node.max, rankOf(s.skills, id, node.id));
        const why = blocker(s, id, b, node);
        return { ...node, key: id + '.' + node.id, rank, open: !why, reason: why, specOnly: node.tier >= SPEC_TIER };
      }),
    })),
    effects: effects(user, id),
  };
}

function needClass(input) {
  const classId = String(input?.sinif ?? input?.class ?? '');
  treeOf(classId);
  return classId;
}

/** Bir düğüme bir kademe ekler. `rank` verilirse çift tıklamaya karşı beklenen mevcut kademe kontrol edilir. */
function learn(store, user, input = {}) {
  const classId = needClass(input);
  const nodeId = String(input.dugum ?? input.node ?? '');
  const hit = INDEX.get(classId + '.' + nodeId);
  if (!hit) throw Error('Böyle bir yetenek yok.');
  const s = stateOf(user, classId);
  const current = rankOf(s.skills, classId, nodeId);
  if (input.rank !== undefined && Number(input.rank) !== current) throw Error('Ağaç değişti, sayfayı yenile.');
  const why = blocker(s, classId, hit.branch, hit.node);
  if (why) throw Error(why);
  s.a.talents.ranks[classId + '.' + nodeId] = current + 1;
  store?.save();
  return snapshot(user, classId);
}

/** Uzmanlık dalını seçer. Değiştirmek için ağaç sıfırlanır. */
function specialize(store, user, input = {}) {
  const classId = needClass(input);
  const branchId = String(input.dal ?? input.branch ?? '');
  const s = stateOf(user, classId);
  if (s.level < SPEC_LEVEL) throw Error(`Uzmanlık ${SPEC_LEVEL}. seviyede açılır.`);
  if (!treeOf(classId).branches.some((b) => b.id === branchId)) throw Error('Geçersiz dal.');
  if (s.spec) throw Error('Uzmanlık zaten seçildi. Değiştirmek için ağacı sıfırla.');
  s.a.talents.spec[classId] = branchId;
  store?.save();
  return snapshot(user, classId);
}

/** Sınıfın ağacını ve uzmanlığını sıfırlar. İlki ücretsiz, sonrakiler altın ister (user.avci.gold). */
function reset(store, user, input = {}) {
  const classId = needClass(input);
  const a = profile(user);
  const keys = Object.keys(a.talents.ranks).filter((k) => k.startsWith(classId + '.'));
  if (!keys.length && !a.talents.spec[classId]) throw Error('Sıfırlanacak bir şey yok.');
  const cost = resetCost(a.talents.resets[classId]);
  const gold = Math.floor(a.gold || 0);
  if (cost > gold) throw Error(`Sıfırlamak için ${cost} altın gerekir.`);
  if (cost) a.gold = gold - cost;
  for (const k of keys) delete a.talents.ranks[k];
  delete a.talents.spec[classId];
  a.talents.resets[classId] = Math.floor(a.talents.resets[classId] || 0) + 1;
  store?.save();
  return snapshot(user, classId);
}

/** Oyuncunun oynadığı sınıfı kaydeder (Gece Hücumu sınıf seçimi). Ağaçlar ve puanlar değişmez. */
function choose(store, user, input = {}) {
  const classId = needClass(input);
  const a = profile(user);
  if (a.class !== classId) { a.class = classId; store?.save(); }
  return snapshot(user, classId);
}

/** Tek uç: POST /api/avci/yetenek { islem: 'ac' | 'uzman' | 'sifirla' | 'sec', sinif, dugum?, dal? } */
function act(store, user, input = {}) {
  const op = String(input.islem ?? 'ac');
  if (op === 'sec') return choose(store, user, input);
  if (op === 'ac') return learn(store, user, input);
  if (op === 'uzman') return specialize(store, user, input);
  if (op === 'sifirla') return reset(store, user, input);
  throw Error('Geçersiz işlem.');
}

module.exports = {
  MAX_POINTS, SPEC_LEVEL, SPEC_TIER, TIER_POINTS, RESET_STEP, RESET_MAX, STATS, TREES,
  validateTrees, pointsFor, resetCost, snapshot, effects, learn, specialize, reset, choose, act, profile,
};
