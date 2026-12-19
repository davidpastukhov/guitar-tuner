// Пісні користувача в localStorage: власні пресети та правки вбудованих.

import { METRONOME } from '../config.js';
import { METERS } from './meters.js';
import { PRESETS } from './presets.js';

export const CUSTOM_PRESETS_KEY = 'guitar-tuner-presets';
export const PRESET_EDITS_KEY = 'guitar-tuner-preset-edits';

function isValid(preset) {
  const { min, max } = METRONOME.bpm;
  return typeof preset?.title === 'string' && preset.title.trim() !== ''
    && ['string', 'undefined'].includes(typeof preset.artist)
    && Number.isInteger(preset.bpm) && preset.bpm >= min && preset.bpm <= max
    && METERS.some(({ id }) => id === preset.meterId);
}

function load(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch (error) {
    console.warn('Пісні не прочитано', error);
    return null;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn('Пісні не збережено', error);
    return false;
  }
}

/** Пошкоджені записи пропускає, решту повертає. */
export function loadCustomPresets() {
  const saved = load(CUSTOM_PRESETS_KEY);
  return Array.isArray(saved) ? saved.filter(isValid) : [];
}

/** Повертає false, якщо зберегти не вдалося. */
export function saveCustomPresets(presets) {
  return save(CUSTOM_PRESETS_KEY, presets);
}

/** Правки вбудованих пресетів: { [id]: { title, artist, bpm, meterId } }. */
export function loadPresetEdits() {
  const saved = load(PRESET_EDITS_KEY);
  const edits = {};
  for (const { id } of PRESETS) {
    if (isValid(saved?.[id])) edits[id] = saved[id];
  }
  return edits;
}

/** Повертає false, якщо зберегти не вдалося. */
export function savePresetEdits(edits) {
  return save(PRESET_EDITS_KEY, edits);
}
