// Екран тюнера: нота, центи, частота, стан, режим і кнопки струн.

import { A4, TUNING } from '../config.js';
import { formatCents, parseNote } from './notes.js';

const ERROR_TEXT = {
  NotAllowedError: 'Немає доступу до мікрофона. Дозволь його в налаштуваннях сайту.',
  NotFoundError: 'Мікрофон не знайдено',
  NotReadableError: 'Мікрофон зайнятий іншою програмою',
  SecurityError: 'Потрібен HTTPS або localhost',
};

const ENABLE_TEXT = 'Увімкнути мікрофон';

const formatter = new Intl.NumberFormat('uk-UA', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  useGrouping: false,
});

function hintFor({ cents, isFar, isReady }) {
  if (isFar) return 'Схоже, це інша струна';
  if (isReady) return 'Готово';
  if (Math.abs(cents) <= TUNING.inTuneCents) return '';
  return cents < 0 ? '↑ Вище' : '↓ Нижче';
}

export function createTunerUi({
  onMicRequest, onModeChange, onStringSelect, onSettingsOpen, onTuningOpen,
}) {
  const reading = document.getElementById('reading');
  const noteName = document.getElementById('note-name');
  const noteOctave = document.getElementById('note-octave');
  const cents = document.getElementById('cents');
  const frequency = document.getElementById('frequency');
  const status = document.getElementById('status');
  const micButton = document.getElementById('mic-button');
  const strings = document.getElementById('strings');
  const tuningButton = document.getElementById('tuning-button');
  const a4Badge = document.getElementById('a4-badge');
  const modeButtons = [...document.querySelectorAll('[data-mode]')];

  let notes = [];
  let stringButtons = [];
  let selectedIndex = null; // вибрана вручну струна; null — режим «Авто»
  let message = '';
  let needsButton = false;
  let color = ''; // колір відхилення; порожній — звичайний колір тексту

  let reference = null; // еталонний тон, що звучить: { index, frequency }
  let isIdle = true; // немає звуку: значень не показуємо
  let hasCents = true; // велике число центів; false, якщо центи показує візуалізація

  const centsHint = document.getElementById('cents-hint');
  const centsInfo = document.getElementById('cents-info');

  for (const button of document.querySelectorAll('[data-cents-info]')) {
    button.addEventListener('click', () => centsInfo.showModal());
  }
  centsInfo.addEventListener('click', (event) => {
    // Дотик до кнопки або повз вікно: тоді ціллю є саме тло dialog.
    if (event.target === centsInfo || event.target.closest('[data-close]')) centsInfo.close();
  });
  micButton.addEventListener('click', onMicRequest);
  document.getElementById('settings-button').addEventListener('click', onSettingsOpen);
  tuningButton.addEventListener('click', onTuningOpen);
  for (const button of modeButtons) {
    button.addEventListener('click', () => onModeChange(button.dataset.mode));
  }

  // Не чіпаємо DOM без потреби: цей код викликається щокадру.
  function setText(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  function setPressed(element, pressed) {
    const value = String(pressed);
    if (element.getAttribute('aria-pressed') !== value) element.setAttribute('aria-pressed', value);
  }

  function setClass(element, name, enabled) {
    if (element.classList.contains(name) !== enabled) element.classList.toggle(name, enabled);
  }

  function setValues(index, centsText, frequencyText, statusText) {
    const note = notes[index];
    setText(noteName, note ? note.letter + note.accidental : '');
    setText(noteOctave, note ? String(note.octave) : '');
    setText(cents, centsText);
    setText(frequency, frequencyText);
    setText(status, statusText);
    stringButtons.forEach((button, i) => setPressed(button, i === index));
  }

  function render(index, centsText, frequencyText) {
    // Еталон лише перекриває звичайний показ: стан мікрофона під ним зберігається.
    if (reference) {
      const { letter, accidental, octave } = notes[reference.index];
      setValues(reference.index, '', formatter.format(reference.frequency),
        `Еталон: ${letter}${accidental}${octave}`);
    } else {
      setValues(index, centsText, frequencyText, message);
    }
    setClass(reading, 'is-idle', isIdle && !reference);
    setClass(reading, 'needs-mic', needsButton);
    // Напис над кнопкою мікрофона має власні відступи.
    setClass(reading, 'is-lowered', isIdle && hasCents && !needsButton);
    if (reading.style.getPropertyValue('--deviation') !== color) {
      reading.style.setProperty('--deviation', color);
    }
    if (micButton.hidden === needsButton) micButton.hidden = !needsButton;
  }

  // buttonText — напис на кнопці, якщо потрібен дотик.
  function renderIdle(newMessage, buttonText = '') {
    message = newMessage;
    needsButton = buttonText !== '';
    if (needsButton) setText(micButton, buttonText);
    color = '';
    isIdle = true;
    render(selectedIndex, '', '');
  }

  // Те саме повідомлення після зміни строю, режиму чи візуалізації.
  function refreshIdle() {
    renderIdle(message, needsButton ? micButton.textContent : '');
  }

  function createStringButton(name, index) {
    const { letter, accidental, octave } = notes[index];
    const number = notes.length - index;

    const octaveLabel = document.createElement('sub');
    octaveLabel.textContent = octave;
    const noteLabel = document.createElement('span');
    noteLabel.append(letter + accidental, octaveLabel);
    const numberLabel = document.createElement('span');
    numberLabel.className = 'string-number';
    numberLabel.textContent = number;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'string';
    button.dataset.swipe = '';
    button.setAttribute('aria-label', `Струна ${number}, ${name}`);
    button.append(noteLabel, numberLabel);
    button.addEventListener('click', () => onStringSelect(index));
    return button;
  }

  return {
    /** title — інструмент і стрій; names — ноти струн, верхня на грифі — перша. */
    setTuning(title, names) {
      tuningButton.textContent = title;
      tuningButton.setAttribute('aria-label', `Стрій: ${title}. Змінити`);
      notes = names.map(parseNote);
      stringButtons = names.map(createStringButton);
      strings.replaceChildren(...stringButtons);
      refreshIdle();
    },

    /** Нагадування, що тюнер налаштований не на звичайні 440 Гц. */
    setA4(a4) {
      a4Badge.hidden = a4 === A4.default;
      a4Badge.textContent = `A4 = ${a4}`;
    },

    /** selected — індекс вибраної струни в режимі 'manual'. */
    setMode(mode, selected) {
      selectedIndex = mode === 'manual' ? selected : null;
      for (const button of modeButtons) setPressed(button, button.dataset.mode === mode);
      refreshIdle();
    },

    /** Звучить еталон струни: { index, frequency }. null — відзвучав. */
    setReference(value) {
      reference = value;
      refreshIdle();
    },

    /** Ховає велике число центів, якщо його вже показує візуалізація. */
    setCentsVisible(visible) {
      hasCents = visible;
      cents.parentElement.hidden = !visible;
      // Пояснення про центи має бути доступне і без великого числа.
      centsHint.hidden = visible;
      if (isIdle) refreshIdle();
    },

    /** pitch — { index, cents, frequency, color, isFar, isReady }. */
    showPitch(pitch) {
      message = hintFor(pitch);
      needsButton = false;
      isIdle = false;
      color = pitch.color;
      render(pitch.index, formatCents(pitch.cents), formatter.format(pitch.frequency));
    },

    /** Позначка «✓» на кнопці струни. Зникає зі зміною строю. */
    markReady(index) {
      const button = stringButtons[index];
      if (button.classList.contains('is-ready')) return;
      button.classList.add('is-ready');
      button.setAttribute('aria-label', `${button.getAttribute('aria-label')}, готово`);
    },

    showSilence: () => renderIdle('Зіграй струну'),
    showWaiting: () => renderIdle('Дозволь доступ до мікрофона'),
    showMicOff: () => renderIdle('Мікрофон вимкнено', ENABLE_TEXT),
    /** Браузер (насамперед на iPhone) вмикає звук лише після дотику. */
    showTapToStart: () => renderIdle('Усе готово', 'Почати'),
    showError: (error) => renderIdle(ERROR_TEXT[error.name] ?? 'Не вдалося ввімкнути мікрофон', ENABLE_TEXT),
  };
}
