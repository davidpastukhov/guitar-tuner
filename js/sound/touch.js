// Шурхіт пальця: він ковзає по струні, зриває її, і шум швидко гасне. Чиста функція без Web Audio.

import { createNoise } from './string.js';

/**
 * Ставить перед звуком струни шурхіт завдовжки lead семплів. frequency робить його трохи іншим
 * для кожної струни, але однаковим при кожному дотику.
 */
export function addTouch(string, sampleRate, frequency, { lead, level, tailSeconds, lowHz, highHz }) {
  const output = new Float64Array(string.length + lead);
  let peak = 0;
  for (let i = 0; i < string.length; i++) {
    output[lead + i] = string[i];
    peak = Math.max(peak, Math.abs(string[i]));
  }

  // Шкіра на струні шумить посередині діапазону: без гулу внизу й шипіння вгорі.
  const smoothHigh = Math.exp(-2 * Math.PI * highHz / sampleRate);
  const smoothLow = Math.exp(-2 * Math.PI * lowHz / sampleRate);
  const random = createNoise(1 + Math.round(frequency * 100));
  const tail = Math.round(tailSeconds * sampleRate);
  const noise = new Float64Array(lead + tail);
  let first = 0;
  let second = 0;
  let low = 0;
  let loudest = 0;
  for (let i = 0; i < noise.length; i++) {
    first = (1 - smoothHigh) * random() + smoothHigh * first;
    second = (1 - smoothHigh) * first + smoothHigh * second;
    low = (1 - smoothLow) * second + smoothLow * low;
    // Наростає до зриву струни, далі гасне.
    const envelope = i < lead ? (i / lead) ** 2 : (1 - (i - lead) / tail) ** 2;
    noise[i] = (second - low) * envelope;
    loudest = Math.max(loudest, Math.abs(noise[i]));
  }
  for (let i = 0; i < noise.length; i++) output[i] += noise[i] * level * peak / loudest;
  return output;
}
