'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const dialog = byId('expeditionDialog');
  const status = byId('expeditionStatus');
  const quests = byId('expeditionQuests');
  const bestiary = byId('expeditionBestiary');
  const gear = byId('expeditionGear');
  const creates = (tag, text, parent) => {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    parent?.append(element);
    return element;
  };

  function banner(item) {
    const badge = creates('span', item.title);
    badge.className = 'expedition-banner';
    badge.dataset.banner = item.id;
    badge.title = item.appearance;
    return badge;
  }

  function init(api, chooseBoss, updateProfile) {
    let requestId = 0;
    let saving = false;
    function render(data) {
      status.textContent = data.complete + '/' + data.chapters.length + ' bölüm tamamlandı';
      quests.replaceChildren();
      bestiary.replaceChildren();
      gear.replaceChildren();
      const focused = document.activeElement?.dataset.expeditionEquip;
      for (const chapter of data.chapters) {
        const entry = creates('li', '', quests);
        entry.dataset.state = chapter.status;
        creates('small', { complete: 'Tamamlandı', active: 'Sıradaki görev', locked: 'Kilitli' }[chapter.status], entry);
        creates('h4', chapter.chapter, entry);
        creates('p', chapter.story, entry);
        if (chapter.status === 'active') {
          const start = creates('button', chapter.boss + ' ile karşılaş', entry);
          start.className = 'gold';
          const playable = ['lobby', 'result'].includes(document.body.dataset.view);
          start.disabled = !playable;
          if (!playable) start.title = 'Lobiye dönerek karşılaşmayı seç.';
          start.onclick = () => {
            dialog.close();
            chooseBoss(chapter.id);
          };
        }

        const creature = creates('details', '', bestiary);
        creature.dataset.victories = chapter.victories;
        creates('summary', chapter.boss + ' · ' + (chapter.victories ? chapter.victories + ' zafer' : 'Zafer kaydı yok'), creature);
        creature.addEventListener('toggle', () => {
          if (!creature.open || creature.querySelector('img')) return;
          const art = creates('img', '', creature);
          art.alt = '';
          art.width = 600;
          art.height = 375;
          art.decoding = 'async';
          art.src = '/arena-6/boss' + (chapter.id === 'flame' ? '' : '-' + chapter.id) + '-small.webp';
          creates('p', chapter.rule, creature);
        });

        const item = creates('button', '', gear);
        item.className = 'ghost';
        item.dataset.expeditionEquip = chapter.id;
        item.disabled = chapter.status !== 'complete';
        const selected = data.equipped?.id === chapter.id;
        item.setAttribute('aria-pressed', String(selected));
        item.append(banner(chapter));
        creates('small', chapter.appearance + ' · ' + (item.disabled ? 'Kilitli' : selected ? 'Kuşanıldı' : 'Kuşan'), item);
        item.onclick = () => equip(selected ? null : chapter.id);
      }
      if (focused) [...gear.children].find(item => item.dataset.expeditionEquip === focused)?.focus({ preventScroll: true });
    }

    async function equip(id) {
      if (saving) return;
      saving = true;
      const request = ++requestId;
      gear.setAttribute('aria-busy', 'true');
      try {
        const data = await api('/api/expedition', { equipped: id });
        if (request !== requestId) return;
        updateProfile(data.equipped);
        if (dialog.open) render(data);
      } catch (error) {
        if (request === requestId) status.textContent = error.message;
      } finally {
        saving = false;
        gear.removeAttribute('aria-busy');
      }
    }

    document.addEventListener('click', async event => {
      if (!event.target.closest('[data-expedition-open]') || dialog.open) return;
      const request = ++requestId;
      quests.replaceChildren();
      bestiary.replaceChildren();
      gear.replaceChildren();
      status.textContent = 'Günlük yükleniyor…';
      dialog.showModal();
      byId('expeditionTitle').focus();
      try {
        const data = await api('/api/expedition');
        if (request === requestId && dialog.open) render(data);
      } catch (error) {
        if (request === requestId) status.textContent = error.message;
      }
    });
  }

  window.ArenaExpedition = { init, banner };
})();
