// Розмітка запису без людини: що це за запис, де удари, яка струна й яка в неї справжня висота,
// які відрізки запису 3 — шуми. Чисті функції; з тюнером спільні лише дані строїв і notes.js.

import { centsBetween, nearestIndex, noteFrequency } from '../../js/tuner/notes.js';
import { INSTRUMENTS } from '../../js/tuner/tunings.js';
import {
  bandPower, cents, envelope, fft, findFundamental, gainedSpectrum, harmonicShare, median, nextPow2, percentile,
  powerSpectrum, refineFundamental,
} from './dsp.js';

export const TAKE_IDS = ['1-strings', '2-tuning', '3-noise'];

/** Параметри розмітки. Змінювати, лише якщо самоперевірка (tests/replay-check.html) лишається зеленою. */
export const LABEL = {
  hopSeconds: 0.01, // крок пошуку ударів
  minGapSeconds: 0.15, // ближчі удари — це той самий удар
  minAboveFloor: 3, // удар гучніший за тишу запису щонайменше в стільки разів
  minShare: 0.4, // обертони знайденої висоти мають пояснювати таку частку того, що додалося від удару
  minGained: 0.12, // від удару має додатися хоч така частка звуку
  farCents: 80, // запис 1: струна далі від строю — сумнівно
  nearCents: 150, // висота, ближча до струни строю, переважає кратну
  trackSeconds: 0.3, // вікно для точної висоти
  trackHopSeconds: 0.1,
  steadyFrom: 0.6, // усталена висота — за цей відрізок після удару, с
  steadyTo: 1.6,
  stableCents: 4, // висота на усталеному відрізку змінюється не більше — звук стійкий
  afterChordSeconds: 1.5, // запис 3: після акорду нота ще справжня
  // Не удар: гучність після (0,03–0,2 с) не зросла відносно 0,12 с до — глушіння, дотик пальця перед щипком.
  // Зросла менше ніж у weakRise раз і нової струни не чути — кілок крутять, поки струна звучить.
  // На записах david: удари — від 11 раз (повторний щипок, що ще звучить, — від 4), глушіння — до 1,3, кілок — до 2,5.
  minRise: 1,
  weakRise: 2.5,
  octaveShare: 0.6, // висота вдвічі (втричі) вища, біля струни строю, пояснює хоч таку частку того, що знайдена
};

/** Що за запис: { instrument, kind, take, notes, targets, frameHz, steps }. name — шлях або назва файлу. */
export function describe(meta, name) {
  const file = name.split('/').pop();
  const folder = name.split('/').slice(-2, -1)[0];
  const take = meta?.take ?? TAKE_IDS.find((id) => file.includes(`_${id}`)) ?? null;
  const instrument = meta?.instrument ?? (file.includes('_') ? file.split('_')[0] : folder) ?? 'unknown';
  const kind = meta?.kind ?? (/uke|укул/i.test(instrument) ? 'ukulele' : 'guitar');
  const data = INSTRUMENTS.find(({ id }) => id === kind) ?? INSTRUMENTS[0];
  const notes = meta?.notes ?? (data.tunings.find(({ id }) => id === meta?.tuning) ?? data.tunings[0]).notes;
  const a4 = meta?.a4 ?? 440;
  return {
    instrument, kind, take, notes, targets: notes.map((note) => noteFrequency(note, a4)),
    frameHz: meta?.frameHz ?? 60, steps: meta?.steps ?? null, phone: meta?.phone ?? '',
  };
}

/** Удари: [{ time (с), level (RMS одразу після удару) }]. Шукаємо за спектральним потоком і гучністю. */
export function findOnsets(samples, sampleRate) {
  const hop = Math.round(LABEL.hopSeconds * sampleRate);
  const size = nextPow2(0.04 * sampleRate);
  const count = Math.floor(samples.length / hop);
  const minBin = Math.ceil(40 / (sampleRate / size));
  const maxBin = Math.floor(5000 / (sampleRate / size));
  const bins = maxBin - minBin + 1;
  const magnitudes = new Float32Array(count * bins);
  const window = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / size));
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  for (let n = 0; n < count; n++) {
    const end = (n + 1) * hop;
    for (let i = 0; i < size; i++) {
      const at = end - size + i;
      re[i] = at >= 0 && at < samples.length ? samples[at] * window[i] : 0;
      im[i] = 0;
    }
    fft(re, im);
    for (let k = 0; k < bins; k++) magnitudes[n * bins + k] = Math.hypot(re[minBin + k], im[minBin + k]);
  }
  // Тихіше за типовий рівень шуму — не рахуємо: інакше тремтіння шуму дає «удари».
  const eps = 2 * percentile(magnitudes.filter((_, i) => i % 7 === 0), 0.5) + 1e-9;
  const flux = new Float32Array(count);
  for (let n = 2; n < count; n++) {
    let sum = 0;
    for (let k = 0; k < bins; k++) {
      const rise = Math.log(magnitudes[n * bins + k] + eps) - Math.log(magnitudes[(n - 2) * bins + k] + eps);
      if (rise > 0) sum += rise;
    }
    flux[n] = sum / bins;
  }
  const level = envelope(samples, hop, Math.round(0.02 * sampleRate));
  const floor = Math.max(percentile(level, 0.1), 1e-5);
  const strong = percentile(flux, 0.99);

  const found = [];
  const radius = Math.round(0.5 / LABEL.hopSeconds);
  for (let n = 3; n < count - 3; n++) {
    if (flux[n] < flux[n - 1] || flux[n] < flux[n + 1] || flux[n] < flux[n - 2] || flux[n] < flux[n + 2]) continue;
    const around = flux.slice(Math.max(0, n - radius), n + radius);
    const threshold = 1.5 * median(around) + 0.08 * strong;
    if (flux[n] < threshold) continue;
    const after = Math.max(...level.slice(n, n + 8));
    if (after < floor * LABEL.minAboveFloor) continue;
    const previous = found.at(-1);
    const time = refineOnset(samples, sampleRate, (n + 1) * hop - size / 2);
    if (previous && time - previous.time < LABEL.minGapSeconds) {
      if (after > previous.level) Object.assign(previous, { level: after });
      continue;
    }
    found.push({ time, level: after, flux: flux[n] });
  }
  for (const onset of found) {
    const at = onset.time * sampleRate;
    const before = rmsOf(samples, at - 0.12 * sampleRate, at - 0.01 * sampleRate);
    onset.rise = rmsOf(samples, at + 0.03 * sampleRate, at + 0.2 * sampleRate) / Math.max(before, floor);
  }
  return { onsets: found, floor, level, hopSeconds: hop / sampleRate };
}

// Точніше: перший семпл, після якого гучність за 5 мс уже вдвічі більша, ніж перед ударом.
function refineOnset(samples, sampleRate, around) {
  const step = Math.round(0.0025 * sampleRate);
  const size = Math.round(0.005 * sampleRate);
  const from = Math.max(size, Math.round(around - 0.06 * sampleRate));
  const to = Math.min(samples.length, Math.round(around + 0.04 * sampleRate));
  const rmsAt = (end) => {
    let sum = 0;
    for (let i = end - size; i < end; i++) sum += samples[i] ** 2;
    return Math.sqrt(sum / size);
  };
  const before = [];
  for (let end = Math.max(size, from - Math.round(0.1 * sampleRate)); end < from; end += step) before.push(rmsAt(end));
  const base = (before.length ? median(before) : 0) + 1e-6;
  for (let end = from; end < to; end += step) {
    if (rmsAt(end) > 2 * base) return (end - size) / sampleRate;
  }
  return around / sampleRate;
}

/**
 * Висота звуку після удару: точки { time, hz } кожні trackHopSeconds, доки звук чути, але не далі until.
 * Кожна наступна — біля попередньої: так видно, як струну підкручують кілком.
 */
function trackPitch(samples, sampleRate, start, until, hz, floor) {
  const points = [];
  const length = LABEL.trackSeconds * sampleRate;
  for (let t = start; t + LABEL.trackSeconds <= until; t += LABEL.trackHopSeconds) {
    const from = t * sampleRate;
    const rms = rmsOf(samples, from, from + length);
    // Звук згас до рівня тиші.
    if (rms < floor * 1.5) break;
    const spectrum = powerSpectrum(samples, sampleRate, from, from + length, { pad: 4, maxHz: 8 * hz + 100 });
    const next = refineFundamental(spectrum, hz, { toleranceCents: 35 });
    if (!next) break;
    hz = next;
    points.push({ time: t + LABEL.trackSeconds / 2, hz });
  }
  return points;
}

/**
 * Удари записів 1 і 2 з висотою: [{ time, end, level, clipped, string, hz, cents, steadyHz, isStable, track,
 * strength, doubt }]. doubt — чому удар сумнівний (тоді він не рахується) або null.
 * Події, що не є ударами (глушіння, дотик, кілок), позначаються в onsets як ignored (причина) і пропускаються:
 * вони не обривають звучання попереднього удару.
 */
export function labelStrikes(samples, sampleRate, info, { onsets, floor }) {
  const first = labelEach(samples, sampleRate, info, onsets, floor);
  const kept = [];
  let previous = null;
  first.forEach((strike, i) => {
    const onset = onsets[i];
    delete onset.ignored;
    const rise = onset.rise ?? Infinity;
    let reason = null;
    if (rise < LABEL.minRise) reason = 'гучність не зросла: глушіння чи дотик';
    else if (rise < LABEL.weakRise && (strike.string === null || strike.doubt)) reason = 'гучність майже не зросла, нової ноти немає';
    else if (rise < LABEL.weakRise && previous && strike.string === previous.string) reason = 'та сама струна звучить далі';
    if (reason) {
      onset.ignored = reason;
      return;
    }
    kept.push(onset);
    if (strike.string !== null) previous = strike;
  });
  const strikes = labelEach(samples, sampleRate, info, kept, floor);
  if (info.take === '1-strings') markStrength(strikes);
  return strikes;
}

function labelEach(samples, sampleRate, { take, targets }, onsets, floor) {
  const strikes = [];
  onsets.forEach((onset, i) => {
    const time = onset.time;
    const end = onsets[i + 1]?.time ?? samples.length / sampleRate;
    const previousEnd = (onsets[i - 1]?.time ?? -Infinity) + 0.05;
    const span = Math.min(0.4, end - time - 0.17);
    const strike = {
      time, end, level: onset.level, clipped: countClipped(samples, sampleRate, time, time + 0.3),
      string: null, hz: null, cents: null, steadyHz: null, isStable: false, track: [], strength: 'normal', doubt: null,
    };
    strikes.push(strike);
    if (span < 0.12) {
      strike.doubt = 'наступний удар надто близько';
      return;
    }
    const size = nextPow2(span * sampleRate * 2);
    const after = powerSpectrum(samples, sampleRate, (time + 0.12) * sampleRate, (time + 0.12 + span) * sampleRate, { size });
    const beforeFrom = Math.max(previousEnd, time - 0.02 - span);
    const before = powerSpectrum(samples, sampleRate, beforeFrom * sampleRate, (time - 0.02) * sampleRate, { size });
    // До удару вікно коротше (поруч попередній удар): потужність звідти занижена, тому трохи підсилюємо.
    const scale = Math.max(1, span / Math.max(0.02, time - 0.02 - beforeFrom));
    const gained = gainedSpectrum(after, { ...before, power: before.power.map((value) => value * scale) });
    const gainedShare = bandPower(gained, 50, 5000) / (bandPower(after, 50, 5000) || 1);
    let found = findFundamental(gained, { targets, nearCents: LABEL.nearCents });
    // Повторний щипок струни, що ще звучить: нового майже не додалося, але в самому звуці після удару
    // чітко чути ту саму струну, що й у попередньому ударі.
    const previous = strikes.at(-2);
    if ((!found || gainedShare < LABEL.minGained || found.share < LABEL.minShare) && previous?.string != null) {
      const direct = findFundamental(after, { targets, nearCents: LABEL.nearCents });
      if (direct && direct.share >= LABEL.minShare && nearestIndex(direct.hz, targets) === previous.string
        && Math.abs(centsBetween(direct.hz, previous.steadyHz)) < LABEL.nearCents) {
        found = direct;
        strike.repeated = true;
      }
    }
    if (!found || (gainedShare < LABEL.minGained && !strike.repeated)) {
      strike.doubt = 'від удару майже нічого не додалося';
      return;
    }
    if (found.share < LABEL.minShare) {
      strike.doubt = `неясна висота (${Math.round(found.share * 100)} %)`;
      return;
    }
    found = octaveUp(strike.repeated ? after : gained, found, targets);
    const hz = refineFundamental(after, found.hz) ?? found.hz;
    strike.track = trackPitch(samples, sampleRate, time + 0.12, end - 0.03, hz, floor);
    const steady = strike.track.filter((point) => point.time >= time + LABEL.steadyFrom && point.time <= time + LABEL.steadyTo);
    const early = strike.track.slice(0, 3);
    strike.steadyHz = median((steady.length ? steady : early.length ? early : [{ hz }]).map((point) => point.hz));
    strike.isStable = steady.length >= 3
      && Math.max(...steady.map((p) => cents(p.hz, strike.steadyHz))) - Math.min(...steady.map((p) => cents(p.hz, strike.steadyHz)))
        <= LABEL.stableCents;
    strike.hz = hz;
    strike.string = nearestIndex(strike.steadyHz, targets);
    strike.cents = centsBetween(strike.steadyHz, targets[strike.string]);
    strike.share = found.share;
    if (take === '1-strings' && Math.abs(strike.cents) > LABEL.farCents) {
      strike.doubt = `далеко від строю (${Math.round(strike.cents)} центів)`;
    } else if (Math.abs(strike.cents) > LABEL.nearCents) {
      strike.doubt = `далеко від будь-якої струни (${Math.round(strike.cents)} центів)`;
    }
  });
  return strikes;
}

function rmsOf(samples, from, to) {
  let sum = 0;
  let count = 0;
  for (let i = Math.max(0, Math.round(from)); i < Math.min(samples.length, Math.round(to)); i++, count++) sum += samples[i] ** 2;
  return count ? Math.sqrt(sum / count) : 0;
}

function countClipped(samples, sampleRate, from, to) {
  let count = 0;
  for (let i = Math.max(0, Math.round(from * sampleRate)); i < Math.min(samples.length, to * sampleRate); i++) {
    if (Math.abs(samples[i]) >= 0.99) count++;
  }
  return count;
}

// Запис 1: кожну струну грають тихо → нормально → дуже сильно. Сила — за гучністю серед ударів тієї самої струни підряд.
function markStrength(strikes) {
  const groups = [];
  for (const strike of strikes) {
    if (strike.string === null) continue;
    const group = groups.at(-1);
    if (group && group[0].string === strike.string) group.push(strike);
    else groups.push([strike]);
  }
  for (const group of groups) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) => a.level - b.level);
    const quietest = sorted[0];
    const loudest = sorted.at(-1);
    if (loudest.level < quietest.level * 1.6) continue; // різниці не чути: невідомо, який сильний
    quietest.strength = 'soft';
    loudest.strength = 'loud';
  }
  for (const strike of strikes) if (strike.clipped > 0) strike.strength = 'loud';
  // Струна пішла назад за порядком, а висота не дуже певна — можливо, розмітка помилилась.
  let last = null;
  for (const strike of strikes) {
    if (strike.string === null || strike.doubt) continue;
    if (last !== null && strike.string < last && strike.share < 0.6) strike.doubt = 'не за порядком і висота непевна';
    else last = strike.string;
  }
}

/** Запис 3: відрізки { id, from, to, count }; count — чи рахувати показану ноту помилкою. */
export function noiseSegments({ steps }, duration) {
  if (!steps?.length) return [{ id: 'all', from: 0, to: duration, count: true }];
  const segments = [];
  steps.forEach((step, i) => {
    const from = step.at;
    const to = steps[i + 1]?.at ?? Math.max(duration, step.at + step.seconds);
    const afterChord = steps[i - 1]?.id === 'chord';
    if (afterChord) {
      segments.push({ id: `${step.id} (акорд ще звучить)`, from, to: Math.min(to, from + LABEL.afterChordSeconds), count: false });
      if (to > from + LABEL.afterChordSeconds) segments.push({ id: step.id, from: from + LABEL.afterChordSeconds, to, count: step.count });
    } else {
      segments.push({ id: step.id, from, to, count: step.count && step.id !== 'chord' });
    }
  });
  return segments;
}

/**
 * Помилка на октаву вниз: висота далеко від усіх струн строю, а вдвічі (втричі) вища — біля струни й пояснює
 * звук майже так само (не менш ніж на LABEL.octaveShare від знайденої). Тоді береться вища.
 */
function octaveUp(spectrum, found, targets) {
  const isNear = (f) => targets.some((target) => Math.abs(cents(f, target)) <= LABEL.nearCents);
  if (isNear(found.hz)) return found;
  const total = bandPower(spectrum, 50, 5000);
  for (const k of [2, 3]) {
    const f = found.hz * k;
    const share = harmonicShare(spectrum, f, total);
    if (isNear(f) && share >= found.share * LABEL.octaveShare) return { hz: f, share };
  }
  return found;
}
