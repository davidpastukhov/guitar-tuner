// Збереження налаштувань у localStorage.

import { A4, METRONOME, REFERENCE_TONE } from './config.js';
import { THEMES } from './theme.js';
import { restoreChoice } from './tuner/tuning-choice.js';
import { VISUALIZATIONS } from './tuner/visualizations/index.js';

// Той самий ключ і поле theme читає скрипт у <head> index.html.
export const STORAGE_KEY = 'guitar-tuner-settings';

const DEFAULTS = {
  mode: 'auto',
  ...restoreChoice(null), // instrumentId і tuningIds
  visualizationId: 'wave',
  favoriteVisualizationId: 'wave', // null — улюбленої немає
  a4: A4.default,
  referenceTone: true,
  referenceVolume: REFERENCE_TONE.volume.default,
  vibration: true,
  bpm: METRONOME.bpm.default,
  meterId: '4/4',
  soundId: 'standard',
  volume: METRONOME.volume.default,
  boost: false,
  boostLevel: METRONOME.boost.default,
  theme: THEMES[0].id,
};

function isIntegerBetween(value, { min, max }) {
  return Number.isInteger(value) && value >= min && value <= max;
}

// Улюблена візуалізація відкривається при кожному запуску, хоч би яку вибрали минулого разу.
function applyFavorite(settings, saved) {
  // Налаштування з версії без улюбленої: лишаємо останню вибрану.
  if (saved && saved.favoriteVisualizationId === undefined) settings.favoriteVisualizationId = null;
  const id = settings.favoriteVisualizationId;
  if (id === null) return;
  const isKnown = VISUALIZATIONS.some((item) => item.id === id);
  settings.favoriteVisualizationId = isKnown ? id : DEFAULTS.favoriteVisualizationId;
  settings.visualizationId = settings.favoriteVisualizationId;
}

export function loadSettings() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch (error) {
    // Пошкоджені дані або недоступне сховище не мають зламати запуск.
    console.warn('Налаштування не прочитано', error);
  }
  // Режим діє лише до закриття застосунку: новий запуск завжди в «Авто».
  const settings = { ...DEFAULTS, ...saved, mode: DEFAULTS.mode, ...restoreChoice(saved) };
  delete settings.tuningId; // старий формат, уже перенесено в tuningIds
  applyFavorite(settings, saved);
  if (!isIntegerBetween(settings.a4, A4)) settings.a4 = DEFAULTS.a4;
  if (!isIntegerBetween(settings.bpm, METRONOME.bpm)) settings.bpm = DEFAULTS.bpm;
  if (!isIntegerBetween(settings.volume, METRONOME.volume)) settings.volume = DEFAULTS.volume;
  if (!isIntegerBetween(settings.boostLevel, METRONOME.boost)) settings.boostLevel = DEFAULTS.boostLevel;
  if (!isIntegerBetween(settings.referenceVolume, REFERENCE_TONE.volume)) {
    settings.referenceVolume = DEFAULTS.referenceVolume;
  }
  if (!THEMES.some(({ id }) => id === settings.theme)) settings.theme = DEFAULTS.theme;
  for (const name of ['referenceTone', 'vibration', 'boost']) {
    if (typeof settings[name] !== 'boolean') settings[name] = DEFAULTS[name];
  }
  return settings;
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (error) {
    console.warn('Налаштування не збережено', error);
  }
}
