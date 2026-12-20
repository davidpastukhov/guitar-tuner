// Тюнер: поєднує мікрофон, визначення ноти, візуалізацію та екран.

import { AUDIO, TUNING } from '../config.js';
import { saveSettings } from '../settings.js';
import { COLORS } from '../theme.js';
import { createAudioInput } from './audio-input.js';
import { centsToColor } from './color.js';
import { createHoldDetector, createReadySignal } from './hold.js';
import { noteFrequency } from './notes.js';
import { createReadout } from './readout.js';
import { createReferenceTone } from './reference-tone.js';
import { createTunerUi } from './tuner-ui.js';
import { currentTuning } from './tuning-choice.js';
import { VISUALIZATIONS } from './visualizations/index.js';

const SILENCE = { note: null, cents: null, color: null };

/**
 * onTuningOpen — дотик до назви строю: відкрити вибір інструмента й строю.
 * onThemeChange(id) — у налаштуваннях вибрано тему.
 */
export function createTuner(settings, { onTuningOpen, onThemeChange }) {
  const input = createAudioInput();
  const readout = createReadout();
  const hold = createHoldDetector({
    maxCents: TUNING.inTuneCents,
    exitCents: TUNING.readyExitCents,
    holdMs: TUNING.readyHoldMs,
  });
  const readySignal = createReadySignal(TUNING);
  const tone = createReferenceTone({ onEnd: () => ui.setReference(null) });
  const canvas = document.getElementById('visualization');
  const ui = createTunerUi({
    onMicRequest: startListening,
    onModeChange: changeMode,
    onStringSelect(index) {
      // З тоном «Авто» лишається «Авто»: дотик потрібен, щоб послухати ноту.
      if (settings.mode === 'manual' || !settings.referenceTone) {
        stringIndex = index;
        changeMode('manual');
      }
      if (settings.referenceTone) playReference(index);
    },
    onSettingsOpen: showSettings,
    onTuningOpen,
  });

  let isActive = false; // чи відкрита вкладка тюнера
  let frameId = 0;
  let startedAt = 0; // коли востаннє вмикали мікрофон
  let visualization = null; // модуль поточної візуалізації; null, доки не завантажився
  let visualizationRequest = 0;
  let reading = SILENCE; // що зараз показує візуалізація
  let notes = []; // назви нот поточного строю
  let targets = []; // частоти струн поточного строю, Гц
  let timbre = null; // звучання еталонного тону поточного інструмента
  let stringIndex = 0; // вибрана вручну або остання визначена струна; 0 — верхня на грифі
  let shownInstrument = null;
  let onSound = null; // калібрування: звук іде туди, а не на екран тюнера

  // «Авто» шукає серед струн строю. Вручну й під час калібрування нота може бути будь-якою.
  function updateStrings() {
    readout.setStrings(notes, targets, settings.mode !== 'manual' && !onSound);
  }

  // Також перераховує частоти після зміни A4.
  function applyTuning() {
    tone.stop();
    const { instrument, tuning } = currentTuning(settings);
    notes = tuning.notes;
    timbre = instrument.timbre;
    targets = tuning.notes.map((note) => noteFrequency(note, settings.a4));
    updateStrings();
    if (instrument !== shownInstrument) {
      // В іншого інструмента струн може бути менше.
      shownInstrument = instrument;
      stringIndex = 0;
      ui.setMode(settings.mode, stringIndex);
    }
    ui.setTuning(`${instrument.name} · ${tuning.name}`, tuning.notes);
    ui.setA4(settings.a4);
    readySignal.reset();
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
    ui.setVisualization(entry.id, visualization.showsCents);
  }

  function changeMode(mode) {
    settings.mode = mode;
    updateStrings();
    ui.setMode(mode, stringIndex);
    forgetPitch();
  }

  function playReference(index) {
    forgetPitch();
    const frequency = targets[index];
    ui.setReference({ index, frequency });
    tone.play({ frequency, timbre, volume: settings.referenceVolume });
  }

  // Ціль змінилася: попередній результат її вже не стосується.
  function forgetPitch() {
    readout.reset();
    hold.reset();
    readySignal.pause();
    reading = SILENCE;
  }

  function clearVisualization() {
    visualization?.destroy();
    visualization?.init(canvas);
  }

  async function showSettings() {
    const { openTunerSettings } = await import('../settings-ui.js');
    openTunerSettings({
      settings,
      onVisualizationChange(id) {
        applyVisualization(id);
        saveSettings(settings);
      },
      // Поточної візуалізації не змінює: улюблена відкриється з наступного запуску.
      onFavoriteChange(id) {
        settings.favoriteVisualizationId = id;
        saveSettings(settings);
      },
      onA4Change(a4) {
        settings.a4 = a4;
        applyTuning();
        saveSettings(settings);
      },
      onCalibrationListen: listenFor,
      // Поки читають довідку, тюнер мовчить: ні чужих нот, ні вібрації.
      onHelpOpen: () => setListener(() => {}),
      onHelpClose: () => setListener(null),
      onReferenceToneChange(enabled) {
        settings.referenceTone = enabled;
        if (!enabled) tone.stop();
        saveSettings(settings);
      },
      onReferenceVolumeChange(percent) {
        settings.referenceVolume = percent;
      },
      // Зразок, щоб почути нову гучність.
      onReferenceVolumeCommit() {
        saveSettings(settings);
        playReference(stringIndex);
      },
      onVibrationChange(enabled) {
        settings.vibration = enabled;
        saveSettings(settings);
      },
      onThemeChange,
    });
  }

  // Калібрування слухає замість тюнера. null — знову слухає тюнер.
  function listenFor(listener) {
    setListener(listener);
    // Виклик із дотику: браузер, що чекав на нього, тепер увімкне мікрофон.
    if (listener && input.state !== 'running') startListening();
  }

  function setListener(listener) {
    onSound = listener;
    updateStrings();
    tone.stop();
    forgetPitch();
    if (input.state === 'running') ui.showSilence();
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
      if (!isActive) return;
      console.error(error);
      ui.showError(error);
      onSound?.(null);
      return;
    }
    // Поки браузер питав дозвіл, могли відкрити іншу вкладку.
    if (!isActive) {
      input.stop();
      return;
    }
    cancelAnimationFrame(frameId);
    startedAt = performance.now();
    frameId = requestAnimationFrame(update);
  }

  function update(now) {
    frameId = requestAnimationFrame(update);

    // Звучить еталон: мікрофон почув би його, а не струну.
    if (tone.isActive) {
      visualization?.update(reading);
      return;
    }

    if (input.state !== 'running') {
      forgetPitch();
      visualization?.update(reading);
      if (input.state === 'off') ui.showMicOff();
      // Зазвичай звук запускається сам за мить: не блимаємо кнопкою.
      else if (now - startedAt > AUDIO.startButtonDelayMs) ui.showTapToStart();
      if (now - startedAt > AUDIO.startButtonDelayMs) onSound?.(null);
      return;
    }

    const { samples, sampleRate } = input.read();
    if (onSound) {
      const { measured, isSettling, level, growth } = readout.hear(samples, sampleRate, now);
      onSound({ frequency: measured, isSettling, level, growth, time: now });
      visualization?.update(reading);
      return;
    }
    const isManual = settings.mode === 'manual';
    const { sound, shown } = readout.push(samples, sampleRate, now, isManual ? stringIndex : null);
    if (sound.isSilent) {
      forgetPitch();
      ui.showSilence();
    } else if (shown) {
      showPitch(shown, now);
    }
    // Щокадру, навіть без нового значення: стрічка має текти рівномірно.
    visualization?.update(reading);
  }

  /** shown — від readout: { index, cents, frequency }. */
  function showPitch({ index, cents, frequency }, now) {
    const isManual = settings.mode === 'manual';
    if (index !== stringIndex) hold.reset();
    stringIndex = index;
    const isFar = isManual && Math.abs(cents) > TUNING.wrongStringCents;
    const color = centsToColor(cents, COLORS.deviation);
    const { isHeld, justHeld } = hold.push(cents, now);
    if (justHeld) ui.markReady(stringIndex);
    // Chrome дозволяє вібрацію лише після першого дотику до сторінки.
    if (readySignal.push(stringIndex, cents, justHeld, now) && settings.vibration) {
      navigator.vibrate?.(TUNING.readyVibrationMs);
    }
    reading = { note: notes[stringIndex], cents, color };
    ui.showPitch({ index: stringIndex, cents, frequency, color, isFar, isReady: isHeld });
  }

  // Поки застосунок був у фоні, система могла забрати мікрофон.
  document.addEventListener('visibilitychange', () => {
    if (isActive && document.visibilityState === 'visible' && input.state !== 'running') startListening();
  });

  applyTuning();
  applyVisualization(settings.visualizationId);

  return {
    /** Вмикає мікрофон, якщо він ще не слухає. */
    start() {
      isActive = true;
      startListening();
    },

    /** Вимикає мікрофон: відкрито іншу вкладку. */
    stop() {
      isActive = false;
      tone.stop();
      cancelAnimationFrame(frameId);
      input.stop();
      forgetPitch();
      visualization?.update(reading);
    },

    /** У settings вибрано інший інструмент або стрій. */
    refreshTuning: applyTuning,

    /** Змінилися кольори. Історію починаємо спочатку: її намальовано кольорами старої теми. */
    refreshTheme() {
      forgetPitch();
      clearVisualization();
    },
  };
}
