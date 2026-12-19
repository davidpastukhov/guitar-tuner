// Точка входу: одразу запускає тюнер.

import { COLORS, PITCH, SMOOTHING, TUNING } from './config.js';
import { loadSettings, saveSettings } from './settings.js';
import { createAudioInput } from './tuner/audio-input.js';
import { centsToColor } from './tuner/color.js';
import { createHoldDetector } from './tuner/hold.js';
import { centsBetween, nearestIndex, noteFrequency } from './tuner/notes.js';
import { createMedianFilter, detectPitch } from './tuner/pitch.js';
import { createTunerUi } from './tuner/tuner-ui.js';
import { TUNINGS } from './tuner/tunings.js';
import { VISUALIZATIONS } from './tuner/visualizations/index.js';

const SILENCE = { note: null, cents: null, color: null };

const settings = loadSettings();
const input = createAudioInput();
const median = createMedianFilter(SMOOTHING.medianSize);
const hold = createHoldDetector({ maxCents: TUNING.inTuneCents, holdMs: TUNING.readyHoldMs });
const canvas = document.getElementById('visualization');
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
let visualization = null; // модуль поточної візуалізації; null, доки не завантажився
let visualizationRequest = 0;
let reading = SILENCE; // що зараз показує візуалізація
let notes = []; // назви нот поточного строю
let targets = []; // частоти струн поточного строю, Гц
let stringIndex = 0; // вибрана вручну або остання визначена струна; 0 — 6-та

// Також перераховує частоти після зміни A4.
function applyTuning(id) {
  const tuning = TUNINGS.find((item) => item.id === id) ?? TUNINGS[0];
  settings.tuningId = tuning.id;
  notes = tuning.notes;
  targets = tuning.notes.map((note) => noteFrequency(note, settings.a4));
  ui.setStrings(tuning.notes);
  forgetPitch();
  clearVisualization();
}

async function applyVisualization(id) {
  const entry = VISUALIZATIONS.find((item) => item.id === id) ?? VISUALIZATIONS[0];
  settings.visualizationId = entry.id;
  const request = ++visualizationRequest;
  let module;
  try {
    module = await entry.load();
  } catch (error) {
    console.error(error);
    return;
  }
  // Поки файл завантажувався, могли вибрати іншу візуалізацію.
  if (request !== visualizationRequest) return;
  visualization?.destroy();
  visualization = module;
  visualization.init(canvas);
  ui.setCentsVisible(!visualization.showsCents);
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
  hold.reset();
  reading = SILENCE;
  lastPitchTime = -Infinity;
}

function clearVisualization() {
  visualization?.destroy();
  visualization?.init(canvas);
}

async function showSettings() {
  const { openSettings } = await import('./settings-ui.js');
  openSettings({
    settings,
    onVisualizationChange(id) {
      applyVisualization(id);
      saveSettings(settings);
    },
    onTuningChange(id) {
      applyTuning(id);
      saveSettings(settings);
    },
    onA4Change(a4) {
      settings.a4 = a4;
      applyTuning(settings.tuningId);
      saveSettings(settings);
    },
    onVibrationChange(enabled) {
      settings.vibration = enabled;
      saveSettings(settings);
    },
  });
}

async function startListening() {
  if (input.state === 'off') {
    cancelAnimationFrame(frameId);
    forgetPitch();
    clearVisualization();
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
    forgetPitch();
    visualization?.update(reading);
    ui.showMicOff();
    return;
  }

  const { samples, sampleRate } = input.read();
  const pitch = detectPitch(samples, sampleRate, PITCH);
  if (pitch) {
    lastPitchTime = now;
    showPitch(median.push(pitch.frequency), now);
  } else if (now - lastPitchTime > SMOOTHING.holdMs) {
    forgetPitch();
    ui.showSilence();
  }
  // Щокадру, навіть без нового значення: стрічка має текти рівномірно.
  visualization?.update(reading);
}

function showPitch(frequency, now) {
  const isManual = settings.mode === 'manual';
  if (!isManual) {
    const nearest = nearestIndex(frequency, targets);
    if (nearest !== stringIndex) hold.reset();
    stringIndex = nearest;
  }
  const cents = centsBetween(frequency, targets[stringIndex]);
  const isFar = isManual && Math.abs(cents) > TUNING.wrongStringCents;
  const color = centsToColor(cents, COLORS.deviation);
  const { isHeld, justHeld } = hold.push(cents, now);
  if (justHeld) {
    ui.markReady(stringIndex);
    // Chrome дозволяє вібрацію лише після першого дотику до сторінки.
    if (settings.vibration) navigator.vibrate?.(TUNING.readyVibrationMs);
  }
  reading = { note: notes[stringIndex], cents, color };
  ui.showPitch({ index: stringIndex, cents, frequency, color, isFar, isReady: isHeld });
}

// Поки застосунок був у фоні, система могла забрати мікрофон.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && input.state !== 'running') startListening();
});

applyTuning(settings.tuningId);
ui.setMode(settings.mode, stringIndex);
applyVisualization(settings.visualizationId);
startListening();
