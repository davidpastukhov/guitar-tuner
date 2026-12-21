// Чи справді зіграно іншу ноту. Чиста логіка без DOM.
//
// Стрибок висоти приймаємо швидко тільки після нового удару, а без нього — коли нова висота
// тримається довго: це може бути відгук інших відкритих струн. І так, і так нова висота має бути
// стійкою: за останні struckMs її точне значення змінилося не більше ніж на steadyCents. Висота струни
// встоюється відразу після удару, а голос повзе весь час.
// Часті тихі щипки звучать після очікування лише кілька кадрів, і жоден сам ноти не підтверджує. Тому кілька
// щипків однієї висоти підтверджують її разом.

import { centsBetween } from './notes.js';

export function createNoteSwitch({ jumpCents, struckMs, unstruckMs, steadyCents = Infinity }) {
  // Прийнята висота: { frequency, since }. since — відколи після удару її чути без перерв, або null.
  let current = null;
  // Інша висота, що чекає підтвердження: { frequency, since, last, exact: [{ hz, time }] }. last — коли її чули востаннє.
  let candidate = null;
  // Скільки мс кандидата чули до останнього удару, або null: після удару він чекає, чи зазвучить знову.
  let heardMs = null;
  let isRepeat = false; // чи може останній удар бути повторним щипком

  const isNear = (frequency, other) => Math.abs(centsBetween(frequency, other.frequency)) <= jumpCents;

  /** Чи стійка точна висота: менше двох значень — не видно, тож не заважаємо. */
  const isSteady = (exact) => {
    const values = exact.map(({ hz }) => hz);
    return values.length < 2 || centsBetween(Math.max(...values), Math.min(...values)) <= steadyCents;
  };

  /** Чи чути прийняту ноту після останнього удару так довго, що вдарили саме її. */
  const isConfirmed = (time) => Boolean(current?.since != null && time - current.since >= struckMs);

  return {
    isConfirmed,

    /** Прийнята висота, Гц, або null. */
    get frequency() {
      return current?.frequency ?? null;
    },

    /**
     * Викликати, поки тон після удару по струні не встановився. isPluck — справжній щипок: звук перед ним стих, а
     * тоді зріс. Голос тягне ту саму висоту без такого спаду, і почуте раніше йому не зараховуємо.
     */
    strike(isPluck = false) {
      isRepeat = isPluck;
      if (current) current.since = null;
      if (candidate && heardMs === null) heardMs = candidate.last - candidate.since;
    },

    /**
     * Повертає 'same' — та сама нота, 'new' — інша, 'wait' — ще не підтверджено.
     * isStruck — чи може це бути струна, по якій щойно вдарили. exactHz — точна висота тієї самої ноти, Гц
     * (YIN), або null: за нею перевіряємо, чи висота стійка. Вершини спектра для цього надто неточні.
     * shownHz — показана висота, Гц, або null. Коли струна стихає, прийнята висота встигає «втекти» від показаної
     * більше ніж на jumpCents, і наступний щипок тієї самої струни здавався б іншою нотою.
     */
    push(frequency, time, isStruck = true, exactHz = null, shownHz = null) {
      // Плавна зміна — це кілок, а не інша струна, хоч би як далеко вона зайшла.
      if (current && (isNear(frequency, current) || (shownHz && isNear(frequency, { frequency: shownHz })))) {
        current = { frequency, since: current.since ?? time };
        candidate = null;
        heardMs = null;
        return 'same';
      }
      if (current && !isConfirmed(time)) current.since = null; // почуто лише мить
      if (candidate && isNear(frequency, candidate)) {
        candidate.frequency = frequency;
        if (heardMs !== null) candidate.since = isRepeat ? time - heardMs : time;
      } else candidate = { frequency, since: time, exact: [] };
      heardMs = null;
      candidate.last = time;
      candidate.exact = candidate.exact.filter((item) => time - item.time <= struckMs);
      if (exactHz) candidate.exact.push({ hz: exactHz, time });
      const waitMs = isStruck && !isConfirmed(candidate.since) ? struckMs : unstruckMs;
      if (time - candidate.since < waitMs || !isSteady(candidate.exact)) return 'wait';
      current = { frequency: candidate.frequency, since: candidate.since };
      candidate = null;
      return 'new';
    },

    /** Тиша: наступна нота може бути будь-якою. */
    reset() {
      current = candidate = null;
      heardMs = null;
    },
  };
}
