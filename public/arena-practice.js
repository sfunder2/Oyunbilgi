'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const dialog = byId('practiceDialog');
  const intro = byId('practiceIntro');
  const round = byId('practiceRound');
  const start = byId('practiceStart');
  const retry = byId('practiceRetry');
  const clock = byId('practiceClock');
  const seconds = byId('practiceSeconds');
  const status = byId('practiceResult');
  const answers = [...round.querySelectorAll('[data-practice-choice]')];
  const fifty = byId('practiceFifty');
  const time = byId('practiceTime');
  const skip = byId('practiceSkip');
  const correctAnswer = answers[1];
  const duration = 15000;
  let timer = null;
  let endsAt = 0;

  function renderClock(ms) {
    clock.value = ms / 1000;
    const label = Math.ceil(ms / 1000) + ' sn';
    if (seconds.textContent !== label) seconds.textContent = label;
  }

  function finish(answer, message) {
    clearInterval(timer);
    timer = null;
    const hadFocus = round.contains(document.activeElement);
    for (const control of [...answers, fifty, time, skip]) control.disabled = true;
    correctAnswer.classList.add('is-correct');
    if (answer && answer !== correctAnswer) answer.classList.add('is-incorrect');
    status.textContent = message;
    retry.classList.remove('hidden');
    if (hadFocus) retry.focus({ preventScroll: true });
  }

  function tick() {
    if (timer === null) return false;
    const remaining = Math.max(0, endsAt - performance.now());
    renderClock(remaining);
    if (!remaining) {
      finish(null, 'Süre doldu. Doğru cevap Luigi.');
      return false;
    }
    return true;
  }

  function begin() {
    clearInterval(timer);
    for (const button of answers) {
      button.disabled = false;
      button.hidden = false;
      button.classList.remove('is-correct', 'is-incorrect');
    }
    for (const control of [fifty, time, skip]) control.disabled = false;
    intro.hidden = true;
    start.hidden = true;
    retry.classList.add('hidden');
    round.classList.remove('hidden');
    status.textContent = '';
    clock.max = duration / 1000;
    endsAt = performance.now() + duration;
    renderClock(duration);
    timer = setInterval(tick, 125);
    byId('practiceQuestion').focus({ preventScroll: true });
  }

  byId('practiceOpen').addEventListener('click', () => {
    intro.hidden = false;
    start.hidden = false;
    round.classList.add('hidden');
    dialog.showModal();
    start.focus();
  });
  byId('practiceClose').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    clearInterval(timer);
    timer = null;
  });
  start.addEventListener('click', begin);
  retry.addEventListener('click', begin);
  for (const button of answers) button.addEventListener('click', () => {
    if (!tick()) return;
    finish(button, button === correctAnswer ? 'Doğru! Mario’nun kardeşi Luigi.' : 'Doğru cevap Luigi.');
  });
  fifty.addEventListener('click', () => {
    if (!tick()) return;
    answers.filter(button => button !== correctAnswer).slice(0, 2).forEach(button => { button.hidden = true; });
    fifty.disabled = true;
    answers.find(button => !button.hidden).focus({ preventScroll: true });
    status.textContent = 'İki yanlış seçenek elendi.';
  });
  time.addEventListener('click', () => {
    if (!tick()) return;
    endsAt += 5000;
    clock.max += 5;
    time.disabled = true;
    answers.find(button => !button.hidden).focus({ preventScroll: true });
    tick();
    status.textContent = 'Süreye 5 saniye eklendi.';
  });
  skip.addEventListener('click', () => {
    if (tick()) finish(null, 'Soruyu pas geçtin. Doğru cevap Luigi.');
  });
  dialog.addEventListener('keydown', event => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || !/^[1-4]$/.test(event.key)) return;
    const answer = answers[Number(event.key) - 1];
    if (timer !== null && !answer.disabled && !answer.hidden) {
      event.preventDefault();
      answer.click();
    }
  });
})();
