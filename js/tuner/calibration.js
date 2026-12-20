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
 * Нота зараховується, коли її висота стабільна stableMs. Один удар — не більше ніж одна нота, і лише
 * та, що з'явилася від нього. Тому гул інших струн не рахується, хоч би як змінювалася його висота.
 */
export function createCalibration({ minNotes, maxNotes, stableMs, stableCents, minGrowth, minLevelShare, gapMs, outlierCents }, a4) {
  const median = createMedianFilter(5);
  let deviations = []; // відхилення зарахованих нот, центи
  let current = []; // частоти ноти, що звучить
  let startedAt = 0;
  let lastHeard = -Infinity;
  let peak = 0; // найбільша гучність після останнього удару
  let loudest = 0; // найбільша гучність зарахованих нот
  let isExpected = false; // був удар, а ноти після нього ще не зараховано
  let result = null;

  function startNote() {
    median.reset();
    current = [];
  }

  function getResult() {
    const { cents, count } = averageDeviation(deviations, outlierCents);
    if (count < minNotes) return deviations.length < maxNotes ? null : { status: 'unclear' };
    const value = Math.round(a4.default * 2 ** (cents / 1200));
    return { status: value < a4.min || value > a4.max ? 'outside' : 'done', a4: value, cents };
  }

  return {
    /**
     * frequency — Гц або null (тиша); isSettling — щойно був удар, тон ще не встановився;
     * level — гучність; growth — наскільки ця висота гучніша, ніж до удару (з createPitchTracker).
     */
    push({ frequency, isSettling, level, growth, time }) {
      if (result) return;
      if (isSettling) {
        peak = isExpected && !current.length ? Math.max(peak, level) : level;
        isExpected = true;
        startNote();
        return;
      }
      if (!isExpected || frequency === null) return;
      if (time - lastHeard > gapMs) startNote();
      lastHeard = time;
      // Нота вже звучить, тому далі цього не перевіряємо: вона природно стихає.
      if (!current.length && (growth < minGrowth || level < Math.max(peak, loudest) * minLevelShare)) return;
      const value = median.push(frequency);
      if (current.length) {
        const change = Math.abs(centsBetween(value, current[0]));
        if (change > stableCents) {
          startNote();
          return;
        }
      }
      if (!current.length) startedAt = time;
      current.push(value);
      if (time - startedAt < stableMs) return;
      const average = current.reduce((sum, item) => sum + item, 0) / current.length;
      deviations.push(wrap(centsBetween(average, a4.default)));
      loudest = Math.max(loudest, peak);
      isExpected = false;
      startNote();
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
      return current.length > 0;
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
