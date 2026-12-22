// Що показує тюнер у кожному кадрі: від семплів мікрофона до струни строю й центів. Чиста логіка без DOM.
// Тим самим ланцюжком tests/replay.html проганяє записи справжніх інструментів, тож усе, що змінює показ
// ноти, має бути тут або глибше (pitch-tracker.js), а не в tuner.js.
//
// Замок струни («Авто»): між ударами показана струна не змінюється, доки звучить та сама нота. Висота
// струни, якої торкнулися пальцем перед новим щипком, за мить «злітає» на 2–3 півтони — це не інша струна,
// і найближчою вона ставала лише на ці кадри. Струну вибираємо знову після удару або коли зазвучала інша нота.
// Повторний щипок тієї самої ноти (кілок) — не інша нота: струну міняємо, лише коли інша ближча на
// TUNING.lockMarginCents, бо висота посередині між двома струнами інакше «перестрибує» від щипка до щипка.
//
// Новий щипок: стрілка стає на нову висоту одразу, а не повзе від попередньої (на кілку між щипками вона могла
// змінитися на десятки центів, і доти показ казав би неправду). Між щипками вона не зривається: на далеке
// значення стає одразу, лише коли його підтвердили кілька вимірів поспіль, а доти рухається рівно.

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
  let isAfterStrike = false; // після удару ще нічого не показано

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

  /**
   * Чи стати на висоту нового щипка (cents) одразу. Лише коли виміри вже сходяться. Угору — лише коли висота не
   * спадає: сильно вдарена струна спершу звучить вище, ніж настроєна, і за цим початком не женемося.
   */
  function canLand({ isPluck, fresh }, note, cents) {
    const shown = smoother.getShown(note);
    if (!isPluck || fresh.length < 3 || shown === null) return false;
    if (Math.abs(cents - shown) <= SMOOTHING.landCents) return false;
    if (centsBetween(Math.max(...fresh), Math.min(...fresh)) > SMOOTHING.landSteadyCents) return false;
    return cents < shown || centsBetween(fresh[0], fresh.at(-1)) <= SMOOTHING.landFallCents;
  }

  /** Чи сходяться останні виміри (Гц): далеке значення, що ще «летить», — глушіння або хиба, а не нова висота. */
  function isSettled(fresh) {
    const latest = fresh.slice(-SMOOTHING.jumpCount);
    return latest.length === SMOOTHING.jumpCount
      && centsBetween(Math.max(...latest), Math.min(...latest)) <= SMOOTHING.jumpSteadyCents;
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
      if (sound.isSettling || sound.isSilent) isAfterStrike = true;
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
      if (isAfterStrike && canLand(sound, notes[shownIndex], raw)) smoother.land(notes[shownIndex], raw, time);
      const canJump = isAfterStrike || isSettled(sound.fresh);
      isAfterStrike = false;
      const cents = smoother.push(notes[shownIndex], raw, time, getLoudness(sound.level, time), canJump);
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
      isAfterStrike = false;
      tracker.reset();
      smoother.reset();
    },
  };
}
