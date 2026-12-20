// Щипки з відгуком інших струн, шумом і слабким мікрофоном — крізь увесь ланцюжок тюнера.
// Чисті функції: той самий seed — той самий звук.

import { PLUCK } from '../js/config.js';
import { addBody, addRoom } from '../js/sound/body.js';
import { renderString } from '../js/sound/string.js';
import { centsBetween, nearestIndex, noteFrequency } from '../js/tuner/notes.js';
import { rms } from '../js/tuner/pitch.js';

const RATE = 48000;
const SIZE = 4096;
const HOP = 800; // 60 кадрів за секунду
const OLD_MS = 250; // стільки після щипка попередня струна на екрані — ще не помилка
const WRONG_CENTS = 150; // далі від струни — хибна висота
const LEVEL_SECONDS = 0.15; // за цей час після щипка міряємо його гучність

const gainOf = (db) => 10 ** (db / 20);

/** Випадкові числа 0…1, однакові для того самого seed. */
function createRandom(seed) {
  let state = (seed * 7919 + 12345) % 2147483647;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

/** Звук струни з моменту щипка. shape — { position, hz } або { harmonics } для простого тону. */
function renderNote({ frequency, timbre, seconds, shape }) {
  const length = Math.round(seconds * RATE);
  if (shape.harmonics) {
    const output = new Float32Array(length);
    shape.harmonics.forEach((level, at) => {
      const n = at + 1;
      const w = 2 * Math.PI * frequency * n / RATE;
      const decay = 6.9 / (8 * (frequency / 110) ** -0.4 * RATE) * (1 + 0.15 * at);
      for (let i = 0; i < length; i++) {
        output[i] += level * Math.sin(w * i + at * 0.7) * Math.exp(-decay * i) * Math.min(1, i / 100);
      }
    });
    return output;
  }
  const { string, body, room } = PLUCK.timbres[timbre];
  const base = PLUCK.plucks[PLUCK.defaultPluck];
  const pluck = { ...base, softness: shape.hz ? { value: shape.hz, atHz: 1, power: 0 } : base.softness };
  const dry = renderString({
    frequency, sampleRate: RATE, length, pluck, string: { ...string, position: shape.position ?? string.position },
  });
  return Float32Array.from(addRoom(addBody(dry, RATE, body, pluck.knock), RATE, room));
}

const cache = new Map();
function getNote(options) {
  const key = JSON.stringify(options);
  if (!cache.has(key)) {
    if (cache.size > 60) cache.clear();
    cache.set(key, renderNote(options));
  }
  return cache.get(key);
}

/** Мікрофон телефона: зрізає частоти нижче hz (order — порядок фільтра), peak — його резонанс. */
function addMic(samples, { hz, order, peak }) {
  if (peak) {
    // Резонанс: мікрофон або корпус телефона підсилює вузьку смугу.
    const w = 2 * Math.PI * peak.hz / RATE;
    const alpha = Math.sin(w) / (2 * peak.q);
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    for (let i = 0; i < samples.length; i++) {
      const x = samples[i];
      const y = (alpha * (x - x2) + 2 * Math.cos(w) * y1 - (1 - alpha) * y2) / (1 + alpha);
      [x2, x1, y2, y1] = [x1, x, y1, y];
      samples[i] = x + peak.gain * y;
    }
  }
  const a = Math.exp(-2 * Math.PI * hz / RATE);
  for (let pass = 0; pass < order; pass++) {
    let x1 = 0;
    let y = 0;
    for (let i = 0; i < samples.length; i++) {
      const x = samples[i];
      y = a * (y + x - x1);
      x1 = x;
      samples[i] = y;
    }
  }
}

function addNoise(samples, level, random) {
  // Половина білого шуму, половина глухого, як у кімнаті.
  let low = 0;
  for (let i = 0; i < samples.length; i++) {
    const x = (random() - 0.5) * 3.46;
    low += 0.05 * ((random() - 0.5) * 3.46 - low);
    samples[i] += level * (0.7 * x + 0.7 * low * 6.2);
  }
}

/**
 * strikes — [{ note, at (с), db, shape }]: щипки; db — відносно гучного щипка, shape — якщо інша, ніж у решти.
 * ring — { нота: db }: як від щипка озиваються інші відкриті струни, відносно цього щипка.
 * before — { нота: db }: струни, що вже звучать від самого початку.
 * Палець глушить струну за dampLead с до наступного щипка тієї ж струни.
 * level — RMS гучного щипка на виході мікрофона, noise — RMS шуму.
 * detune — { нота: центи }, spread — випадковий розлад решти струн, центи.
 */
function renderScenario({
  strikes, ring = {}, before = {}, dampLead = 0.04, dampOthers = false, level = 0.05, noise = 0.0005, mic = null,
  timbre = 'steel', seconds, shape = {}, ringShape = { position: 0.2, hz: 900 },
  detune = {}, spread = 6, seed = 1,
}) {
  const random = createRandom(seed);
  const total = new Float32Array(Math.round(seconds * RATE));
  const tuned = {};
  const frequencyOf = (note) => {
    tuned[note] ??= noteFrequency(note, 440) * 2 ** ((detune[note] ?? (random() * 2 - 1) * spread) / 1200);
    return tuned[note];
  };
  const loudness = (samples) => rms(samples.subarray(0, LEVEL_SECONDS * RATE));
  const add = (samples, gain, at, end, fadeIn) => {
    const from = Math.round(at * RATE);
    const to = Math.min(total.length, Math.round(end * RATE), from + samples.length);
    for (let i = from; i < to; i++) {
      total[i] += samples[i - from] * gain
        * Math.min(1, (i - from + 1) / (fadeIn * RATE)) * Math.min(1, (to - i) / (0.015 * RATE));
    }
  };
  const addRing = (note, gain, at) => {
    const samples = getNote({ frequency: frequencyOf(note), timbre, seconds: 4, shape: ringShape });
    add(samples, gain / loudness(samples), at, Infinity, 0.02);
  };

  for (const [note, db] of Object.entries(before)) addRing(note, gainOf(db), 0);
  strikes.forEach(({ note, at, db = 0, shape: own = shape }, index) => {
    const samples = getNote({ frequency: frequencyOf(note), timbre, seconds: 3, shape: own });
    const next = strikes.find((other, i) => i > index && (dampOthers || other.note === note));
    add(samples, gainOf(db) / loudness(samples), at, next ? next.at - dampLead : Infinity, 0.0005);
    for (const [other, ringDb] of Object.entries(ring)) {
      if (other !== note) addRing(other, gainOf(db + ringDb), at);
    }
  });

  // Підсилення мікрофона таке, щоб гучний щипок мав level, хоч би що забрав фільтр.
  const loudest = getNote({ frequency: frequencyOf(strikes[0].note), timbre, seconds: 3, shape });
  const probe = loudest.slice(0, LEVEL_SECONDS * RATE);
  const dry = rms(probe);
  if (mic) {
    addMic(probe, mic);
    addMic(total, mic);
  }
  const gain = level * dry / rms(probe);
  for (let i = 0; i < total.length; i++) total[i] *= gain;
  addNoise(total, noise, random);
  return { samples: total, strikes, tuned };
}

/** Прогін сигналу кадр за кадром, від start с. Повертає кадри: { time, frequency, raw, isSilent }, час у мс. */
function runTracker(tracker, samples, start = 0) {
  const frames = [];
  for (let end = SIZE + Math.round(start * RATE); end <= samples.length; end += HOP) {
    const time = end / RATE * 1000;
    frames.push({ time, ...tracker.push(samples.subarray(end - SIZE, end), RATE, time) });
  }
  return frames;
}

/**
 * Порівняння показаного з зіграним.
 * wrong / shown — кадри, де на екрані хибна струна, і всі враховані кадри, починаючи зі щипка номер first;
 * wrongAs — які хибні: { 'зіграно → показано': кадри }; missed — щипки, струну яких так і не показано;
 * latency — мс від щипка до першого правильного показу; cents — похибка висоти.
 */
function score(frames, { strikes, tuned }, notes, first = 0) {
  const targets = notes.map((note) => noteFrequency(note, 440));
  const result = { shown: 0, wrong: 0, latency: [], cents: [], missed: 0, wrongAs: {} };
  let display = null;
  let at = -1;
  let shownBefore = null; // що було на екрані в мить щипка
  let isAnswered = true; // чи показано струну останнього врахованого щипка
  for (const frame of frames) {
    while (at + 1 < strikes.length && strikes[at + 1].at * 1000 <= frame.time) {
      if (!isAnswered) result.missed++;
      at++;
      shownBefore = display;
      isAnswered = at < first;
    }
    if (frame.isSilent) display = null;
    if (frame.frequency) {
      const nearest = nearestIndex(frame.frequency, targets);
      const cents = centsBetween(frame.frequency, targets[nearest]);
      // Хибна октава тієї самої струни — теж помилка.
      display = notes[nearest] + (Math.abs(cents) > WRONG_CENTS ? (cents > 0 ? '↑' : '↓') : '');
    }
    if (at < Math.max(first, 0)) continue;
    const strike = strikes[at];
    const elapsed = frame.time - strike.at * 1000;
    const isRight = display === strike.note;
    const isOld = !isRight && display === shownBefore && elapsed < OLD_MS;
    // Показ не змінюється: хибна струна лишається на екрані.
    const isStale = !frame.frequency && display && !isRight && elapsed >= OLD_MS;
    if ((!frame.frequency && !isStale) || isOld || elapsed < 60) continue;
    result.shown++;
    if (isRight) {
      if (!isAnswered) result.latency.push(elapsed);
      isAnswered = true;
      result.cents.push(Math.abs(centsBetween(frame.frequency, tuned[strike.note])));
    } else {
      result.wrong++;
      const key = `${strike.note} → ${display}`;
      result.wrongAs[key] = (result.wrongAs[key] ?? 0) + 1;
    }
  }
  if (!isAnswered) result.missed++;
  return result;
}

const GUITAR = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'];
const UKULELE = ['G4', 'C4', 'E4', 'A4'];

/** Часті щипки однієї струни: перший і кожен every-й гучні, решта тихші на quiet дБ. */
function repeated(note, { count = 10, gap = 0.37, quiet = -12, every = 4, start = 0.25 } = {}) {
  return Array.from({ length: count }, (_, i) => ({ note, at: start + i * gap, db: i % every ? quiet : 0 }));
}

/** Відгук усіх відкритих струн: db, а для окремих — своє. */
const open = (notes, db, own = {}) => ({ ...Object.fromEntries(notes.map((note) => [note, db])), ...own });

const NO_LOWS = { hz: 250, order: 2 }; // мікрофон, що майже не чує низьких частот
const IN_TURN = ['A2', 'E4', 'A2', 'E4', 'A2', 'E4'].map((note, i) => ({ note, at: 0.25 + i * 0.9, db: i % 2 ? -6 : 0 }));
const SECOND_LOUDEST = { harmonics: [0.15, 1, 0.2, 0.5, 0.1, 0.2] }; // парні обертони значно гучніші за непарні
const THREE_QUIET_E2 = { strikes: repeated('E2', { count: 3, gap: 1.6, quiet: 0 }), level: 0.015 };

/** E4, а через gap с — D3, тихіша на quiet дБ. */
const e4ThenD3 = (gap, quiet, shape) => [{ note: 'E4', at: 0.25 }, { note: 'D3', at: 0.25 + gap, db: -quiet, shape }];

// E4 показувалась як A2 або E2 (у 3–4 рази нижча), а E2 — як B3 (утричі вища).
const SCENARIOS = [
  ['часті тихі E4, відгук A2', GUITAR, {
    strikes: repeated('E4', { gap: 0.25 }), ring: open(GUITAR, -28, { A2: -20 }) }],
  ['E4 біля порога гучності, шум, відгук A2', GUITAR, {
    strikes: repeated('E4', { gap: 0.4, quiet: -3 }), level: 0.008, noise: 0.0008, ring: open(GUITAR, -26, { A2: -16 }) }],
  ['тихі E4, відгук B3', GUITAR, { strikes: repeated('E4'), ring: open(GUITAR, -30, { B3: -16 }) }],
  ['тихі B3, мікрофон без низів, відгук E2', GUITAR, {
    strikes: repeated('B3'), ring: open(GUITAR, -26, { E2: -12 }), mic: { hz: 250, order: 1 } }],
  ['A2 гучно, далі E4 тихіше', GUITAR, { strikes: IN_TURN }],
  ['E2, у якої чути майже лише третій обертон', GUITAR, {
    strikes: repeated('E2', { count: 3, gap: 1, quiet: 0 }), before: { B3: -8 }, level: 0.015,
    shape: { harmonics: [0.05, 0.15, 1, 0.12, 0.05, 0.03] } }],
  ['тиха E2, мікрофон без низів, гучна B3', GUITAR, { ...THREE_QUIET_E2, before: { B3: 0 }, mic: NO_LOWS }],
  ['тиха E2, мікрофон підсилює частоту B3', GUITAR, {
    ...THREE_QUIET_E2, before: { B3: -14 }, ring: open(GUITAR, -30), mic: { ...NO_LOWS, peak: { hz: 250, q: 5, gain: 4 } } }],
  ['A2, мікрофон без низів, відгук E4', GUITAR, {
    strikes: repeated('A2', { count: 8 }), ring: open(GUITAR, -26, { E4: -14 }), mic: NO_LOWS }],
  ['укулеле, тихі G4, відгук усіх', UKULELE, {
    timbre: 'nylon', strikes: repeated('G4', { quiet: -10 }), ring: open(UKULELE, -16) }],
  ['укулеле, тихі C4, відгук усіх', UKULELE, {
    timbre: 'nylon', strikes: repeated('C4', { quiet: -10 }), ring: open(UKULELE, -16) }],
  // D3 показувалась як E4: октава D3 найближча саме до E4, а суміш двох струн YIN не розрізняє.
  ['D3, у якої найгучніший другий обертон', GUITAR, {
    strikes: [1, 2, 3].map((at) => ({ note: 'D3', at: at - 0.75 })), shape: SECOND_LOUDEST }],
  ['D3 через 1 с після E4, найгучніший другий обертон', GUITAR, { strikes: e4ThenD3(1, 0, SECOND_LOUDEST), ring: open(GUITAR, -30) }],
  ['D3 зі згасаючою тихішою E4', GUITAR, { strikes: [{ note: 'D3', at: 0.4 }], before: { E4: -8 } }],
  ['тихіша D3 через 1 с після E4, відгук усіх', GUITAR, {
    strikes: e4ThenD3(1, 6), ring: open(GUITAR, -22), mic: { hz: 150, order: 2 }, shape: { position: 0.5, hz: 700 } }],
  ['набагато тихіша D3 через 1 с після E4', GUITAR, { strikes: e4ThenD3(1, 12), ring: open(GUITAR, -30) }],
  ['тихіша D3 через 2 с після E4, мікрофон без низів', GUITAR, { strikes: e4ThenD3(2, 6), ring: open(GUITAR, -26), mic: NO_LOWS }],
];

/** isAuto — режим «Авто»: тюнер знає стрій. */
function run(createTracker, notes, options, { isAuto = true, first = 0, start = 0 } = {}) {
  const sound = renderScenario(options);
  const tracker = createTracker();
  if (isAuto) tracker.setStrings?.(notes.map((note) => noteFrequency(note, 440)));
  return score(runTracker(tracker, sound.samples, start), sound, notes, first);
}

/**
 * Складні сценарії: [{ name, shown, wrongShare, missed }] — скільки кадрів показано, частка з хибною
 * струною і скільки щипків не впізнано.
 */
export function checkRinging(createTracker) {
  return SCENARIOS.map(([name, notes, options]) => {
    const { wrong, shown, missed } = run(createTracker, notes, {
      seconds: options.strikes.at(-1).at + 0.9, seed: 4, shape: { position: 0.42, hz: 1500 }, ...options,
    });
    return { name, shown, wrongShare: shown ? wrong / shown : 1, missed };
  });
}

/** Умови для checkPairs: gap — с між щипками, previous і next — їхня гучність, дБ. */
export const PAIR_CONDITIONS = [1, 2].flatMap((gap) => [['однаково гучні', 0, 0], ['попередня тихіша', -6, 0], ['нова тихіша', 0, -6]]
  .flatMap(([loudness, previous, next]) => [['звичайний мікрофон', null], ['слабкий мікрофон', { hz: 200, order: 2 }]]
    .map(([name, mic]) => ({ name: `${gap} с, ${loudness}, ${name}`, gap, previous, next, mic }))));

/**
 * Кожна струна строю після кожної іншої, що ще звучить. Результат: { shown, wrongShare, missed, pairs };
 * pairs — хибні: ['зіграно → показано: кадрів'], від найчастіших. missed — скільки струн не впізнано.
 */
export function checkPairs(createTracker, { notes, timbre }, { gap, previous, next, mic }, seed = 4) {
  const total = { shown: 0, wrong: 0, missed: 0 };
  const wrongAs = {};
  const at = 0.1 + gap;
  for (const before of notes) {
    for (const note of notes) {
      if (note === before) continue;
      const result = run(createTracker, notes, {
        strikes: [{ note: before, at: 0.1, db: previous }, { note, at, db: next }], seconds: at + 0.8,
        timbre, seed, mic, spread: 12, ring: open(notes, -30),
      }, { first: 1, start: at - 0.5 });
      for (const key of Object.keys(total)) total[key] += result[key];
      for (const [pair, count] of Object.entries(result.wrongAs)) wrongAs[pair] = (wrongAs[pair] ?? 0) + count;
    }
  }
  const pairs = Object.entries(wrongAs).sort((a, b) => b[1] - a[1]).map(([pair, count]) => `${pair}: ${count}`);
  return { shown: total.shown, wrongShare: total.shown ? total.wrong / total.shown : 1, missed: total.missed, pairs };
}

/** Звичайні щипки кожної струни стандартних строїв: { wrong, missed, latency, cents }; останні два — за зростанням. */
export function checkPlain(createTracker, instruments) {
  const total = { wrong: 0, missed: 0, latency: [], cents: [] };
  for (const { timbre, tunings } of instruments) {
    const { notes } = tunings[0];
    const result = run(createTracker, notes, {
      strikes: notes.map((note, i) => ({ note, at: 0.25 + i * 0.8 })), dampOthers: true,
      seconds: notes.length * 0.8 + 0.25, timbre, seed: 4, spread: 30, level: 0.03, ring: open(notes, -34),
    });
    total.wrong += result.wrong;
    total.missed += result.missed;
    total.latency.push(...result.latency);
    total.cents.push(...result.cents);
  }
  for (const values of [total.latency, total.cents]) values.sort((a, b) => a - b);
  return total;
}

/** Струна, розстроєна далеко від строю, має показувати справжню висоту: [{ name, cents }] — похибка; null — не показано. */
export function checkDetuned(createTracker) {
  return [['D3', -350], ['E4', -250], ['G3', 250], ['E2', -500]].map(([note, detune]) => {
    const sound = renderScenario({
      strikes: [{ note, at: 0.25 }], seconds: 1.2, detune: { [note]: detune }, ring: open(GUITAR, -32), seed: 4,
    });
    const tracker = createTracker();
    tracker.setStrings?.(GUITAR.map((name) => noteFrequency(name, 440)));
    const errors = runTracker(tracker, sound.samples).filter(({ frequency }) => frequency)
      .map(({ frequency }) => Math.abs(centsBetween(frequency, sound.tuned[note]))).sort((a, b) => a - b);
    return { name: `${note} ${detune > 0 ? '+' : '−'}${Math.abs(detune)} центів`, cents: errors[Math.floor(errors.length * 0.95)] ?? null };
  });
}
