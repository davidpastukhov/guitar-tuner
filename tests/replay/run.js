// Прогін запису через тюнер так само, як наживо: те саме вікно (audio-input.js), кадр — з частотою
// кадрів телефона, на якому записано, і той самий ланцюжок показу (readout.js), режим «Авто».

import { windowSize } from '../../js/tuner/audio-input.js';
import { createReadout } from '../../js/tuner/readout.js';

/**
 * Що показував би тюнер у кожному кадрі: { time (с, Float64Array), index (струна або −1, Int8Array),
 * cents (Float32Array, NaN — нічого) }.
 */
export function runTuner(samples, sampleRate, { notes, targets, frameHz = 60, manualIndex = null }) {
  const readout = createReadout();
  readout.setStrings(notes, targets, manualIndex === null);
  const size = windowSize(sampleRate);
  const hop = sampleRate / frameHz;
  const count = Math.max(0, Math.floor((samples.length - size) / hop) + 1);
  const time = new Float64Array(count);
  const index = new Int8Array(count).fill(-1);
  const cents = new Float32Array(count).fill(NaN);
  let display = null;
  for (let n = 0; n < count; n++) {
    const end = Math.round(size + n * hop);
    const { sound, shown } = readout.push(samples.subarray(end - size, end), sampleRate, end / sampleRate * 1000, manualIndex);
    // Як у tuner.js: тиша прибирає показ, а без нового значення лишається попереднє.
    if (sound.isSilent) display = null;
    else if (shown) display = shown;
    time[n] = end / sampleRate;
    if (display) {
      index[n] = display.index;
      cents[n] = display.cents;
    }
  }
  return { time, index, cents };
}
