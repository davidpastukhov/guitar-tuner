// Що показує тюнер у кожному кадрі: від семплів мікрофона до струни строю й центів. Чиста логіка без DOM.
// Тим самим ланцюжком tests/replay.html проганяє записи справжніх інструментів, тож усе, що змінює показ
// ноти, має бути тут або глибше (pitch-tracker.js), а не в tuner.js.
//
// Замок струни («Авто»): між ударами показана струна не змінюється, доки звучить та сама нота. Висота
// струни, якої торкнулися пальцем перед новим щипком, за мить «злітає» на 2–3 півтони — це не інша струна,
// і найближчою вона ставала лише на ці кадри. Струну вибираємо знову після удару або коли зазвучала інша нота.
// Повторний щипок тієї самої ноти (кілок) — не інша нота: струну міняємо, лише коли інша ближча на
// TUNING.lockMarginCents, бо висота посередині між двома струнами інакше «перестрибує» від щипка до щипка.

import { SMOOTHING, TUNING } from '../config.js';
import { centsBetween, nearestIndex } from './notes.js';
import { createPitchTracker } from './pitch-tracker.js';
import { createCentsSmoother } from './smoothing.js';

export function createReadout() {
  const tracker = createPitchTracker();
  const smoother = createCentsSmoother(SMOOTHING);
  let notes = []; // назви нот строю
  let targets = []; // їхні частоти, Гц
  let locked = null; // струна, показана для поточної ноти («Авто»), або null — вибрати знову
  let beforeStrike = null; // струна, показана до повторного щипка тієї самої ноти, або null
  let levels = []; // гучність від кінця останнього удару: { level, time }
  let ownFall = 1; // у скільки разів струна стихала сама за tailMs
  let wasMuting = false;
  let last = null; // останнє показане: { index, cents }

  /**
   * Чи стихає звук швидше, ніж струна згасала сама: так буває, коли її глушать. Як вона згасає сама, видно
   * з попередніх tailMs. Одразу після удару цього ще не знати: звук удару згасає швидко, а тихий короткий
   * щипок згасає весь — це не глушіння. Поки глушать, власне згасання не переписуємо.
   */
  function isMuting(sound, time) {
    if (sound.isSettling || sound.isSilent) {
      levels = [];
      wasMuting = false;
      return false;
    }
    levels = levels.filter((item) => time - item.time <= 3 * SMOOTHING.tailMs);
    levels.push({ level: sound.level, time });
    const before = levels.findLast((item) => item.time <= time - SMOOTHING.tailMs)?.level;
    const older = levels.findLast((item) => item.time <= time - 2 * SMOOTHING.tailMs)?.level;
    if (!before || !older) return false;
    if (!wasMuting) ownFall = Math.min(1, before / older);
    wasMuting = sound.level < SMOOTHING.tailRatio * ownFall * before;
    return wasMuting;
  }

  /** Гучність відносно найбільшої за останні tailMs, 0…1: що швидше стихає звук, то менша. */
  function getLoudness(level, time) {
    const recent = levels.filter((item) => time - item.time <= SMOOTHING.tailMs).map((item) => item.level);
    return level / Math.max(level, ...recent);
  }

  return {
    /** Стрій: назви нот і частоти струн, Гц. isAuto — шукати серед струн строю (режим «Авто»). */
    setStrings(newNotes, newTargets, isAuto) {
      notes = newNotes;
      targets = newTargets;
      locked = null;
      beforeStrike = null;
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
      const isMuted = isMuting(sound, time);
      if (sound.isSettling) beforeStrike = locked ?? beforeStrike;
      if (sound.isSilent || sound.isNewNote) beforeStrike = null;
      if (sound.isSilent || sound.isSettling || sound.isNewNote) locked = null;
      if (sound.isSilent) last = null;
      if (sound.isSilent || !sound.frequency) return { sound, shown: null };
      const measured = sound.frequency;
      if (index === null && locked === null) {
        locked = nearestIndex(measured, targets);
        // Повторний щипок тієї самої ноти: струну міняємо, лише коли інша помітно ближча.
        const distance = (i) => Math.abs(centsBetween(measured, targets[i]));
        if (beforeStrike !== null
          && distance(beforeStrike) - distance(locked) <= TUNING.lockMarginCents) locked = beforeStrike;
        beforeStrike = null;
      }
      const shownIndex = index ?? locked;
      const target = targets[shownIndex];
      const raw = centsBetween(measured, target);
      // Хвіст: поки струну глушать, її висота ненадійна — лишаємо показане.
      const isSame = last?.index === shownIndex && !sound.isNewNote;
      if (isMuted && isSame && Math.abs(raw - last.cents) > SMOOTHING.tailCents) return { sound, shown: null };
      const cents = smoother.push(notes[shownIndex], raw, time, getLoudness(sound.level, time));
      last = { index: shownIndex, cents };
      // Щоб Гц і центи збігалися.
      return { sound, shown: { index: shownIndex, cents, frequency: target * 2 ** (cents / 1200) } };
    },

    /** Забути поточну ноту. */
    reset() {
      locked = null;
      beforeStrike = null;
      last = null;
      levels = [];
      wasMuting = false;
      ownFall = 1;
      tracker.reset();
      smoother.reset();
    },
  };
}
