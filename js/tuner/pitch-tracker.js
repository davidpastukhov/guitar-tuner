// Яку ноту зіграно: від семплів мікрофона до висоти, яку можна показувати. Чиста логіка без DOM.
//
// Разом зі струною звучать інші відкриті, і YIN знаходить період, спільний для всіх: тиха E4 з
// відгуком A2 — це 110 Гц. Буває й навпаки: мікрофон телефона зрізає низькі частоти, тому майже
// вся енергія E2 — у третьому обертоні, тобто на частоті B3.
// Щоб розрізнити їх, порівнюємо обертони до удару й після нього: від удару гучнішає зіграна струна,
// а ті, що вже звучали, — ні.

import { ATTACK, HARMONICS, NOTE_SWITCH, PITCH, SMOOTHING } from '../config.js';
import { createAttackDetector } from './attack.js';
import { applyWindow, harmonicEnergies, multiplesShare } from './harmonics.js';
import { createNoteSwitch } from './note-switch.js';
import { centsBetween } from './notes.js';
import { createMedianFilter, detectPitch, rms } from './pitch.js';

const sum = (values) => values.reduce((total, value) => total + value, 0);

/** detect — заміна detectPitch, harmonics — параметрів HARMONICS: лише для тестів. */
export function createPitchTracker({ detect = detectPitch, harmonics = HARMONICS } = {}) {
  const attack = createAttackDetector(ATTACK);
  const noteSwitch = createNoteSwitch(NOTE_SWITCH);
  const median = createMedianFilter(SMOOTHING.medianSize);
  let recent = []; // звук після того, як установився тон: { sound, level, time }
  let before = null; // звук перед останнім ударом
  let lastPitchTime = -Infinity;

  /** Що додалося до звуку old: енергії обертонів frequency і їхня частка відносно old. */
  function compare(sound, old, sampleRate, frequency) {
    const now = harmonicEnergies(sound, sampleRate, frequency, harmonics.maxHz);
    if (!old) return { gained: now, growth: Infinity };
    const past = harmonicEnergies(old, sampleRate, frequency, harmonics.maxHz);
    const gained = now.map((energy, i) => Math.max(0, energy - past[i]));
    return { gained, growth: sum(gained) / sum(past) };
  }

  /** Висота струни, по якій ударили: measured, у кілька разів вища або нижча. null — не видно. */
  function findStruck(sound, sampleRate, measured) {
    const { gained, growth } = compare(sound, before, sampleRate, measured);
    if (growth < harmonics.minGrowth) return null;
    // Нижча: у нових обертонах є й не кратні k, надто серед високих.
    let lowest = { all: harmonics.maxLowerShare, k: 1 };
    for (let k = 2; k <= harmonics.maxLowerRatio && measured / k >= PITCH.minFrequency; k++) {
      const { all, above } = multiplesShare(compare(sound, before, sampleRate, measured / k).gained, k);
      if (all < lowest.all && above < harmonics.aboveShare) lowest = { all, k };
    }
    if (lowest.k > 1) return measured / lowest.k;
    // Вища: майже всі нові обертони кратні k.
    for (let k = harmonics.maxHigherRatio; k > 1; k--) {
      const { all, above } = multiplesShare(gained, k);
      const minShare = k % 2 === 0 ? harmonics.minOctaveShare : harmonics.minHigherShare;
      if (measured * k <= PITCH.maxFrequency && all >= minShare && above >= harmonics.aboveShare) return measured * k;
    }
    return measured;
  }

  /** Удару не було: висота, у кілька разів вища або нижча за поточну, — це та сама нота з відгуком. */
  function matchCurrent(measured) {
    const current = noteSwitch.frequency;
    if (!current) return measured;
    const ratio = current > measured ? Math.round(current / measured) : 1 / Math.round(measured / current);
    const matched = measured * ratio;
    return Math.abs(centsBetween(matched, current)) <= NOTE_SWITCH.jumpCents ? matched : measured;
  }

  function reset() {
    noteSwitch.reset();
    median.reset();
    lastPitchTime = -Infinity;
  }

  return {
    /**
     * Викликати щокадру. Результат: frequency — висота для показу або null, якщо показ не змінюється;
     * measured — висота без перевірок або null; isSettling — тон після удару ще не встановився;
     * isSilent — давно нічого не чути.
     */
    push(samples, sampleRate, time) {
      const measured = detect(samples, sampleRate, PITCH)?.frequency ?? null;
      const tail = samples.subarray(-Math.round(ATTACK.levelSeconds * sampleRate));
      const sound = applyWindow(tail);
      const level = rms(tail);

      recent = recent.filter((item) => time - item.time <= ATTACK.lookbackMs);
      const isStruck = measured !== null && recent.length > 0
        && compare(sound, recent[0].sound, sampleRate, measured).growth > harmonics.struckGrowth;
      const isSettling = attack.push(level, time, isStruck);
      if (isSettling) {
        if (recent.length) before = recent.reduce((a, b) => (b.level < a.level ? b : a)).sound;
        recent = [];
        noteSwitch.strike();
      } else {
        recent.push({ sound, level, time });
      }

      const result = { frequency: null, measured, isSettling, isSilent: false };
      if (measured === null) {
        if (time - lastPitchTime <= SMOOTHING.holdMs) return result;
        reset();
        return { ...result, isSilent: true };
      }
      lastPitchTime = time;
      if (isSettling) return result;

      const struck = noteSwitch.isConfirmed(time) ? null : findStruck(sound, sampleRate, measured);
      const frequency = struck ?? matchCurrent(measured);
      const state = noteSwitch.push(frequency, time, struck !== null);
      if (state === 'wait') return result;
      if (state === 'new') median.reset(); // виміри попередньої ноти
      return { ...result, frequency: median.push(frequency) };
    },

    /** Забути поточну ноту. */
    reset,
  };
}
