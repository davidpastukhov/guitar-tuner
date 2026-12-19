// Збереження налаштувань у localStorage.

import { A4, METRONOME } from './config.js';

export const STORAGE_KEY = 'guitar-tuner-settings';

const DEFAULTS = {
  mode: 'auto',
  tuningId: 'standard',
  visualizationId: 'wave',
  a4: A4.default,
  vibration: true,
  bpm: METRONOME.bpm.default,
  meterId: '4/4',
  soundId: 'standard',
  volume: METRONOME.volume.default,
};
const MODES = ['auto', 'manual'];

function isIntegerBetween(value, { min, max }) {
  return Number.isInteger(value) && value >= min && value <= max;
}

export function loadSettings() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch (error) {
    // Пошкоджені дані або недоступне сховище не мають зламати запуск.
    console.warn('Налаштування не прочитано', error);
  }
  const settings = { ...DEFAULTS, ...saved };
  if (!MODES.includes(settings.mode)) settings.mode = DEFAULTS.mode;
  if (!isIntegerBetween(settings.a4, A4)) settings.a4 = DEFAULTS.a4;
  if (!isIntegerBetween(settings.bpm, METRONOME.bpm)) settings.bpm = DEFAULTS.bpm;
  if (!isIntegerBetween(settings.volume, METRONOME.volume)) settings.volume = DEFAULTS.volume;
  if (typeof settings.vibration !== 'boolean') settings.vibration = DEFAULTS.vibration;
  return settings;
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (error) {
    console.warn('Налаштування не збережено', error);
  }
}
