// Точка входу: одразу запускає тюнер.

import { PITCH, SMOOTHING, TUNING } from './config.js';
import { loadSettings, saveSettings } from './settings.js';
import { createAudioInput } from './tuner/audio-input.js';
import { centsBetween, nearestIndex, noteFrequency } from './tuner/notes.js';
import { createMedianFilter, detectPitch } from './tuner/pitch.js';
import { createTunerUi } from './tuner/tuner-ui.js';
import { TUNINGS } from './tuner/tunings.js';

const settings = loadSettings();
const input = createAudioInput();
const median = createMedianFilter(SMOOTHING.medianSize);
const ui = createTunerUi({
  onMicRequest: startListening,
  onModeChange: changeMode,
  onStringSelect(index) {
    stringIndex = index;
    changeMode('manual');
  },
  onSettingsOpen: showSettings,
});

let frameId = 0;
let lastPitchTime = -Infinity;
let targets = []; // частоти струн поточного строю, Гц
let stringIndex = 0; // вибрана вручну або остання визначена струна; 0 — 6-та

function applyTuning(tuning) {
  settings.tuningId = tuning.id;
  targets = tuning.notes.map((note) => noteFrequency(note, TUNING.a4));
  ui.setStrings(tuning.notes);
  forgetPitch();
}

function changeMode(mode) {
  settings.mode = mode;
  saveSettings(settings);
  ui.setMode(mode, stringIndex);
  forgetPitch();
}

// Ціль змінилася: попередній результат її вже не стосується.
function forgetPitch() {
  median.reset();
  lastPitchTime = -Infinity;
}

async function showSettings() {
  const { openSettings } = await import('./settings-ui.js');
  openSettings({
    tuningId: settings.tuningId,
    onTuningChange(tuning) {
      applyTuning(tuning);
      saveSettings(settings);
    },
  });
}

async function startListening() {
  if (input.state === 'off') {
    cancelAnimationFrame(frameId);
    ui.showWaiting();
  }
  try {
    await input.start();
  } catch (error) {
    console.error(error);
    ui.showError(error);
    return;
  }
  cancelAnimationFrame(frameId);
  frameId = requestAnimationFrame(update);
}

function update(now) {
  frameId = requestAnimationFrame(update);

  if (input.state !== 'running') {
    median.reset();
    ui.showMicOff();
    return;
  }

  const { samples, sampleRate } = input.read();
  const pitch = detectPitch(samples, sampleRate, PITCH);
  if (pitch) {
    lastPitchTime = now;
    showPitch(median.push(pitch.frequency));
  } else if (now - lastPitchTime > SMOOTHING.holdMs) {
    median.reset();
    ui.showSilence();
  }
}

function showPitch(frequency) {
  const isManual = settings.mode === 'manual';
  if (!isManual) stringIndex = nearestIndex(frequency, targets);
  const cents = centsBetween(frequency, targets[stringIndex]);
  const isFar = isManual && Math.abs(cents) > TUNING.wrongStringCents;
  ui.showPitch({ index: stringIndex, cents, frequency, isFar });
}

// Поки застосунок був у фоні, система могла забрати мікрофон.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && input.state !== 'running') startListening();
});

applyTuning(TUNINGS.find(({ id }) => id === settings.tuningId) ?? TUNINGS[0]);
ui.setMode(settings.mode, stringIndex);
startListening();
