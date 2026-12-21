// Спектр звуку: які частоти чути й наскільки гучно. Чисті функції без DOM.

import { applyWindow } from './harmonics.js';

/** Швидке перетворення Фур'є на місці. Довжина масивів — степінь двійки. */
function transform(re, im) {
  const size = re.length;
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let length = 2; length <= size; length *= 2) {
    const half = length / 2;
    for (let k = 0; k < half; k++) {
      const c = Math.cos(Math.PI * k / half);
      const s = -Math.sin(Math.PI * k / half);
      for (let a = k; a < size; a += length) {
        const b = a + half;
        const x = re[b] * c - im[b] * s;
        const y = re[b] * s + im[b] * c;
        re[b] = re[a] - x;
        im[b] = im[a] - y;
        re[a] += x;
        im[a] += y;
      }
    }
  }
}

/** Спектр семплів до maxHz: { levels, step } — гучність кожної частоти i·step, Гц. */
export function getSpectrum(samples, sampleRate, maxHz) {
  const re = Float64Array.from(applyWindow(samples));
  const im = new Float64Array(re.length);
  transform(re, im);
  const step = sampleRate / re.length;
  // Два запасні значення — щоб уточнити вершину біля maxHz.
  const levels = Float64Array.from({ length: Math.ceil(maxHz / step) + 2 }, (_, i) => Math.hypot(re[i], im[i]));
  return { levels, step };
}

/**
 * Вершини спектра, тобто окремі обертони: [{ hz, level }] від minHz.
 * old — спектр до удару: тоді level — лише те, що додалося. shift — у скільки разів відтоді змінилась висота тієї
 * самої струни (кілок): її обертони з'їхали, а не з'явилися. Тихіші за minPeak найгучнішої відкинуто.
 */
export function findPeaks({ levels, step }, { minHz, minPeak, old = null, shift = 1 }) {
  const peaks = [];
  let loudest = 0;
  for (let i = Math.max(1, Math.ceil(minHz / step)); i < levels.length - 1; i++) {
    const level = levels[i];
    if (level < levels[i - 1] || level <= levels[i + 1]) continue;
    // Вікно Ганна: відношення двох найбільших сусідів точно задає частоту між ними.
    const side = levels[i + 1] > levels[i - 1] ? 1 : -1;
    const ratio = levels[i + side] / level;
    const offset = side * (2 * ratio - 1) / (ratio + 1);
    const from = Math.floor(Math.min(i, i / shift)) - 1;
    const to = Math.min(levels.length - 1, Math.ceil(Math.max(i, i / shift)) + 1);
    let past = 0;
    for (let j = Math.max(0, from); old && j <= to; j++) past = Math.max(past, old.levels[j]);
    const gained = Math.sqrt(Math.max(0, level ** 2 - past ** 2));
    loudest = Math.max(loudest, gained);
    peaks.push({ hz: (i + offset) * step, level: gained });
  }
  return peaks.filter(({ level }) => level > 0 && level >= loudest * minPeak);
}
