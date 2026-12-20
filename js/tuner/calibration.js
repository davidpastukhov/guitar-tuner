// Калібрування: за кількома нотами іншого інструмента визначає його A4.
// Чиста логіка без DOM, мікрофона й таймерів.

import { centsBetween } from './notes.js';
import { createMedianFilter } from './pitch.js';

/** Відхилення в центах від найближчої ноти: від −50 до +50. */
function wrap(cents) {
  return cents - 100 * Math.round(cents / 100);
}

/**
 * Спільне відхилення кількох нот. Шкала замкнена: +49 і −49 центів — сусідні значення, тому
 * звичайне середнє тут помилялося б. Викиди — далі ніж outlierCents від більшості.
 */
export function averageDeviation(deviations, outlierCents) {
  const distance = (center) => deviations.reduce((sum, value) => sum + Math.abs(wrap(value - center)), 0);
  const center = deviations.reduce((best, value) => (distance(value) < distance(best) ? value : best));
  const offsets = deviations.map((value) => wrap(value - center)).filter((offset) => Math.abs(offset) <= outlierCents);
  const mean = offsets.reduce((sum, offset) => sum + offset, 0) / offsets.length;
  return { cents: wrap(center + mean), count: offsets.length };
}

/**
 * options — CALIBRATION з config.js; a4 — A4 звідти ж (межі й стандартне значення).
 * Нота зараховується, коли її висота стабільна stableMs. Наступна — після удару, паузи
 * або помітної зміни висоти.
 */
export function createCalibration({ minNotes, maxNotes, stableMs, stableCents, changeCents, gapMs, outlierCents }, a4) {
  const median = createMedianFilter(5);
  let deviations = []; // відхилення зарахованих нот, центи
  let current = []; // частоти ноти, що звучить
  let startedAt = 0;
  let lastHeard = -Infinity;
  let isCounted = false; // ноту, що звучить, уже зараховано
  let result = null;

  function startNote() {
    current = [];
    isCounted = false;
  }

  function getResult() {
    const { cents, count } = averageDeviation(deviations, outlierCents);
    if (count < minNotes) return deviations.length < maxNotes ? null : { status: 'unclear' };
    const value = Math.round(a4.default * 2 ** (cents / 1200));
    return { status: value < a4.min || value > a4.max ? 'outside' : 'done', a4: value, cents };
  }

  return {
    /** frequency — Гц або null (тиша); isSettling — щойно був удар, тон ще не встановився. */
    push({ frequency, isSettling, time }) {
      if (result) return;
      if (frequency === null) {
        if (time - lastHeard > gapMs) {
          median.reset();
          startNote();
        }
        return;
      }
      lastHeard = time;
      if (isSettling) {
        median.reset();
        startNote();
        return;
      }
      const value = median.push(frequency);
      if (current.length) {
        const change = Math.abs(centsBetween(value, current[0]));
        // Зарахована нота може трохи «пливти»: це ще не нова нота.
        if (change > (isCounted ? changeCents : stableCents)) startNote();
      }
      if (!current.length) startedAt = time;
      if (isCounted) return;
      current.push(value);
      if (time - startedAt < stableMs) return;
      const average = current.reduce((sum, item) => sum + item, 0) / current.length;
      deviations.push(wrap(centsBetween(average, a4.default)));
      current = [average];
      isCounted = true;
      result = getResult();
    },

    /** Скільки нот зараховано й скільки ще бракує (0, коли є результат). */
    get progress() {
      const agreed = deviations.length ? averageDeviation(deviations, outlierCents).count : 0;
      const missing = result ? 0 : Math.min(minNotes - agreed, maxNotes - deviations.length);
      return { count: deviations.length, missing };
    },

    /** Нота звучить, але ще не зарахована. */
    get isHearing() {
      return current.length > 0 && !isCounted;
    },

    /**
     * null — ще слухаємо; { status: 'done', a4, cents }; 'outside' — A4 поза межами налаштування;
     * 'unclear' — ноти надто різні.
     */
    get result() {
      return result;
    },
  };
}
