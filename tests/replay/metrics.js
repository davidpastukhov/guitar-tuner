// Метрики з docs/tuner-recordings.md, розділ 2: що показав тюнер проти розмітки запису. Чисті функції.

import { cents as centsOf, median, percentile } from './dsp.js';

/** Межі, від яких залежать метрики. */
export const RULES = {
  startSeconds: 0.06, // раніше після удару тюнер ще нічого не мусить показувати
  oldSeconds: 0.3, // стільки після удару попередня струна на екрані — ще не помилка
  switchSeconds: 0.5, // зміна ноти пізніше за стільки після удару — зайва
  steadyFrom: 0.6, // відрізок стійкого звуку після удару, с
  steadyTo: 1.6,
  minSteadyFrames: 20,
  loudSeconds: 0.5, // сильний удар: перші пів секунди
  // Старт у червоному — лише після очікування тюнера після удару (ATTACK.settleMs, 120 мс) і ще двох кадрів:
  // доти на екрані ще попередній звук (на частих щипках чи кілку він і справді міг бути в червоному).
  redFromSeconds: 0.15,
  inTuneCents: 5, // струна в строї
  redCents: 15, // далі — червоне (SPEC, п. 6)
  redHeldSeconds: 0.3, // стільки поспіль у червоному, коли струна в строї, — «застигло в червоному»
  // Плавність: після удару (settleSeconds) показані центи мають іти за справжньою висотою.
  settleSeconds: 0.3,
  movingCentsPerSecond: 10, // справжня висота змінюється хоч так швидко — крутять кілок (або звук пливе, згасаючи)
  freezeSeconds: 0.25, // показ не змінюється стільки,
  freezeCents: 5, // а справжня висота за цей час зсунулась хоч на стільки — застигання
  jumpCents: 5, // показ за один кадр зсунувся хоч на стільки й на стільки більше, ніж справжня висота, — стрибок
};

/** Цілі з docs/tuner-recordings.md. value(m) — число з підсумку; ok(m) — чи досягнуто. */
export const TARGETS = [
  { id: 'wrong', name: 'Не та струна в «Авто»', goal: '0',
    ok: (m) => m.counted > 0 && m.wrongStrikes === 0,
    text: (m) => `${m.wrongStrikes} з ${m.counted} ударів (${pct(m.wrongFrames, m.shownFrames)} кадрів)${top(m.wrongAs)}` },
  { id: 'switches', name: 'Зайві перемикання ноти між ударами', goal: '0',
    ok: (m) => m.counted > 0 && m.extraSwitches.length === 0, text: (m) => `${m.extraSwitches.length}` },
  { id: 'latency', name: 'Від удару до правильної ноти', goal: '≤ 0,3 с (90 % ударів), пропущених 0',
    ok: (m) => m.latencies.length > 0 && percentile(m.latencies, 0.9) <= 0.3 && m.missed === 0,
    text: (m) => (m.latencies.length
      ? `медіана ${sec(median(m.latencies))}, 90 % — ${sec(percentile(m.latencies, 0.9))}, пропущено ${m.missed}`
      : `немає даних, пропущено ${m.missed}`) },
  { id: 'spread', name: 'Розкид центів на стійкому звуці', goal: '≤ 1 цент',
    ok: (m) => m.spreads.length > 0 && median(m.spreads) <= 1,
    text: (m) => (m.spreads.length
      ? `медіана ${fix(median(m.spreads))}, 90 % — ${fix(percentile(m.spreads, 0.9))} (ударів: ${m.spreads.length})`
      : 'немає стійких ударів') },
  { id: 'loud', name: 'Сильний удар: не стрибає в червоне в перші 0,5 с', goal: '0',
    ok: (m) => m.loud.length > 0 && m.loud.every(({ jump }) => jump <= RULES.redCents),
    text: (m) => (m.loud.length
      ? `${m.loud.filter(({ jump }) => jump > RULES.redCents).length} з ${m.loud.length}, найбільше ${fix(Math.max(...m.loud.map(({ jump }) => jump)))} цента`
      : 'немає сильних ударів у строї') },
  { id: 'red', name: 'Червоне, коли струна в строї (усі удари)', goal: 'старт у червоному 0, застигань у червоному 0',
    ok: (m) => m.red.length > 0 && redStarts(m) === 0 && m.redHeld.episodes === 0,
    text: (m) => (m.red.length
      ? `старт у червоному: ${redStarts(m)} з ${m.red.length}, найбільше ${fix(Math.max(...m.red.map(({ jump }) => jump)))} цента; `
        + `застигло в червоному: ${m.redHeld.episodes} раз, ${fix(m.redHeld.seconds)} с`
      : 'немає ударів струни в строї') },
  { id: 'smooth', name: 'Плавність, коли висота змінюється (кілок, згасання)', goal: 'застигань 0, стрибків 0',
    ok: (m) => m.smooth.seconds > 0 && m.smooth.freezes === 0 && m.smooth.jumps === 0,
    text: (m) => (m.smooth.seconds
      ? `застигань ${m.smooth.freezes} (${fix(m.smooth.freezeSeconds)} с), стрибків ${m.smooth.jumps} на ${fix(m.smooth.seconds)} с; `
        + `відхилення від справжньої висоти — медіана ${fix(median(m.smooth.errors))}, 90 % — ${fix(percentile(m.smooth.errors, 0.9))}`
      : 'висота ніде не змінювалась') },
  { id: 'noise', name: 'Нота на шумах (запис 3)', goal: 'ніколи',
    ok: (m) => m.noise.checked > 0 && m.noise.episodes === 0,
    text: (m) => (m.noise.checked
      ? `${m.noise.episodes} раз, ${fix(m.noise.seconds)} с${Object.keys(m.noise.bySegment).length
        ? ': ' + Object.entries(m.noise.bySegment).map(([id, s]) => `${id} ${fix(s)} с`).join(', ') : ''}`
      : 'немає запису 3') },
  { id: 'error', name: 'Довідково: похибка центів на стійкому звуці', goal: '—', info: true,
    ok: () => true, text: (m) => (m.errors.length ? `медіана ${fix(median(m.errors))}, 90 % — ${fix(percentile(m.errors, 0.9))}` : '—') },
];

const redStarts = (m) => m.red.filter(({ jump }) => jump > RULES.redCents).length;
const pct = (part, total) => (total ? `${(100 * part / total).toFixed(1)} %` : '0 %');
const sec = (value) => `${value.toFixed(2).replace('.', ',')} с`;
const fix = (value) => value.toFixed(2).replace('.', ',');
const top = (counts) => {
  const list = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([pair, n]) => `${pair}: ${n}`);
  return list.length ? `; ${list.join(', ')}` : '';
};

export function emptyMeasure() {
  return {
    counted: 0, wrongStrikes: 0, wrongFrames: 0, shownFrames: 0, wrongAs: {}, extraSwitches: [], latencies: [], missed: 0,
    spreads: [], errors: [], loud: [], noise: { checked: 0, seconds: 0, episodes: 0, bySegment: {} }, problems: [],
    red: [], redHeld: { episodes: 0, seconds: 0 },
    smooth: { seconds: 0, freezes: 0, freezeSeconds: 0, jumps: 0, errors: [] },
  };
}

/** Додає measure b до a (для підсумку за інструментом). */
export function addMeasure(a, b) {
  a.counted += b.counted;
  a.wrongStrikes += b.wrongStrikes;
  a.wrongFrames += b.wrongFrames;
  a.shownFrames += b.shownFrames;
  for (const [pair, n] of Object.entries(b.wrongAs)) a.wrongAs[pair] = (a.wrongAs[pair] ?? 0) + n;
  a.extraSwitches.push(...b.extraSwitches);
  a.latencies.push(...b.latencies);
  a.missed += b.missed;
  a.spreads.push(...b.spreads);
  a.errors.push(...b.errors);
  a.loud.push(...b.loud);
  a.red.push(...b.red);
  a.redHeld.episodes += b.redHeld.episodes;
  a.redHeld.seconds += b.redHeld.seconds;
  for (const key of ['seconds', 'freezes', 'freezeSeconds', 'jumps']) a.smooth[key] += b.smooth[key];
  a.smooth.errors.push(...b.smooth.errors);
  a.problems.push(...(b.problems ?? []));
  a.noise.checked += b.noise.checked;
  a.noise.seconds += b.noise.seconds;
  a.noise.episodes += b.noise.episodes;
  for (const [id, s] of Object.entries(b.noise.bySegment)) a.noise.bySegment[id] = (a.noise.bySegment[id] ?? 0) + s;
  return a;
}

/** Перший кадр, не раніший за time. */
function frameAt(frames, time) {
  let low = 0;
  let high = frames.time.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (frames.time[middle] < time) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** Справжня висота удару в мить time, Гц: з точок висоти, а поза ними — найближча. */
function truthAt(strike, time) {
  const { track } = strike;
  if (!track.length) return strike.steadyHz;
  if (time <= track[0].time) return track[0].hz;
  for (let i = 1; i < track.length; i++) {
    if (time <= track[i].time) {
      const ratio = (time - track[i - 1].time) / (track[i].time - track[i - 1].time);
      return track[i - 1].hz * (track[i].hz / track[i - 1].hz) ** ratio;
    }
  }
  return track.at(-1).hz;
}

const std = (values) => {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length);
};

/**
 * Метрики одного запису. frames — від runTuner; info — від describe; strikes — від labelStrikes (записи 1–2);
 * onsets — усі удари; segments — від noiseSegments (запис 3).
 */
export function measureFile(frames, { take, notes, targets, frameHz }, { strikes = [], onsets = [], segments = [] }) {
  const m = emptyMeasure();
  const { index, cents, time } = frames;
  if (take === '3-noise') {
    for (const segment of segments) {
      if (!segment.count) continue;
      m.noise.checked++;
      let wasShown = false;
      for (let n = frameAt(frames, segment.from); n < time.length && time[n] < segment.to; n++) {
        const isShown = index[n] >= 0;
        if (isShown) {
          m.noise.seconds += 1 / frameHz;
          m.noise.bySegment[segment.id] = (m.noise.bySegment[segment.id] ?? 0) + 1 / frameHz;
          if (!wasShown) {
            m.noise.episodes++;
            m.problems.push({ time: time[n], text: `нота на шумі (${segment.id}): ${notes[index[n]]}` });
          }
        }
        wasShown = isShown;
      }
    }
    return m;
  }

  for (const strike of strikes) {
    if (strike.doubt || strike.string === null) continue;
    m.counted++;
    const first = frameAt(frames, strike.time);
    const shownBefore = first > 0 ? index[first - 1] : -1;
    let latency = null;
    let wrong = 0;
    const shownWrong = [];
    for (let n = first; n < time.length && time[n] < strike.end; n++) {
      const elapsed = time[n] - strike.time;
      if (elapsed < RULES.startSeconds || index[n] < 0) continue;
      m.shownFrames++;
      if (index[n] === strike.string) {
        latency ??= elapsed;
      } else if (!(index[n] === shownBefore && elapsed < RULES.oldSeconds)) {
        wrong++;
        shownWrong.push(index[n]);
        const pair = `${notes[strike.string]} → ${notes[index[n]]}`;
        m.wrongAs[pair] = (m.wrongAs[pair] ?? 0) + 1;
      }
    }
    m.wrongFrames += wrong;
    if (wrong) {
      m.wrongStrikes++;
      m.problems.push({ time: strike.time, text: `не та струна: ${notes[strike.string]} → ${[...new Set(shownWrong)].map((i) => notes[i]).join(', ')}, ${wrong} кадрів` });
    }
    if (latency === null) {
      m.missed++;
      m.problems.push({ time: strike.time, text: `${notes[strike.string]} не показано` });
    }
    else {
      m.latencies.push(latency);
      if (latency > 0.3) m.problems.push({ time: strike.time, text: `${notes[strike.string]} показано лише за ${latency.toFixed(2)} с` });
    }

    // Стійкий звук: розкид показаних центів і похибка відносно справжньої висоти.
    const steady = [];
    const errors = [];
    const steadyEnd = Math.min(strike.time + RULES.steadyTo, strike.end - 0.1);
    for (let n = frameAt(frames, strike.time + RULES.steadyFrom); n < time.length && time[n] < steadyEnd; n++) {
      if (index[n] !== strike.string) continue;
      steady.push(cents[n]);
      errors.push(Math.abs(cents[n] - centsOf(truthAt(strike, time[n]), targets[strike.string])));
    }
    if (steady.length >= RULES.minSteadyFrames) {
      if (strike.isStable) m.spreads.push(std(steady));
      m.errors.push(median(errors));
    }

    // Сильний удар струни в строї: тюнер не має показати червоне, поки висота встоюється.
    if (strike.strength === 'loud' && Math.abs(strike.cents) <= RULES.inTuneCents) {
      let jump = 0;
      for (let n = first; n < time.length && time[n] < Math.min(strike.end, strike.time + RULES.loudSeconds); n++) {
        if (index[n] === strike.string) jump = Math.max(jump, Math.abs(cents[n]));
      }
      m.loud.push({ time: strike.time, jump });
      if (jump > RULES.redCents) m.problems.push({ time: strike.time, text: `сильний удар: ${notes[strike.string]} до ${jump.toFixed(1)} цента` });
    }
    measureRedAndSmooth(m, frames, strike, notes[strike.string], targets[strike.string], frameHz);
  }

  // Зміна показаної ноти без свіжого удару.
  const onsetTimes = onsets.map(({ time: t }) => t);
  let lastShown = -1;
  let o = 0;
  for (let n = 0; n < time.length; n++) {
    if (index[n] < 0) continue;
    if (lastShown >= 0 && index[n] !== lastShown) {
      while (o < onsetTimes.length && onsetTimes[o] <= time[n]) o++;
      const lastOnset = o > 0 ? onsetTimes[o - 1] : -Infinity;
      if (time[n] - lastOnset > RULES.switchSeconds) {
        m.extraSwitches.push({ time: time[n], from: notes[lastShown], to: notes[index[n]] });
        m.problems.push({ time: time[n], text: `перемикання без удару: ${notes[lastShown]} → ${notes[index[n]]}` });
      }
    }
    lastShown = index[n];
  }
  return m;
}

/**
 * Червоне, коли струна в строї, і плавність показу відносно справжньої висоти (strike.track) для одного удару.
 * - Старт у червоному: найбільші показані центи від RULES.redFromSeconds до RULES.loudSeconds після удару, якщо струна
 *   в строї (будь-якої сили удару), — лише в кадрах, де справжня висота в цю мить теж у строї. Удар, висота якого відома лише з однієї точки розмітки (own, короткий щипок), не
 *   рахується: одна точка може розходитися з висотою звуку на 10–30 центів, і «в строї» — ненадійно.
 * - Застигло в червоному: та струна показана в червоному RULES.redHeldSeconds поспіль, хоча справжня висота в строї.
 * - Застигання: показ не змінюється RULES.freezeSeconds і довше, а справжня висота зсунулась на RULES.freezeCents.
 * - Стрибок: показ за кадр зсунувся на RULES.jumpCents і на стільки ж більше, ніж справжня висота (після RULES.settleSeconds від удару).
 * - Відхилення: |показ − справжня|, поки справжня висота змінюється (кілок, згасання).
 */
function measureRedAndSmooth(m, frames, strike, note, target, frameHz) {
  const { index, cents, time } = frames;
  const isOnePoint = strike.own && strike.track.length < 2;
  if (Math.abs(strike.cents) <= RULES.inTuneCents && !isOnePoint) {
    let jump = 0;
    const to = Math.min(strike.end, strike.time + RULES.loudSeconds);
    for (let n = frameAt(frames, strike.time + RULES.redFromSeconds); n < time.length && time[n] < to; n++) {
      // Лише поки справжня висота в цю мить теж у строї: кілок чи щипок, що «пливе» вгору, — червоне по праву.
      const truth = centsOf(truthAt(strike, time[n]), target);
      if (index[n] === strike.string && Math.abs(truth) <= RULES.inTuneCents) jump = Math.max(jump, Math.abs(cents[n]));
    }
    m.red.push({ time: strike.time, jump });
    if (jump > RULES.redCents) m.problems.push({ time: strike.time, text: `старт у червоному: ${note} до ${jump.toFixed(1)} цента` });
  }
  const { track } = strike;
  if (!track.length) return;
  const truthFrom = track[0].time - 0.15;
  const truthTo = track.at(-1).time + 0.15;
  const truthCents = (t) => centsOf(truthAt(strike, t), target);
  const dt = 1 / frameHz;
  let redRun = 0;
  let previous = null; // { shown, truth } попереднього кадру, що рахується
  let freeze = null; // { from, truth, length }
  let jumps = 0;
  const closeRed = (at) => {
    if (redRun >= RULES.redHeldSeconds) {
      m.redHeld.episodes++;
      m.redHeld.seconds += redRun;
      m.problems.push({ time: at - redRun, text: `застигло в червоному: ${note}, ${redRun.toFixed(2)} с, хоча струна в строї` });
    }
    redRun = 0;
  };
  const closeFreeze = (truth) => {
    if (freeze && freeze.length >= RULES.freezeSeconds && Math.abs(truth - freeze.truth) >= RULES.freezeCents) {
      m.smooth.freezes++;
      m.smooth.freezeSeconds += freeze.length;
      m.problems.push({ time: freeze.from, text: `застигання: ${note}, ${freeze.length.toFixed(2)} с, справжня висота зсунулась на ${Math.abs(truth - freeze.truth).toFixed(1)} цента` });
    }
    freeze = null;
  };
  for (let n = frameAt(frames, strike.time + RULES.startSeconds); n < time.length && time[n] < strike.end; n++) {
    const t = time[n];
    const valid = index[n] === strike.string && t >= truthFrom && t <= truthTo;
    const truth = valid ? truthCents(t) : null;
    if (valid && Math.abs(truth) <= RULES.inTuneCents && Math.abs(cents[n]) > RULES.redCents) redRun += dt;
    else closeRed(t);
    if (!valid || t < strike.time + RULES.settleSeconds) {
      closeFreeze(previous?.truth ?? 0);
      previous = null;
      continue;
    }
    const rate = Math.abs(truthCents(t + 0.1) - truthCents(t - 0.1)) / 0.2;
    if (rate >= RULES.movingCentsPerSecond) {
      m.smooth.seconds += dt;
      m.smooth.errors.push(Math.abs(cents[n] - truth));
    }
    if (previous) {
      // Стрибок — ривок самого показу. Показ, що стоїть чи повзе, коли висота змінюється швидко (кілок), — це
      // відставання: його рахують застигання й відхилення, а не стрибки.
      const shift = cents[n] - previous.shown;
      if (Math.abs(shift) >= RULES.jumpCents && Math.abs(shift - (truth - previous.truth)) >= RULES.jumpCents) jumps++;
      if (cents[n] === previous.shown) {
        freeze ??= { from: t - dt, truth: previous.truth, length: dt };
        freeze.length += dt;
      } else {
        closeFreeze(previous.truth);
      }
    }
    previous = { shown: cents[n], truth };
  }
  closeRed(strike.end);
  closeFreeze(previous?.truth ?? 0);
  if (jumps) {
    m.smooth.jumps += jumps;
    m.problems.push({ time: strike.time, text: `стрибки показу: ${note}, ${jumps}` });
  }
}

/** Таблиця Markdown: метрика × інструмент. measures — { інструмент: measure }. */
export function toMarkdown(measures) {
  const names = Object.keys(measures);
  const lines = [`| Метрика | Ціль | ${names.join(' | ')} |`, `|---|---|${names.map(() => '---|').join('')}`];
  for (const target of TARGETS) {
    const cells = names.map((name) => {
      const m = measures[name];
      return `${target.info ? '' : target.ok(m) ? '✅ ' : '❌ '}${target.text(m).replaceAll('|', '\\|')}`;
    });
    lines.push(`| ${target.name} | ${target.goal} | ${cells.join(' | ')} |`);
  }
  return lines.join('\n');
}
