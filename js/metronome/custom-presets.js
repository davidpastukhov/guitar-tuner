// Власні пресети користувача в localStorage.

import { METRONOME } from '../config.js';
import { METERS } from './meters.js';

export const CUSTOM_PRESETS_KEY = 'guitar-tuner-presets';

function isValid(preset) {
  const { min, max } = METRONOME.bpm;
  return typeof preset?.title === 'string' && preset.title.trim() !== ''
    && Number.isInteger(preset.bpm) && preset.bpm >= min && preset.bpm <= max
    && METERS.some(({ id }) => id === preset.meterId);
}

/** Пошкоджені записи пропускає, решту зберігає. */
export function loadCustomPresets() {
  try {
    const saved = JSON.parse(localStorage.getItem(CUSTOM_PRESETS_KEY));
    return Array.isArray(saved) ? saved.filter(isValid) : [];
  } catch (error) {
    console.warn('Власні пресети не прочитано', error);
    return [];
  }
}

/** Повертає false, якщо зберегти не вдалося. */
export function saveCustomPresets(presets) {
  try {
    localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(presets));
    return true;
  } catch (error) {
    console.warn('Власні пресети не збережено', error);
    return false;
  }
}
