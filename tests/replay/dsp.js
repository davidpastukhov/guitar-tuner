// Обробка сигналу для розмітки записів: спектр, гучність, висота за обертонами. Чисті функції.
// Тут немає обмежень тюнера (вікно 85 мс, відповідь щокадру), тому висота точніша.

/** Швидке перетворення Фур'є на місці. Довжина — степінь двійки. */
export function fft(re, im) {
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
    const step = Math.PI / half;
    for (let k = 0; k < half; k++) {
      const c = Math.cos(step * k);
      const s = -Math.sin(step * k);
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

export const nextPow2 = (n) => 2 ** Math.ceil(Math.log2(Math.max(2, n)));
export const cents = (f, ref) => 1200 * Math.log2(f / ref);

/**
 * Спектр потужності відрізка [from, to) семплів із вікном Ганна, доповнений нулями в pad разів:
 * { power (Float64Array), step (Гц на бін) }. Відрізок за межами запису обрізається.
 */
export function powerSpectrum(samples, sampleRate, from, to, { pad = 2, maxHz = 6000, size = 0 } = {}) {
  from = Math.max(0, Math.round(from));
  to = Math.min(samples.length, Math.round(to));
  const length = Math.max(0, to - from);
  // size — щоб спектри різних відрізків можна було віднімати один від одного.
  size = Math.max(size, nextPow2(Math.max(length, 64) * pad));
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  let mean = 0;
  for (let i = 0; i < length; i++) mean += samples[from + i];
  mean /= length || 1;
  for (let i = 0; i < length; i++) {
    re[i] = (samples[from + i] - mean) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / length));
  }
  fft(re, im);
  const step = sampleRate / size;
  const bins = Math.min(size / 2, Math.ceil(maxHz / step) + 2);
  const power = new Float64Array(bins);
  // Нормування: синус амплітуди a дає вершину a²/4·(сума вікна)²; ділимо, щоб не залежало від довжини.
  const norm = 4 / (length / 2) ** 2;
  for (let i = 0; i < bins; i++) power[i] = (re[i] ** 2 + im[i] ** 2) * norm;
  return { power, step };
}

/** Що додалося у спектрі after відносно before (той самий розмір): потужність, не менша за нуль. */
export function gainedSpectrum(after, before) {
  const power = after.power.map((value, i) => {
    // Сусідні біни: висота могла ледь зсунутися.
    const old = Math.max(before.power[i - 1] ?? 0, before.power[i], before.power[i + 1] ?? 0);
    return Math.max(0, value - old);
  });
  return { power, step: after.step };
}

/** Сума потужності в межах [fromHz, toHz]. */
export function bandPower({ power, step }, fromHz, toHz) {
  let sum = 0;
  for (let i = Math.max(0, Math.floor(fromHz / step)); i <= Math.min(power.length - 1, Math.ceil(toHz / step)); i++) sum += power[i];
  return sum;
}

/** Вершина біля hz (у межах ±toleranceCents): { hz, power } — уточнена параболою; power — сума головної пелюстки. */
export function peakNear({ power, step }, hz, toleranceCents) {
  const spread = Math.max(2, hz * (2 ** (toleranceCents / 1200) - 1) / step);
  const from = Math.max(1, Math.floor(hz / step - spread));
  const to = Math.min(power.length - 2, Math.ceil(hz / step + spread));
  let best = -1;
  for (let i = from; i <= to; i++) if (best < 0 || power[i] > power[best]) best = i;
  if (best < 0 || power[best] <= 0) return null;
  const [a, b, c] = [power[best - 1], power[best], power[best + 1]].map((value) => Math.log(value + 1e-30));
  const curvature = a - 2 * b + c;
  const offset = curvature < 0 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * curvature))) : 0;
  return { hz: (best + offset) * step, power: power[best - 1] + power[best] + power[best + 1] };
}

/** Яку частку потужності в [minHz, maxHz] пояснюють обертони f (до maxHz, не більше maxHarmonics). */
export function harmonicShare(spectrum, f, total, { minHz = 50, maxHz = 5000, maxHarmonics = 12, toleranceCents = 20 } = {}) {
  let sum = 0;
  for (let k = 1; k <= maxHarmonics && k * f <= maxHz; k++) {
    if (k * f < minHz) continue;
    sum += peakNear(spectrum, k * f, toleranceCents)?.power ?? 0;
  }
  return total > 0 ? sum / total : 0;
}

/**
 * Основний тон за обертонами в спектрі: { hz, share } або null.
 * Обертони нижчої в m разів ноти пояснюють і обертони вищої, тому з кількох кратних кандидатів береться
 * найвищий, що пояснює майже стільки ж (не більше ніж на slack менше). targets — частоти струн строю:
 * тоді серед таких кандидатів спершу ті, що ближчі до струни, ніж на nearCents.
 */
export function findFundamental(spectrum, {
  minHz = 60, maxHz = 1100, slack = 0.03, targets = null, nearCents = 150, ...options
} = {}) {
  const total = bandPower(spectrum, options.minHz ?? 50, options.maxHz ?? 5000);
  if (!(total > 0)) return null;
  const grid = [];
  for (let c = 0; ; c += 10) {
    const f = minHz * 2 ** (c / 1200);
    if (f > maxHz) break;
    grid.push({ f, share: harmonicShare(spectrum, f, total, options) });
  }
  const peaks = grid.filter((item, i) => item.share > 0
    && item.share >= (grid[i - 1]?.share ?? 0) && item.share >= (grid[i + 1]?.share ?? 0));
  if (!peaks.length) return null;
  const best = peaks.reduce((a, b) => (b.share > a.share ? b : a));
  const multiples = peaks.filter((peak) => {
    const ratio = peak.f / best.f;
    const m = Math.round(ratio);
    return m >= 1 && Math.abs(cents(ratio, m)) < 30 && peak.share >= best.share - slack;
  });
  const isNear = (f) => targets.some((target) => Math.abs(cents(f, target)) <= nearCents);
  const near = targets ? multiples.filter((peak) => isNear(peak.f)) : [];
  const chosen = (near.length ? near : multiples).reduce((a, b) => (b.f > a.f ? b : a));
  return { hz: refineFundamental(spectrum, chosen.f) ?? chosen.f, share: chosen.share };
}

/**
 * Точна висота біля f: зважене середнє f_k / k за найсильнішими першими обертонами. null — обертонів не видно.
 * Нижчі обертони важать більше: у жорсткої струни вищі трохи завищені.
 */
export function refineFundamental(spectrum, f, { harmonics = 6, toleranceCents = 40 } = {}) {
  let weight = 0;
  let sum = 0;
  const found = [];
  for (let k = 1; k <= harmonics; k++) {
    const peak = peakNear(spectrum, k * f, toleranceCents);
    if (peak) found.push({ k, ...peak });
  }
  if (!found.length) return null;
  const loudest = Math.max(...found.map(({ power }) => power));
  for (const { k, hz, power } of found) {
    if (power < loudest * 0.01) continue;
    const w = power / k ** 2;
    weight += w;
    sum += w * hz / k;
  }
  return weight > 0 ? sum / weight : null;
}

/** Гучність (RMS) кроками hop семплів у вікні size: Float32Array. */
export function envelope(samples, hop, size) {
  const count = Math.floor(samples.length / hop);
  const result = new Float32Array(count);
  for (let n = 0; n < count; n++) {
    const end = Math.min(samples.length, (n + 1) * hop);
    const start = Math.max(0, end - size);
    let sum = 0;
    for (let i = start; i < end; i++) sum += samples[i] * samples[i];
    result[n] = Math.sqrt(sum / Math.max(1, end - start));
  }
  return result;
}

export function percentile(values, p) {
  if (!values.length) return null;
  const sorted = Float64Array.from(values).sort();
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))];
}

export const median = (values) => percentile(values, 0.5);
