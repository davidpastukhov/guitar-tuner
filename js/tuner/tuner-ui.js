// Екран тюнера: нота, центи, частота, стан, режим і кнопки струн.

import { TUNING } from '../config.js';
import { formatCents, parseNote } from './notes.js';

const ERROR_TEXT = {
  NotAllowedError: 'Немає доступу до мікрофона. Дозволь його в налаштуваннях сайту.',
  NotFoundError: 'Мікрофон не знайдено',
  NotReadableError: 'Мікрофон зайнятий іншою програмою',
  SecurityError: 'Потрібен HTTPS або localhost',
};

const EMPTY = '—';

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

export function createTunerUi({ onMicRequest, onModeChange, onStringSelect, onSettingsOpen }) {
  const reading = document.getElementById('reading');
  const noteName = document.getElementById('note-name');
  const noteOctave = document.getElementById('note-octave');
  const cents = document.getElementById('cents');
  const frequency = document.getElementById('frequency');
  const status = document.getElementById('status');
  const micButton = document.getElementById('mic-button');
  const strings = document.getElementById('strings');
  const modeButtons = [...document.querySelectorAll('[data-mode]')];

  let notes = [];
  let stringButtons = [];
  let selectedIndex = null; // вибрана вручну струна; null — режим «Авто»
  let message = '';
  let needsButton = false;
  let color = ''; // колір відхилення; порожній — звичайний колір тексту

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

  function render(index, centsText, frequencyText) {
    const note = notes[index];
    setText(noteName, note ? note.letter + note.accidental : EMPTY);
    setText(noteOctave, note ? String(note.octave) : '');
    setText(cents, centsText);
    setText(frequency, frequencyText);
    setText(status, message);
    if (reading.style.getPropertyValue('--deviation') !== color) {
      reading.style.setProperty('--deviation', color);
    }
    if (micButton.hidden === needsButton) micButton.hidden = !needsButton;
    stringButtons.forEach((button, i) => setPressed(button, i === index));
  }

  function renderIdle(newMessage, newNeedsButton = false) {
    message = newMessage;
    needsButton = newNeedsButton;
    color = '';
    render(selectedIndex, EMPTY, EMPTY);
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
    button.setAttribute('aria-label', `Струна ${number}, ${name}`);
    button.append(noteLabel, numberLabel);
    button.addEventListener('click', () => onStringSelect(index));
    return button;
  }

  return {
    /** Назви нот поточного строю, від 6-ї струни до 1-ї. */
    setStrings(names) {
      notes = names.map(parseNote);
      stringButtons = names.map(createStringButton);
      strings.replaceChildren(...stringButtons);
      renderIdle(message, needsButton);
    },

    /** selected — індекс вибраної струни в режимі 'manual'. */
    setMode(mode, selected) {
      selectedIndex = mode === 'manual' ? selected : null;
      for (const button of modeButtons) setPressed(button, button.dataset.mode === mode);
      renderIdle(message, needsButton);
    },

    /** Ховає велике число центів, якщо його вже показує візуалізація. */
    setCentsVisible(visible) {
      cents.parentElement.hidden = !visible;
      // Пояснення про центи має бути доступне і без великого числа.
      centsHint.hidden = visible;
    },

    /** pitch — { index, cents, frequency, color, isFar, isReady }. */
    showPitch(pitch) {
      message = hintFor(pitch);
      needsButton = false;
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
    showMicOff: () => renderIdle('Мікрофон вимкнено', true),
    showError: (error) => renderIdle(ERROR_TEXT[error.name] ?? 'Не вдалося ввімкнути мікрофон', true),
  };
}
