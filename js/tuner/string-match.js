// Яка струна строю звучить: чиї обертони найкраще пояснюють вершини спектра. Чисті функції без DOM.

import { centsBetween } from './notes.js';

const sum = (values) => values.reduce((total, value) => total + value, 0);

/** Загальна гучність вершин. */
export const totalLevel = (peaks) => sum(peaks.map(({ level }) => level));

/** Вершини, що збігаються з обертонами frequency: [{ n, hz, level }]. */
function pickPartials(peaks, frequency, { toleranceHz }) {
  return peaks
    .map(({ hz, level }) => ({ n: Math.round(hz / frequency), hz, level }))
    .filter(({ n, hz }) => n > 0 && Math.abs(hz - n * frequency) <= toleranceHz);
}

/** Точна висота й частка гучності вершин, яку вона пояснює: { frequency, share }. null — обертонів немає. */
export function fitPitch(peaks, frequency, options) {
  const partials = pickPartials(peaks, frequency, options);
  if (!partials.length) return null;
  return {
    // Гучні й високі обертони визначають висоту точніше: так само їх зважує YIN.
    frequency: sum(partials.map(({ n, hz, level }) => level ** 2 * n * hz))
      / sum(partials.map(({ n, level }) => level ** 2 * n * n)),
    share: totalLevel(partials) / totalLevel(peaks),
  };
}

/** Скільки обертонів frequency (вище за основний тон) гучніші за overtoneLevel від найгучнішої з її вершин. */
export function countOvertones(peaks, frequency, options) {
  const partials = pickPartials(peaks, frequency, options);
  const loudest = Math.max(0, ...partials.map(({ level }) => level));
  return partials.filter(({ n, level }) => n > 1 && level >= options.overtoneLevel * loudest).length;
}

/**
 * Яка частка обертонів frequency — лише її власні: не кратні жодному з ratios, тобто не спільні з нотами
 * у стільки разів вищими. Перші skip найгучніших не рахуємо.
 */
function ownShare(peaks, frequency, ratios, skip, options) {
  const partials = pickPartials(peaks, frequency, options);
  const own = partials.filter(({ n }) => ratios.every((k) => n % k !== 0))
    .map(({ level }) => level).sort((a, b) => b - a);
  return sum(own.slice(skip)) / totalLevel(partials);
}

/** Нижча нота пояснює й обертони вищої, та без власних обертонів вона не звучить. Повертає ту, що звучить. */
function findSounding(peaks, lowest, strings, options) {
  const { rangeCents, maxRatio, maxAbove, minHigherShare, minOwnShare } = options;
  const isString = (frequency) => strings.some((target) => Math.abs(centsBetween(frequency, target)) <= rangeCents);
  const ratios = Array.from({ length: maxRatio - 1 }, (_, i) => maxRatio - i);
  const higherStrings = ratios.filter((k) => isString(lowest.frequency * k));
  // Один «власний» обертон може бути й відгуком іншої струни.
  if (higherStrings.length && ownShare(peaks, lowest.frequency, higherStrings, 1, options) < minOwnShare) {
    const fits = higherStrings.map((k) => fitPitch(peaks, lowest.frequency * k, options))
      .filter((fit) => fit?.share >= minHigherShare * lowest.share);
    // Знайдена теж може лише пояснювати обертони ще вищої: D2 → D3 → D4 в Open G.
    if (fits.length) return findSounding(peaks, fits.reduce((a, b) => (b.share > a.share ? b : a)), strings, options);
  }
  // Вищої ноти в строї немає, але це може бути дуже розстроєна струна: тоді віримо й одному обертону.
  const highest = Math.max(...strings) * maxAbove;
  const ratio = ratios.find((k) => lowest.frequency * k <= highest
    && ownShare(peaks, lowest.frequency, [k], 0, options) < minOwnShare);
  return (ratio && fitPitch(peaks, lowest.frequency * ratio, options)) || lowest;
}

/**
 * Струна, що найкраще пояснює вершини: { frequency, share }. strings — частоти строю, Гц, струна може бути
 * розстроєна до rangeCents. measured — висота з інших вимірів або null: струна, розстроєна ще більше,
 * має пояснювати помітно більше за решту. null — вирішити не вдалося.
 */
export function matchString(peaks, strings, measured, options) {
  const { rangeCents, minShare, clearLead } = options;
  let best = null;
  for (const target of strings) {
    for (const { hz } of peaks) {
      const near = hz / Math.max(1, Math.round(hz / target));
      if (Math.abs(centsBetween(near, target)) > rangeCents) continue;
      const fit = fitPitch(peaks, near, options);
      if (fit && (!best || fit.share > best.share)) best = fit;
    }
  }
  const other = measured && fitPitch(peaks, measured, options);
  if (other && other.share > (best?.share ?? 0) + clearLead) best = other;
  if (!best || best.share < minShare) return null;
  return findSounding(peaks, best, strings, options);
}
