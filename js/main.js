// Точка входу: одразу запускає тюнер і перемикає вкладки.

import { loadSettings, saveSettings } from './settings.js';
import { setUpSwipe } from './swipe.js';
import { createTabs } from './tabs.js';
import { createTheme } from './theme.js';
import { createTuner } from './tuner/tuner.js';

const START_TAB = 'tuner'; // застосунок завжди відкривається на тюнері

const settings = loadSettings();
const theme = createTheme({ id: settings.theme, onChange: () => tuner.refreshTheme() });
const tuner = createTuner(settings, { onTuningOpen: () => tabs.open('tunings'), onThemeChange: changeTheme });
const tabs = createTabs({ initial: START_TAB, onOpen: switchTab });

// Вкладки, що завантажуються при першому відкритті. Кожна повертає функцію, яка її створює.
const loaders = {
  async tunings() {
    const { createTuningsUi } = await import('./tuner/tunings-ui.js');
    return () => createTuningsUi({ settings, onSelect: applyTuning });
  },
  async metronome() {
    const { createMetronome } = await import('./metronome/metronome.js');
    return () => createMetronome(settings, { onThemeChange: changeTheme });
  },
};

// Готові вкладки: { enter?, leave? }.
const ready = { tuner: { enter: tuner.start, leave: tuner.stop } };

function switchTab(name, previous) {
  if (name !== previous) {
    ready[previous]?.leave?.();
    ready[name]?.enter?.();
  }
  // Після невдалого завантаження повторний дотик до вкладки пробує ще раз.
  if (!ready[name]) loadTab(name);
}

async function loadTab(name) {
  const status = document.getElementById(name).querySelector('.status');
  try {
    const create = await loaders[name]();
    // Поки файли завантажувались, вкладку могли відкрити вдруге.
    ready[name] ??= create();
    status.textContent = '';
  } catch (error) {
    console.error(error);
    status.textContent = 'Не вдалося завантажити. Торкнися вкладки ще раз.';
  }
}

function applyTuning() {
  saveSettings(settings);
  tuner.refreshTuning();
  tabs.open('tuner');
}

function changeTheme(id) {
  settings.theme = id;
  saveSettings(settings);
  theme.select(id);
}

tuner.start();
setUpSwipe({
  area: document.querySelector('main'),
  getScreen: tabs.getScreen,
  canSwipe: tabs.hasNeighbour,
  onSwipe: tabs.openNeighbour,
});

// Офлайн-робота. Після запуску тюнера, щоб не гальмувати старт.
async function setUpOffline() {
  if (!('serviceWorker' in navigator)) return;
  // Під час розробки кеш заважав би бачити зміни, тому на localhost він лише з ?sw.
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (isLocal && !new URLSearchParams(location.search).has('sw')) {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration?.unregister();
    return;
  }
  const registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
  const { watchForUpdates } = await import('./update.js');
  watchForUpdates(registration);
}

window.addEventListener('load', () => {
  setUpOffline().catch((error) => console.warn('Офлайн-режим недоступний', error));
});
