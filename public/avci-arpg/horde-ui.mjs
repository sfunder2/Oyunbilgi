// UI only. Unity owns elapsed time, essence, levels and upgrade application.
export function clock(seconds) {
  const value=Number(seconds);
  const s=Number.isFinite(value)?Math.max(0,Math.floor(value)):0;
  return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
}
export function upgradeChoices(data) {
  if(typeof data!=='string'||!/^\d+\|\d+\|\d+\|\d+$/.test(data))return null;
  const [level,blade,haste,storm]=data.split('|').map(Number);
  if(![level,blade,haste,storm].every(Number.isSafeInteger)||level<2||blade+haste+storm!==level-2)return null;
  return {level, choices:[
    ['Keskin Çelik',blade>=8?'+7 bıçak hasarı · menzil azami':'+7 bıçak hasarı · menzil artar',blade],
    ['Gölge Adımı',haste>=9?'+5 azami can · hız sınırına ulaşıldı':'Daha hızlı hareket ve saldırı (üst sınırlı)',haste],
    ['Ruh Fırtınası',storm?'Fırtına ve ruh kıvılcımı güçlenir':'Otomatik alan fırtınasını aç · kıvılcım güçlenir',storm]
  ]};
}
