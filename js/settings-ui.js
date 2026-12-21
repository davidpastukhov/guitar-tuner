// Екран налаштувань: головні (тюнер і весь застосунок) або лише метронома.
// Завантажується при першому відкритті.

import { A4, METRONOME, REFERENCE_TONE } from './config.js';
import { THEMES } from './theme.js';
import { VISUALIZATIONS } from './tuner/visualizations/index.js';

const dialog = document.getElementById('settings');
const title = document.getElementById('settings-title');
const visualizationList = document.getElementById('visualization-list');
const a4Value = document.getElementById('a4-value');
const a4Down = document.getElementById('a4-down');
const a4Up = document.getElementById('a4-up');
const helpOpen = document.getElementById('help-open');
const calibrationOpen = document.getElementById('calibration-open');
const referenceTone = document.getElementById('reference-tone');
const referenceVolume = document.getElementById('reference-volume');
const vibration = document.getElementById('vibration');
const soundList = document.getElementById('sound-list');
const volume = document.getElementById('volume');
const boost = document.getElementById('boost');
const boostLevel = document.getElementById('boost-level');
const themeList = document.getElementById('theme-list');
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
 * Показує варіанти { id, name } як список із вибором одного.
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

/** Повертає функцію, що показує нове значення, встановлене не кнопками. */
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

  return (value) => {
    a4 = value;
    render();
  };
}

/** Повзунок гучності: onChange — під час руху, onCommit — коли його відпустили. */
function showVolume(slider, { min, max }, value, onChange, onCommit) {
  slider.min = min;
  slider.max = max;
  slider.value = value;
  slider.oninput = () => onChange(Number(slider.value));
  slider.onchange = onCommit;
}

// Вікно спільне, але показує лише розділи того екрана, з якого його відкрито.
function show(section, text) {
  title.textContent = text;
  for (const element of sections) element.hidden = element.dataset.section !== section;
  if (!dialog.open) dialog.showModal();
}

/** Головні налаштування. settings — поточні значення; on…Change викликаються одразу після кожної зміни.
 *  onCalibrationListen(onSound) — див. listen у tuner/calibration-ui.js.
 *  onHelpOpen() і onHelpClose() — довідку відкрито й закрито. */
export function openTunerSettings({
  settings, onThemeChange, onVisualizationChange, onFavoriteChange, onA4Change, onCalibrationListen,
  onReferenceToneChange, onReferenceVolumeChange, onReferenceVolumeCommit, onVibrationChange,
  onHelpOpen, onHelpClose,
}) {
  helpOpen.onclick = async () => {
    const { openHelp } = await import('./help/help-ui.js');
    await openHelp({ settings, onClose: onHelpClose });
    onHelpOpen();
  };
  showChoices(themeList, 'theme', THEMES, settings.theme, onThemeChange);
  showChoices(visualizationList, 'visualization', VISUALIZATIONS, settings.visualizationId, onVisualizationChange,
    { id: settings.favoriteVisualizationId, onChange: onFavoriteChange });
  const setA4 = showA4(settings.a4, onA4Change);
  calibrationOpen.onclick = async () => {
    const { openCalibration } = await import('./tuner/calibration-ui.js');
    openCalibration({
      listen: onCalibrationListen,
      onApply(a4) {
        setA4(a4);
        onA4Change(a4);
      },
    });
  };
  referenceTone.checked = settings.referenceTone;
  referenceVolume.disabled = !settings.referenceTone;
  referenceTone.onchange = () => {
    referenceVolume.disabled = !referenceTone.checked;
    onReferenceToneChange(referenceTone.checked);
  };
  showVolume(referenceVolume, REFERENCE_TONE.volume, settings.referenceVolume,
    onReferenceVolumeChange, onReferenceVolumeCommit);
  vibration.checked = settings.vibration;
  vibration.onchange = () => onVibrationChange(vibration.checked);
  show('tuner', 'Налаштування');
  // На iPhone вібрації немає, тож і перемикач зайвий.
  if (!navigator.vibrate) document.getElementById('signals').hidden = true;
}

/** sounds передає метроном, щоб тюнер не завантажував його файлів.
 *  onBoostChange(enabled) — підсилення ввімкнено чи вимкнено; onBoostLevel… — як у гучності. */
export function openMetronomeSettings({
  settings, sounds, onSoundChange, onVolumeChange, onVolumeCommit,
  onBoostChange, onBoostLevelChange, onBoostLevelCommit,
}) {
  showChoices(soundList, 'sound', sounds, settings.soundId, onSoundChange);
  showVolume(volume, METRONOME.volume, settings.volume, onVolumeChange, onVolumeCommit);
  boost.checked = settings.boost;
  boostLevel.disabled = !settings.boost;
  boost.onchange = () => {
    boostLevel.disabled = !boost.checked;
    onBoostChange(boost.checked);
  };
  showVolume(boostLevel, METRONOME.boost, settings.boostLevel, onBoostLevelChange, onBoostLevelCommit);
  show('metronome', 'Налаштування метронома');
}
