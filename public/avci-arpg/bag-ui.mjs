// Kalıcı çanta ve koşu sonu ganimeti. Sunucu yetkilidir: eşyayı sunucu atar, sayfa yalnızca gösterir
// ve kuşan/sat isteği gönderir. Giriş yoksa koşu oynanır ama ganimet saklanmaz.
import { gearArt, rarityLabel } from './forge-ui.mjs';

const SLOT_NAME = { weapon: 'Silah', armor: 'Zırh', charm: 'Tılsım' };
const STAT_NAME = { damage: 'Hasar', reach: 'Menzil', health: 'Can', defense: 'Savunma', spirit: 'Ruh', radius: 'Alan' };
// Yeni temel eşyalar atlasta kendi resmine sahip olana kadar aynı yuvadaki bir resmi kullanır.
const ART_FALLBACK = { bone: 'ember', hide: 'ward', ash: 'soul' };

export function statLine(totals) {
  return Object.entries(STAT_NAME)
    .filter(([k]) => Number(totals?.[k]) > 0)
    .map(([k, n]) => n + ' ' + (k === 'defense' ? '%' + Math.round(totals[k] * 100) : String(totals[k]).replace('.', ',')))
    .join(' · ') || 'Temel set';
}

export function endSummary(out) {
  if (!out) return '';
  if (out.dailyCap) return 'Bugünkü ganimet sınırına ulaştın. Yarın yeniden dene.';
  const n = out.drops?.length || 0, sold = out.autoSold?.length || 0;
  if (!n && !sold) return out.counted?.seconds < 20 ? 'Ganimet için en az 20 saniye dayan.' : 'Bu koşuda ganimet çıkmadı.';
  return (n ? n + ' eşya çantana eklendi' : '') + (n && sold ? ' · ' : '') + (sold ? 'Çanta dolu: ' + sold + ' eşya altına çevrildi' : '');
}

export function createBag({ $, token, toast }) {
  let runId = null, snap = null, busy = false;
  const api = async (method, path, body) => {
    const t = token(); if (!t) return null;
    const r = await fetch(path, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => null);
    if (!r.ok) throw Error(data?.error || 'İstek başarısız.');
    return data;
  };
  function art(node, item) {
    const pos = gearArt(ART_FALLBACK[item.base] || item.base);
    node.hidden = !pos; if (pos) node.style.backgroundPosition = (pos[0] * 50) + '% ' + (pos[1] * 100) + '%';
  }
  function card(item, actions) {
    const el = document.createElement('article');
    el.className = 'bag-item'; el.dataset.rarity = item.rarity; if (item.equipped) el.classList.add('equipped');
    const pic = document.createElement('div'); pic.className = 'gear-art'; art(pic, item);
    const body = document.createElement('div'); body.className = 'bag-body';
    const name = document.createElement('strong'); name.textContent = item.title; name.dataset.rarity = item.rarity;
    const meta = document.createElement('small'); meta.textContent = rarityLabel(item.rarity) + ' · ' + SLOT_NAME[item.slot] + ' · Sv ' + item.ilvl + (item.equipped ? ' · Kuşanıldı' : '');
    const detail = document.createElement('p'); detail.textContent = item.detail;
    body.append(name, meta, detail); el.append(pic, body);
    if (actions) {
      const row = document.createElement('div'); row.className = 'bag-actions';
      if (!item.equipped) {
        row.append(button('Kuşan', 'primary', () => act('/api/avci/kusan', { uid: item.uid }, item.title + ' kuşanıldı')));
        row.append(button(item.price + ' altına sat', 'secondary', () => act('/api/avci/sat', { uid: item.uid }, item.title + ' satıldı')));
      } else {
        row.append(button('Çıkar', 'secondary', () => act('/api/avci/kusan', { uid: null, slot: item.slot }, SLOT_NAME[item.slot] + ' yuvası boşaldı')));
      }
      el.append(row);
    }
    return el;
  }
  function button(text, cls, fn) {
    const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text;
    b.onclick = fn; return b;
  }
  async function act(path, body, ok) {
    if (busy) return; busy = true;
    try { snap = await api('POST', path, body); render(); toast(ok, 1300); }
    catch (e) { toast(e.message, 1800); }
    finally { busy = false; }
  }
  function render() {
    const list = $('#bagList'); list.replaceChildren();
    if (!token()) {
      $('#bagGold').textContent = ''; $('#bagStats').textContent = '';
      const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'Ganimetini saklamak için ana menüden giriş yap.';
      list.append(p); return;
    }
    if (!snap) { const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'Çanta yükleniyor…'; list.append(p); return; }
    $('#bagGold').textContent = snap.gold + ' altın · ' + snap.inventory.length + ' / ' + snap.capacity;
    $('#bagStats').textContent = 'Kalıcı set: ' + statLine(snap.totals);
    if (!snap.inventory.length) {
      const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'Çantan boş. Geceye gir; koşu sonunda ganimet buraya düşer.';
      list.append(p); return;
    }
    const order = { legendary: 0, epic: 1, rare: 2, normal: 3 };
    [...snap.inventory]
      .sort((a, b) => (b.equipped - a.equipped) || order[a.rarity] - order[b.rarity] || b.ilvl - a.ilvl)
      .forEach((it) => list.append(card(it, true)));
  }
  async function open() {
    $('#bag').hidden = false; render();
    try { snap = (await api('GET', '/api/avci/envanter')) || snap; } catch (e) { toast(e.message, 1800); }
    render(); $('#bagClose').focus();
  }
  function close() { $('#bag').hidden = true; }
  $('#bagClose').onclick = close;
  for (const b of document.querySelectorAll('[data-open-bag]')) b.onclick = open;
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#bag').hidden) { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, true);

  return {
    isOpen: () => !$('#bag').hidden,
    async start() {
      runId = null;
      try { runId = (await api('POST', '/api/avci/kosu/basla', { mode: 'forge' }))?.runId || null; } catch {}
    },
    async finish(result) {
      const box = $('#endLoot'); box.replaceChildren(); box.hidden = true;
      if (!token()) { box.hidden = false; const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'Giriş yaparsan koşu sonunda kalıcı ganimet kazanırsın.'; box.append(p); return null; }
      const id = runId; runId = null; if (!id) return null;
      let out = null;
      try { out = await api('POST', '/api/avci/kosu/bitir', { runId: id, seconds: Number(result?.seconds) || 0, kills: Number(result?.kills) || 0, success: result?.success === true }); }
      catch (e) { toast(e.message, 1800); return null; }
      snap = out; box.hidden = false;
      const head = document.createElement('p'); head.className = 'eyebrow'; head.textContent = 'Kalıcı ganimet';
      const sum = document.createElement('p'); sum.className = 'muted'; sum.textContent = endSummary(out);
      box.append(head, sum);
      for (const it of out.drops) box.append(card(it, false));
      return out;
    },
  };
}
