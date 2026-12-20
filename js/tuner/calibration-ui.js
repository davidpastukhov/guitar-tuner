// Вікно «Підлаштуватися під інший інструмент». Завантажується при першому відкритті.

import { A4, CALIBRATION } from '../config.js';
import { setUpClosing } from '../info.js';
import { createCalibration } from './calibration.js';
import { formatCents } from './notes.js';

const dialog = document.getElementById('calibration');
const text = document.getElementById('calibration-text');
const notes = document.getElementById('calibration-notes');
const status = document.getElementById('calibration-status');
const apply = document.getElementById('calibration-apply');
const retry = document.getElementById('calibration-retry');

const INTRO = 'Зіграй кілька нот на іншому інструменті, по одній. Кожну тримай близько секунди.';

function describe({ status: kind, a4, cents }) {
  const measured = `A4\u00a0=\u00a0${a4}\u00a0Гц (${formatCents(cents)}\u00a0центів)`;
  if (kind === 'done') return `Інструмент налаштований на ${measured}.`;
  if (kind === 'outside') {
    return `Інструмент налаштований приблизно на ${measured}. Це поза межами ${A4.min}–${A4.max} Гц, тому підлаштуватися не вийде.`;
  }
  return 'Ноти надто різні. Перевір, чи інструмент настроєний, і грай по одній ноті.';
}

/**
 * listen(onSound) — тюнер віддає звук мікрофона сюди: { frequency, isSettling, level, growth, time } або null,
 * якщо мікрофон недоступний; listen(null) — знову слухає сам. onApply(a4) — «Застосувати».
 */
export function openCalibration({ listen, onApply }) {
  let calibration = null;

  function setText(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  function renderNotes({ count, missing }) {
    if (notes.childElementCount !== count + missing) {
      notes.replaceChildren(...Array.from({ length: count + missing }, () => document.createElement('span')));
    }
    [...notes.children].forEach((dot, i) => dot.classList.toggle('is-active', i < count));
  }

  function render() {
    const { result, progress, isHearing } = calibration;
    renderNotes(progress);
    notes.hidden = Boolean(result);
    status.hidden = Boolean(result);
    apply.hidden = result?.status !== 'done';
    retry.hidden = !result || result.status === 'done';
    if (result) setText(text, describe(result));
    else if (isHearing) setText(status, 'Чую, тримай…');
    else setText(status, progress.count ? 'Є! Грай наступну' : 'Слухаю…');
  }

  function start() {
    calibration = createCalibration(CALIBRATION, A4);
    setText(text, INTRO);
    render();
    listen((sound) => {
      if (!sound) {
        setText(status, 'Немає доступу до мікрофона');
        return;
      }
      if (calibration.result) return;
      calibration.push(sound);
      render();
    });
  }

  // Властивості, а не addEventListener: вікно відкривають багато разів.
  apply.onclick = () => {
    onApply(calibration.result.a4);
    dialog.close();
  };
  retry.onclick = start;
  setUpClosing(dialog);
  dialog.onclose = () => listen(null); // і після жесту «Назад»
  dialog.showModal();
  start();
}
