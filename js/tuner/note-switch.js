// Чи справді зіграно іншу ноту. Чиста логіка без DOM.
//
// Стрибок висоти приймаємо швидко тільки після нового удару, а без нього — коли нова висота
// тримається довго: це може бути відгук інших відкритих струн.

import { centsBetween } from './notes.js';

export function createNoteSwitch({ jumpCents, struckMs, unstruckMs }) {
  // Прийнята висота: { frequency, since }. since — відколи після удару її чути без перерв, або null.
  let current = null;
  let candidate = null; // інша висота, що чекає підтвердження: { frequency, since }

  const isNear = (frequency, other) => Math.abs(centsBetween(frequency, other.frequency)) <= jumpCents;

  /** Чи чути прийняту ноту після останнього удару так довго, що вдарили саме її. */
  const isConfirmed = (time) => Boolean(current?.since != null && time - current.since >= struckMs);

  return {
    isConfirmed,

    /** Прийнята висота, Гц, або null. */
    get frequency() {
      return current?.frequency ?? null;
    },

    /** Викликати, поки тон після удару по струні не встановився. */
    strike() {
      if (current) current.since = null;
      candidate = null;
    },

    /**
     * Повертає 'same' — та сама нота, 'new' — інша, 'wait' — ще не підтверджено.
     * isStruck — чи може це бути струна, по якій щойно вдарили.
     */
    push(frequency, time, isStruck = true) {
      // Плавна зміна — це кілок, а не інша струна, хоч би як далеко вона зайшла.
      if (current && isNear(frequency, current)) {
        current = { frequency, since: current.since ?? time };
        candidate = null;
        return 'same';
      }
      if (current && !isConfirmed(time)) current.since = null; // почуто лише мить
      if (candidate && isNear(frequency, candidate)) candidate.frequency = frequency;
      else candidate = { frequency, since: time };
      const waitMs = isStruck && !isConfirmed(candidate.since) ? struckMs : unstruckMs;
      if (time - candidate.since < waitMs) return 'wait';
      current = candidate;
      candidate = null;
      return 'new';
    },

    /** Тиша: наступна нота може бути будь-якою. */
    reset() {
      current = candidate = null;
    },
  };
}
