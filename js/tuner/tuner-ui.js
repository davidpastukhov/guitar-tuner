// Екран тюнера: нота, центи, частота, стан, режим і кнопки струн.

import { parseNote } from './notes.js';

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

function formatCents(cents) {
  const rounded = Math.round(cents);
  if (rounded === 0) return '0';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)}`;
}

export function createTunerUi({ onMicRequest, onModeChange, onStringSelect, onSettingsOpen }) {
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
    if (micButton.hidden === needsButton) micButton.hidden = !needsButton;
    stringButtons.forEach((button, i) => setPressed(button, i === index));
  }

  function renderIdle(newMessage, newNeedsButton = false) {
    message = newMessage;
    needsButton = newNeedsButton;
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

    showPitch({ index, cents: deviation, frequency: hertz, isFar }) {
      message = isFar ? 'Схоже, це інша струна' : '';
      needsButton = false;
      render(index, formatCents(deviation), formatter.format(hertz));
    },

    showSilence: () => renderIdle('Зіграй струну'),
    showWaiting: () => renderIdle('Дозволь доступ до мікрофона'),
    showMicOff: () => renderIdle('Мікрофон вимкнено', true),
    showError: (error) => renderIdle(ERROR_TEXT[error.name] ?? 'Не вдалося ввімкнути мікрофон', true),
  };
}
