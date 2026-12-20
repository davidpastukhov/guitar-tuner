// Пісні користувача в localStorage: власні пресети, правки вбудованих і порядок у списку.

import { METRONOME } from '../config.js';
import { METERS } from './meters.js';
import { PRESETS } from './presets.js';

export const CUSTOM_PRESETS_KEY = 'guitar-tuner-presets';
export const PRESET_EDITS_KEY = 'guitar-tuner-preset-edits';
export const PRESET_ORDER_KEY = 'guitar-tuner-preset-order';
export const OLD_FAVORITES_KEY = 'guitar-tuner-preset-favorites'; // зірочки до версії з перетягуванням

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

/** Новий id власної пісні: не змінюється, хоч би як її редагували. */
export function createPresetId() {
  return crypto.randomUUID();
}

/** Пошкоджені записи пропускає, решту повертає. */
export function loadCustomPresets() {
  const saved = load(CUSTOM_PRESETS_KEY);
  if (!Array.isArray(saved)) return [];
  const presets = saved.filter(isValid);
  if (presets.every(({ id }) => typeof id === 'string')) return presets;
  // Пісні з версії без id: даємо його раз і назавжди.
  const withIds = presets.map((preset) => (
    typeof preset.id === 'string' ? preset : { ...preset, id: createPresetId() }
  ));
  saveCustomPresets(withIds);
  return withIds;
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

const onlyIds = (value) => (Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []);

/** Пресети в порядку ids: зайві id пропускає, пісні без місця в порядку ставить у кінець. */
export function orderPresets(ids, presets) {
  const known = new Map(presets.map((preset) => [preset.id, preset]));
  const placed = [...new Set(ids)].filter((id) => known.has(id));
  return [...placed, ...[...known.keys()].filter((id) => !placed.includes(id))].map((id) => known.get(id));
}

/**
 * Збережений порядок — масив id. Якщо його ще немає, бере порядок presets, а пісні, що мали
 * зірочку, ставить на початок.
 */
export function loadPresetOrder(presets) {
  const saved = load(PRESET_ORDER_KEY);
  if (Array.isArray(saved)) return onlyIds(saved);
  const favorites = onlyIds(load(OLD_FAVORITES_KEY));
  const ids = presets.map(({ id }) => id);
  const order = [...ids.filter((id) => favorites.includes(id)), ...ids.filter((id) => !favorites.includes(id))];
  if (savePresetOrder(order)) localStorage.removeItem(OLD_FAVORITES_KEY);
  return order;
}

/** Повертає false, якщо зберегти не вдалося. */
export function savePresetOrder(ids) {
  return save(PRESET_ORDER_KEY, ids);
}
