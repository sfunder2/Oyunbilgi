'use strict';
// "+XP" bildirimi: sunucudan gelen her XP ödülü (xpGrant) ekranın üstünde kısa bir rozet olarak görünür.
// Ana menü, maç sonu, günlük sorular ve Hikâye modu aynı dosyayı kullanır.
(() => {
  const css = `
.xp-toasts{position:fixed;top:max(12px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:9999;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none}
.xp-toast{display:flex;align-items:center;gap:10px;padding:8px 14px 8px 10px;border-radius:999px;background:linear-gradient(180deg,rgba(40,28,8,.94),rgba(18,12,4,.94));border:1px solid #e9b949;box-shadow:0 6px 24px rgba(0,0,0,.45),0 0 18px rgba(255,190,60,.25);color:#fff4d6;font:600 14px/1.2 system-ui,sans-serif;animation:xp-in .35s cubic-bezier(.2,1.4,.4,1) both}
.xp-toast.out{animation:xp-out .4s ease both}
.xp-toast b{font-size:18px;color:#ffd257;text-shadow:0 0 10px rgba(255,200,80,.6)}
.xp-toast .xp-gem{width:22px;height:22px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff6c8,#ffb703 55%,#a35d00);box-shadow:0 0 10px rgba(255,190,60,.8);display:grid;place-items:center;font-size:10px;color:#3a2200;font-weight:800}
.xp-toast small{opacity:.8;font-weight:500}
.xp-toast.up{border-color:#7df0a8;box-shadow:0 6px 24px rgba(0,0,0,.45),0 0 22px rgba(90,230,150,.45)}
.xp-toast.up b{color:#8dffb5}
@keyframes xp-in{from{opacity:0;transform:translateY(-14px) scale(.85)}to{opacity:1;transform:none}}
@keyframes xp-out{to{opacity:0;transform:translateY(-10px)}}
@media (prefers-reduced-motion:reduce){.xp-toast,.xp-toast.out{animation:none}}`;
  let box = null;
  function host() {
    if (box && box.isConnected) return box;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.append(style);
    box = document.createElement('div');
    box.className = 'xp-toasts';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    document.body.append(box);
    return box;
  }
  function toast(cls, big, small) {
    const el = document.createElement('div');
    el.className = 'xp-toast' + (cls ? ' ' + cls : '');
    const gem = document.createElement('span');
    gem.className = 'xp-gem';
    gem.textContent = 'XP';
    const b = document.createElement('b');
    b.textContent = big;
    const s = document.createElement('small');
    s.textContent = small;
    el.append(gem, b, s);
    host().append(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, 2600);
  }
  /** grant: { xp, label, level, levelUp, reduced } — sunucunun xp.grant() çıktısı. */
  function show(grant) {
    if (!grant || !(grant.xp > 0)) return;
    window.dispatchEvent(new CustomEvent('oyun:xp', { detail: grant }));
    toast('', '+' + grant.xp + ' XP', grant.label + (grant.reduced ? ' · azalan getiri' : ''));
    if (grant.levelUp) setTimeout(() => toast('up', 'Seviye ' + grant.level + '!', grant.hero?.title || 'Seviye atladın'), 500);
  }
  window.OyunXP = { show };
})();
