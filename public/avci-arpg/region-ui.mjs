// Presentation/validation only: Unity owns the region world, its enemies and the boss script.
// The page picks a region through the address (?bolge=id) because the world is built at load.
export const REGIONS = [
  { id: 'mezarlik', title: 'Lanetli Mezarlık', boss: 'Gece Muhafızı', text: 'Mezar taşları arasında kamp ateşini koru.' },
  { id: 'donmus-orman', title: 'Donmuş Orman', boss: 'Kırağan', text: 'Karlı çamlar ve balbal taşları. Buz dikenlerinden ve ayaz halkalarından kaç.' },
  { id: 'kor-vadisi', title: 'Kor Vadisi', boss: 'Alazhan', text: 'Lav çatlakları ve kara kayalar. Alaz Cinlerinin üçlü korundan sıyrıl.' }
];
const ids = REGIONS.map(r => r.id);
const str = (v, n) => typeof v === 'string' && v.length > 0 && v.length <= n;

export function readRegion(data) {
  let v; try { v = JSON.parse(data); } catch { return null; }
  if (!v || !ids.includes(v.id) || !str(v.title, 48) || !str(v.boss, 48)) return null;
  return {
    id: v.id, title: v.title, boss: v.boss,
    subtitle: str(v.subtitle, 120) ? v.subtitle : '',
    bossEpithet: str(v.bossEpithet, 48) ? v.bossEpithet : '',
    scripted: v.scripted === true
  };
}

export function regionFromSearch(search) {
  const id = new URLSearchParams(search || '').get('bolge');
  return ids.includes(id) ? id : 'mezarlik';
}

// Keeps unrelated query parameters; the default region uses a clean address.
export function regionSearch(search, id) {
  const q = new URLSearchParams(search || '');
  if (!ids.includes(id) || id === 'mezarlik') q.delete('bolge'); else q.set('bolge', id);
  const s = q.toString();
  return s ? '?' + s : '';
}

const phaseText = { 2: 'öfkelendi · yardımcı düşmanlar uyanıyor' };
export function bossPhaseText(boss, phase) {
  const n = Number(phase);
  return Number.isSafeInteger(n) && phaseText[n] ? boss + ' ' + phaseText[n] : null;
}

export function bossSkillText(data) {
  return str(data, 40) && /^[\p{L} ]+$/u.test(data) ? data : null;
}
