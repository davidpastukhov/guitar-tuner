// Точка входу: одразу запускає тюнер і перемикає вкладки.

import { loadSettings } from './settings.js';
import { createTuner } from './tuner/tuner.js';

const settings = loadSettings();
const tuner = createTuner(settings);
let metronome = null; // завантажується при першому відкритті вкладки
let currentTab = 'tuner'; // застосунок завжди відкривається на тюнері

const tabs = [...document.querySelectorAll('[data-tab]')];
for (const tab of tabs) tab.addEventListener('click', () => openTab(tab.dataset.tab));

function openTab(name) {
  if (name !== currentTab) {
    currentTab = name;
    for (const tab of tabs) {
      const isCurrent = tab.dataset.tab === name;
      tab.setAttribute('aria-pressed', String(isCurrent));
      document.getElementById(tab.dataset.tab).hidden = !isCurrent;
    }
    if (name === 'tuner') {
      metronome?.leave();
      tuner.start();
    } else {
      tuner.stop();
    }
  }
  // Після невдалого завантаження повторний дотик до вкладки пробує ще раз.
  if (name === 'metronome' && !metronome) loadMetronome();
}

async function loadMetronome() {
  const status = document.getElementById('metronome-status');
  try {
    const { createMetronome } = await import('./metronome/metronome.js');
    // Поки файли завантажувались, вкладку могли відкрити вдруге.
    metronome ??= createMetronome(settings);
  } catch (error) {
    console.error(error);
    status.textContent = 'Не вдалося завантажити метроном. Торкнися вкладки ще раз.';
  }
}

tuner.start();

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
