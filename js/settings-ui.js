// Екран налаштувань. Завантажується при першому натисканні шестерні.

import { A4, METRONOME } from './config.js';
import { TUNINGS } from './tuner/tunings.js';
import { VISUALIZATIONS } from './tuner/visualizations/index.js';

const dialog = document.getElementById('settings');
const visualizationList = document.getElementById('visualization-list');
const tuningList = document.getElementById('tuning-list');
const a4Value = document.getElementById('a4-value');
const a4Down = document.getElementById('a4-down');
const a4Up = document.getElementById('a4-up');
const vibration = document.getElementById('vibration');
const soundList = document.getElementById('sound-list');
const volume = document.getElementById('volume');
const sections = [...dialog.querySelectorAll('[data-section]')];

document.getElementById('settings-close').addEventListener('click', () => dialog.close());

/**
 * Кнопки-зірочки: улюбленим може бути лише один варіант або жоден.
 * Повертає функцію, що створює зірочку для варіанта.
 */
function createStars({ id, onChange }) {
  let favoriteId = id;
  const stars = new Map();

  function render() {
    for (const [itemId, star] of stars) star.setAttribute('aria-pressed', String(itemId === favoriteId));
  }

  return (item) => {
    const star = document.createElement('button');
    star.type = 'button';
    star.className = 'icon-button star';
    star.innerHTML = '<svg width="26" height="26" aria-hidden="true"><use href="#star"/></svg>';
    star.setAttribute('aria-label', `Улюблена: ${item.name}`);
    star.addEventListener('click', () => {
      favoriteId = favoriteId === item.id ? null : item.id;
      render();
      onChange(favoriteId);
    });
    stars.set(item.id, star);
    render();
    return star;
  };
}

/**
 * Показує варіанти { id, name, notes? } як список із вибором одного.
 * favorite — { id, onChange }, якщо біля варіантів потрібні зірочки.
 */
function showChoices(list, group, items, selectedId, onChange, favorite = null) {
  const createStar = favorite && createStars(favorite);
  list.replaceChildren(...items.map((item) => {
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = group;
    input.checked = item.id === selectedId;
    input.addEventListener('change', () => onChange(item.id));

    const text = document.createElement('span');
    text.textContent = item.name;
    if (item.notes) {
      const notes = document.createElement('span');
      notes.className = 'option-notes';
      notes.textContent = item.notes.join(' ');
      text.append(notes);
    }

    const label = document.createElement('label');
    label.className = 'option';
    label.append(input, text);
    if (!createStar) return label;

    const row = document.createElement('div');
    row.className = 'option-row';
    row.append(label, createStar(item));
    return row;
  }));
}

function showA4(initial, onChange) {
  let a4 = initial;

  function render() {
    a4Value.textContent = `${a4} Гц`;
    a4Down.disabled = a4 <= A4.min;
    a4Up.disabled = a4 >= A4.max;
  }

  function step(delta) {
    a4 = Math.max(A4.min, Math.min(A4.max, a4 + delta));
    render();
    onChange(a4);
  }

  // Властивості, а не addEventListener: екран відкривають багато разів.
  a4Down.onclick = () => step(-A4.step);
  a4Up.onclick = () => step(A4.step);
  render();
}

// Екран спільний, але показує лише розділи поточної вкладки.
function show(section) {
  for (const element of sections) element.hidden = element.dataset.section !== section;
  if (!dialog.open) dialog.showModal();
}

/** settings — поточні значення; on…Change викликаються одразу після кожної зміни. */
export function openTunerSettings({
  settings, onVisualizationChange, onFavoriteChange, onTuningChange, onA4Change, onVibrationChange,
}) {
  showChoices(visualizationList, 'visualization', VISUALIZATIONS, settings.visualizationId, onVisualizationChange,
    { id: settings.favoriteVisualizationId, onChange: onFavoriteChange });
  showChoices(tuningList, 'tuning', TUNINGS, settings.tuningId, onTuningChange);
  showA4(settings.a4, onA4Change);
  vibration.checked = settings.vibration;
  vibration.onchange = () => onVibrationChange(vibration.checked);
  show('tuner');
  // На iPhone вібрації немає, тож і перемикач зайвий.
  if (!navigator.vibrate) document.getElementById('signals').hidden = true;
}

/** sounds передає метроном, щоб тюнер не завантажував його файлів. */
export function openMetronomeSettings({
  settings, sounds, onSoundChange, onVolumeChange, onVolumeCommit,
}) {
  showChoices(soundList, 'sound', sounds, settings.soundId, onSoundChange);
  volume.min = METRONOME.volume.min;
  volume.max = METRONOME.volume.max;
  volume.value = settings.volume;
  volume.oninput = () => onVolumeChange(Number(volume.value));
  volume.onchange = onVolumeCommit;
  show('metronome');
}
