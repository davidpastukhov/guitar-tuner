// Що показує тюнер у кожному кадрі: від семплів мікрофона до струни строю й центів. Чиста логіка без DOM.
// Тим самим ланцюжком tests/replay.html проганяє записи справжніх інструментів, тож усе, що змінює показ
// ноти, має бути тут або глибше (pitch-tracker.js), а не в tuner.js.
//
// Замок струни («Авто»): між ударами показана струна не змінюється, доки звучить та сама нота. Висота
// струни, якої торкнулися пальцем перед новим щипком, за мить «злітає» на 2–3 півтони — це не інша струна,
// і найближчою вона ставала лише на ці кадри. Струну вибираємо знову після удару або коли зазвучала інша нота.

import { SMOOTHING } from '../config.js';
import { centsBetween, nearestIndex } from './notes.js';
import { createPitchTracker } from './pitch-tracker.js';
import { createCentsSmoother } from './smoothing.js';

export function createReadout() {
  const tracker = createPitchTracker();
  const smoother = createCentsSmoother(SMOOTHING);
  let notes = []; // назви нот строю
  let targets = []; // їхні частоти, Гц
  let locked = null; // струна, показана для поточної ноти («Авто»), або null — вибрати знову

  return {
    /** Стрій: назви нот і частоти струн, Гц. isAuto — шукати серед струн строю (режим «Авто»). */
    setStrings(newNotes, newTargets, isAuto) {
      notes = newNotes;
      targets = newTargets;
      locked = null;
      tracker.setStrings(isAuto ? targets : null);
    },

    /** Лише звук, без показу ноти: калібрування. Результат — як у pitch-tracker. */
    hear(samples, sampleRate, time) {
      return tracker.push(samples, sampleRate, time);
    },

    /**
     * Кадр тюнера. index — вибрана вручну струна або null («Авто»: найближча до висоти).
     * Результат: { sound, shown }. sound — як у pitch-tracker; sound.isSilent — давно тиша, показ треба
     * прибрати. shown — { index, cents, frequency } або null, якщо показ не змінюється.
     */
    push(samples, sampleRate, time, index = null) {
      const sound = tracker.push(samples, sampleRate, time);
      if (sound.isSilent || sound.isSettling || sound.isNewNote) locked = null;
      if (sound.isSilent || !sound.frequency) return { sound, shown: null };
      const measured = sound.frequency;
      if (index === null) locked ??= nearestIndex(measured, targets);
      const shownIndex = index ?? locked;
      const target = targets[shownIndex];
      const cents = smoother.push(notes[shownIndex], centsBetween(measured, target), time);
      // Щоб Гц і центи збігалися.
      return { sound, shown: { index: shownIndex, cents, frequency: target * 2 ** (cents / 1200) } };
    },

    /** Забути поточну ноту. */
    reset() {
      locked = null;
      tracker.reset();
      smoother.reset();
    },
  };
}
