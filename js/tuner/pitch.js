// Визначення частоти алгоритмом YIN. Без DOM і мікрофона, тому легко тестувати.

/**
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @param {{minFrequency: number, maxFrequency: number, minRms: number, yinThreshold: number}} options
 * @returns {{frequency: number, clarity: number} | null} null — тиша або немає чіткого тону
 */
export function detectPitch(samples, sampleRate, options) {
  if (rms(samples) < options.minRms) return null;

  const maxLag = Math.ceil(sampleRate / options.minFrequency) + 1;
  const size = samples.length - maxLag;
  if (size < maxLag) return null; // вікно закоротке для найнижчої частоти

  // Наскільки сигнал відрізняється від себе, зсунутого на lag семплів.
  const difference = new Float64Array(maxLag + 1);
  for (let lag = 1; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < size; i++) {
      const delta = samples[i] - samples[i + lag];
      sum += delta * delta;
    }
    difference[lag] = sum;
  }

  // Нормування на середнє за всіма меншими зсувами.
  const normalized = new Float64Array(maxLag + 1);
  normalized[0] = 1;
  let total = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    total += difference[lag];
    normalized[lag] = total > 0 ? (difference[lag] * lag) / total : 1;
  }

  // Перший мінімум нижче порога — це період. Шукаємо від найменших зсувів,
  // щоб звук, вищий за діапазон, не видати за нижчу октаву.
  let lag = 2;
  while (lag < maxLag && normalized[lag] >= options.yinThreshold) lag++;
  while (lag < maxLag && normalized[lag + 1] < normalized[lag]) lag++;
  if (lag >= maxLag) return null;

  const frequency = sampleRate / refineMinimum(difference, lag);
  if (frequency < options.minFrequency || frequency > options.maxFrequency) return null;
  return { frequency, clarity: 1 - normalized[lag] };
}

/** Медіанний фільтр: прибирає поодинокі викиди. */
export function createMedianFilter(size) {
  let values = [];
  return {
    push(value) {
      values.push(value);
      if (values.length > size) values.shift();
      const sorted = [...values].sort((a, b) => a - b);
      const middle = sorted.length >> 1;
      return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
    },
    reset() {
      values = [];
    },
  };
}

/** Гучність без постійного зсуву. */
export function rms(samples) {
  let mean = 0;
  for (const sample of samples) mean += sample;
  mean /= samples.length;

  let sum = 0;
  for (const sample of samples) sum += (sample - mean) ** 2;
  return Math.sqrt(sum / samples.length);
}

// Парабола через три точки дає положення мінімуму точніше за один семпл.
function refineMinimum(values, index) {
  // Нормування може зсунути мінімум на семпл, тому уточнюємо його.
  if (values[index - 1] < values[index]) index--;
  const left = values[index - 1];
  const center = values[index];
  const right = values[index + 1];
  const curvature = left - 2 * center + right;
  return curvature > 0 ? index + (left - right) / (2 * curvature) : index;
}
