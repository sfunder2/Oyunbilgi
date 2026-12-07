'use strict';
// Macera: fetih haritasının altı diyarı tek kişilik kampanyaya dönüşür.
// Her diyarda dört soru savaşı ve bir boss var. Bir sonraki bölüm, öncekini kazanınca açılır.
const { BOSSES } = require('./arena-progression');

const REALMS = Object.freeze([
  { id: 'buz', name: 'Buz Krallığı', color: '#7fd3ff', theme: /retro|arcade|platform|nintendo|konsol/i, themeName: 'Retro ve konsollar', boss: 'frost', backdrop: 'arena-frost',
    story: 'Kuzey kalesinin kapıları buz tuttu. Eski oyunların bilgeliğiyle buzu çöz ve geçidi aç.',
    enemies: ['Kırağı Yavrusu', 'Buz Kurdu', 'Ayaz Ulumacısı', 'Tipi Alfası'] },
  { id: 'ejder', name: 'Ejderha Diyarı', color: '#ff7a4d', theme: /rpg|rol yapma|fantastik|evren|hikâye/i, themeName: 'RPG ve fantastik', boss: 'flame', backdrop: 'boss-cavern',
    story: 'Kızıl vadide ejderha yumurtaları çatlıyor. Efsaneleri bilen tek kahraman sensin.',
    enemies: ['Kor Yavrusu', 'Lav Semenderi', 'Kül Pençesi', 'Kızıl Semender'] },
  { id: 'golge', name: 'Gölge Ormanı', color: '#b48cff', theme: /korku|gerilim|gizli|easter/i, themeName: 'Korku ve sırlar', boss: 'shadow', backdrop: 'arena-shadow',
    story: 'Sis ormanı yuttu. Karanlıkta yolunu ancak korkunun sırlarını bilen bulur.',
    enemies: ['Sis Ruhu', 'Gece Fenercisi', 'Zincirli Hortlak', 'Gölge Efendisi'] },
  { id: 'ates', name: 'Ateş Ülkesi', color: '#ff5d5d', theme: /fps|nişancı|counter|call of duty|silah/i, themeName: 'FPS ve nişancı', boss: 'flame', backdrop: 'boss-cavern',
    story: 'Volkan kalesinde savaş çanları çalıyor. Keskin nişancılar burada sınanır.',
    enemies: ['Kıvılcım Taşı', 'Alev Golemi', 'Volkan Yumruğu', 'Magma Devi'] },
  { id: 'altin', name: 'Altın Vadi', color: '#ffd166', theme: /strateji|simülasyon|yarış|spor|fifa/i, themeName: 'Strateji, yarış ve spor', boss: 'frost', backdrop: 'expedition-road',
    story: 'Vadinin hazinesi kilitli. Kilidi ancak plan yapan ve hızlı düşünen açar.',
    enemies: ['Kum Akrebi', 'Altın Kıskaç', 'Hazine Bekçisi', 'Güneş Akrebi'] },
  { id: 'kristal', name: 'Kristal Adaları', color: '#5ef2c4', theme: /uzman|mekanik|boss|espor|başarım|dlc/i, themeName: 'Uzman bilgiler', boss: 'shadow', backdrop: 'arena-frost',
    story: 'Son adalarda kristal kule yükseliyor. Yalnızca ustalar kulenin tepesine çıkabilir.',
    enemies: ['Kristal Kıymık', 'Prizma Muhafız', 'Ayna Bekçisi', 'Kule Muhafızı'] },
]);
const STAGES = 5; // 4 savaş + 1 boss
const BATTLE = { rounds: 1, questionsPerRound: 5, baseHP: 300, hpPerRealm: 40 };
const FIRST_CLEAR_GOLD = { battle: 20, boss: 60 };

const key = (realm, stage) => realm + ':' + stage;

function progress(user) {
  const c = (user.campaign ||= {});
  c.stars ||= {};
  return c;
}

function cleared(stars, realm, stage) {
  return (stars[key(realm, stage)] || 0) > 0;
}

function unlocked(stars, realm, stage) {
  if (stage > 0) return cleared(stars, realm, stage - 1);
  return realm === 0 || cleared(stars, realm - 1, STAGES - 1);
}

/** Bir savaşın ayarları. Geçersiz ya da kilitli bölüm için hata verir. */
function stageConfig(user, realm, stage) {
  if (!Number.isInteger(realm) || !Number.isInteger(stage) || realm < 0 || realm >= REALMS.length || stage < 0 || stage >= STAGES) throw Error('Geçersiz bölüm.');
  if (!unlocked(progress(user).stars, realm, stage)) throw Error('Bu bölüm henüz açılmadı.');
  const r = REALMS[realm];
  if (stage === STAGES - 1) return { variant: 'boss', bossId: r.boss, campaign: { realm, stage }, theme: r.theme };
  const hp = BATTLE.baseHP + BATTLE.hpPerRealm * realm + 20 * stage;
  return { variant: 'campaign', rounds: BATTLE.rounds, questionsPerRound: BATTLE.questionsPerRound, campaign: { realm, stage }, theme: r.theme,
    enemy: { name: r.enemies[stage], stage, realm: r.id, color: r.color, backdrop: r.backdrop, art: r.boss, hp, maxHP: hp } };
}

/** Yıldız: kazanınca 1, en fazla bir yanlışla 2, hiç yanlışsız 3. */
function starsFor(won, wrong) {
  if (!won) return 0;
  return wrong === 0 ? 3 : wrong <= 1 ? 2 : 1;
}

/** Maç sonu: ilerlemeyi kaydeder, ilk zaferde altın verir. */
function record(user, summary, member) {
  const info = summary.campaign;
  if (!info) return null;
  const won = summary.variant === 'boss' ? summary.bossDefeated === true : summary.enemyDefeated === true;
  const wrong = Math.max(0, (summary.totalQuestions || 0) - (member.correct || 0));
  const stars = starsFor(won, wrong);
  const c = progress(user);
  const k = key(info.realm, info.stage);
  const first = stars > 0 && !c.stars[k];
  if (stars > (c.stars[k] || 0)) c.stars[k] = stars;
  let gold = 0;
  if (first) {
    gold = info.stage === STAGES - 1 ? FIRST_CLEAR_GOLD.boss : FIRST_CLEAR_GOLD.battle;
    const w = require('./shop').wallet(user);
    w.gold += gold;
  }
  return { realm: info.realm, stage: info.stage, won, stars, best: c.stars[k] || 0, first, gold };
}

function snapshot(user) {
  const stars = progress(user).stars;
  return {
    realms: REALMS.map((r, i) => ({
      id: r.id, name: r.name, color: r.color, story: r.story, themeName: r.themeName, backdrop: r.backdrop,
      unlocked: unlocked(stars, i, 0),
      complete: cleared(stars, i, STAGES - 1),
      stars: Array.from({ length: STAGES }, (_, s) => stars[key(i, s)] || 0).reduce((a, b) => a + b, 0),
      stages: Array.from({ length: STAGES }, (_, s) => ({
        stage: s,
        boss: s === STAGES - 1,
        name: s === STAGES - 1 ? BOSSES[r.boss] : r.enemies[s],
        stars: stars[key(i, s)] || 0,
        unlocked: unlocked(stars, i, s),
      })),
    })),
    totalStars: Object.values(stars).reduce((a, b) => a + b, 0),
    maxStars: REALMS.length * STAGES * 3,
  };
}

module.exports = { REALMS, STAGES, BATTLE, FIRST_CLEAR_GOLD, key, unlocked, stageConfig, starsFor, record, snapshot };
