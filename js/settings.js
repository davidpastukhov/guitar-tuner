// Збереження налаштувань у localStorage.

import { A4 } from './config.js';

export const STORAGE_KEY = 'guitar-tuner-settings';

const DEFAULTS = {
  mode: 'auto',
  tuningId: 'standard',
  visualizationId: 'wave',
  a4: A4.default,
  vibration: true,
};
const MODES = ['auto', 'manual'];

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
  if (!Number.isInteger(settings.a4) || settings.a4 < A4.min || settings.a4 > A4.max) {
    settings.a4 = DEFAULTS.a4;
  }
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
