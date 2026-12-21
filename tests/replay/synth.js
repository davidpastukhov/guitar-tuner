// Синтезовані записи з відомою правдою — для самоперевірки розмітки й метрик (tests/replay-check.html).
// Ті самі три записи, що просить записати docs/tuner-recordings.md, але звук — фізична модель струни
// із застосунку, а момент, струна, висота й сила кожного удару відомі наперед.

import { PLUCK } from '../../js/config.js';
import { addBody, addRoom } from '../../js/sound/body.js';
import { renderString } from '../../js/sound/string.js';
import { noteFrequency } from '../../js/tuner/notes.js';
import { INSTRUMENTS } from '../../js/tuner/tunings.js';
import { TAKES } from './recording.js';

export const RATE = 48000;
const NOISE = 0.0005; // RMS шуму кімнати
const LEVEL = 0.08; // RMS гучного удару
const SOFT_DB = { soft: -14, normal: -7, loud: 0 };
const RING_DB = -30; // інші відкриті струни відгукуються на удар
const LOUD_BEND = { cents: 12, seconds: 0.15 }; // після сильного удару нота вища, ніж потім

function createRandom(seed) {
  let state = (seed * 7919 + 12345) % 2147483647;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

const cache = new Map();
function renderNote(frequency, timbre, seconds) {
  const key = `${frequency.toFixed(4)} ${timbre} ${seconds}`;
  if (!cache.has(key)) {
    if (cache.size > 80) cache.clear();
    const { string, body, room } = PLUCK.timbres[timbre];
    const pluck = PLUCK.plucks[PLUCK.defaultPluck];
    const dry = renderString({ frequency, sampleRate: RATE, length: Math.round(seconds * RATE), pluck, string });
    cache.set(key, Float32Array.from(addRoom(addBody(dry, RATE, body, pluck.knock), RATE, room)));
  }
  return cache.get(key);
}

/** Звук із висотою, що змінюється: bend(t) — центи відносно висоти x у мить t після початку. */
function bendNote(x, bend) {
  const out = new Float32Array(x.length);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const p = Math.floor(phase);
    if (p + 1 >= x.length) break;
    const f = phase - p;
    out[i] = x[p] * (1 - f) + x[p + 1] * f;
    phase += 2 ** (bend(i / RATE) / 1200);
  }
  return out;
}

const loudness = (x) => {
  let sum = 0;
  const n = Math.min(x.length, 0.15 * RATE);
  for (let i = 0; i < n; i++) sum += x[i] * x[i];
  return Math.sqrt(sum / n);
};

/**
 * Збирає запис. strikes — [{ string, at, strength, cents (розлад на початку), glide: { cents, seconds } }]:
 * висота під час звучання змінюється на glide.cents за glide.seconds (кілок). Повертає { samples, truth };
 * truth — удари з функцією висоти hzAt(t) (t — секунди від початку запису).
 */
function compose({ notes, timbre, seconds, strikes, seed, extra = null }) {
  const random = createRandom(seed);
  const total = new Float32Array(Math.round(seconds * RATE));
  const targets = notes.map((note) => noteFrequency(note, 440));
  const add = (x, gain, at, end, fadeIn) => {
    const from = Math.round(at * RATE);
    const to = Math.min(total.length, Math.round(end * RATE), from + x.length);
    for (let i = from; i < to; i++) {
      total[i] += x[i - from] * gain * Math.min(1, (i - from + 1) / (fadeIn * RATE)) * Math.min(1, (to - i) / (0.015 * RATE));
    }
  };
  // Струни, що не грають, трохи розстроєні, як у житті.
  const offset = targets.map(() => (random() * 2 - 1) * 3);
  const truth = strikes.map((strike, index) => {
    const next = strikes.find((other, i) => i > index && other.string === strike.string);
    const base = targets[strike.string] * 2 ** (((strike.cents ?? 0) + offset[strike.string]) / 1200);
    const glide = strike.glide ?? { cents: 0, seconds: 1 };
    const isLoud = strike.strength === 'loud';
    const bend = (t) => glide.cents * Math.min(1, t / glide.seconds)
      + (isLoud ? LOUD_BEND.cents * Math.exp(-t / LOUD_BEND.seconds) : 0);
    const x = bendNote(renderNote(base, timbre, 3.5), bend);
    const end = next ? next.at - 0.04 : Infinity;
    add(x, LEVEL * 10 ** (SOFT_DB[strike.strength ?? 'normal'] / 20) / loudness(x), strike.at, end, 0.0005);
    targets.forEach((target, other) => {
      if (other === strike.string) return;
      const ring = renderNote(target * 2 ** (offset[other] / 1200), timbre, 3);
      add(ring, LEVEL * 10 ** ((SOFT_DB[strike.strength ?? 'normal'] + RING_DB) / 20) / loudness(ring), strike.at, Infinity, 0.02);
    });
    return { ...strike, end: next ? next.at : seconds, hzAt: (t) => base * 2 ** (bend(t - strike.at) / 1200) };
  });
  extra?.(total, random);
  for (let i = 0; i < total.length; i++) total[i] += NOISE * ((random() - 0.5) * 3.46);
  return { samples: total, truth };
}

/** Запис 1: кожна струна тихо → нормально → дуже сильно, через 3 с. */
export function stringsTake(kind = 'guitar', seed = 1) {
  const { tunings, timbre } = INSTRUMENTS.find(({ id }) => id === kind);
  const { notes } = tunings[0];
  const strikes = notes.flatMap((_, string) => ['soft', 'normal', 'loud'].map((strength, i) => ({
    string, strength, at: 1 + (string * 3 + i) * 3,
  })));
  return { notes, take: '1-strings', ...compose({ notes, timbre, seconds: strikes.at(-1).at + 3, strikes, seed }) };
}

/** Запис 2: три струни розладнано й підтягують кілком, далі всі струни в довільному порядку. */
export function tuningTake(kind = 'guitar', seed = 2) {
  const { tunings, timbre } = INSTRUMENTS.find(({ id }) => id === kind);
  const { notes } = tunings[0];
  const chosen = notes.length > 4 ? [0, 3, 5] : [0, 3];
  const strikes = [];
  let at = 1;
  for (const string of chosen) {
    const start = string % 2 ? 70 : -80; // одну розладнано вгору, іншу вниз
    // Удар, поки кілок крутять (висота пливе), тоді ще удари ближче до строю.
    const steps = [[start, -start / 2, 1.2], [start / 2, -start / 2 + 2, 1.5], [2, -2, 0.8], [0, 0, 1]];
    for (const [cents, glide, seconds] of steps) {
      strikes.push({ string, at, cents, glide: { cents: glide, seconds }, strength: 'normal' });
      at += 2.6;
    }
  }
  const order = notes.map((_, i) => i).sort((a, b) => ((a * 7 + seed) % notes.length) - ((b * 7 + seed) % notes.length));
  for (const string of order) {
    strikes.push({ string, at, strength: 'normal' });
    at += 2.2;
  }
  // Часті тихі щипки однієї струни (кожні 0,22 с), як при налаштуванні.
  for (let i = 0; i < 6; i++) {
    strikes.push({ string: 1, at, strength: 'soft' });
    at += i < 5 ? 0.22 : 2.2;
  }
  return { notes, take: '2-tuning', ...compose({ notes, timbre, seconds: at + 1.5, strikes, seed }) };
}

/** Запис 3: кроки з підказками записувача; акорд — справжні ноти, решта — шуми. */
export function noiseTake(kind = 'guitar', seed = 3) {
  const { tunings, timbre } = INSTRUMENTS.find(({ id }) => id === kind);
  const { notes } = tunings[0];
  const { steps } = TAKES.find(({ id }) => id === '3-noise');
  let at = 0;
  const marks = steps.map(({ id, seconds, count }) => ({ id, at: (at += seconds) - seconds, seconds, count }));
  const start = (id) => marks.find((mark) => mark.id === id).at;
  const seconds = at;
  // Акорд боєм: усі струни за 30 мс, глушать на початку кроку «mute».
  const chordStrikes = notes.map((_, string) => ({ string, at: start('chord') + 0.6 + string * 0.006, strength: 'normal' }));
  const { samples } = compose({
    notes, timbre, seconds, strikes: [], seed,
    extra(total, random) {
      const mute = Math.round((start('mute') + 0.3) * RATE);
      for (const { string, at: time } of chordStrikes) {
        const target = noteFrequency(notes[string], 440);
        const x = renderNote(target, timbre, 3);
        const from = Math.round(time * RATE);
        const gain = 0.5 * LEVEL / loudness(x);
        for (let i = from; i < Math.min(total.length, from + x.length); i++) {
          const fade = i < mute ? 1 : Math.exp(-(i - mute) / (0.03 * RATE));
          total[i] += x[i - from] * gain * fade;
        }
      }
      addSpeech(total, start('speech'), start('knock'), random);
      addKnocks(total, start('knock'), start('slide'), 0.45, 0.04, 180, random);
      addSlide(total, start('slide'), start('chord'), random);
      addKnocks(total, start('bridge') + 0.8, start('bridge') + 4.5, 1.4, 0.08, 120, random);
    },
  });
  return { notes, take: '3-noise', samples, truth: [], steps: marks };
}

// Голос: імпульси голосових зв'язок 95–170 Гц, що «пливуть», через дві резонансні смуги (форманти), склади й паузи.
function addSpeech(total, from, to, random) {
  let phase = 0;
  let pitch = 120;
  let formant = 600;
  const states = [0, 0, 0, 0];
  for (let i = Math.round(from * RATE); i < Math.round(to * RATE); i++) {
    const t = i / RATE - from;
    pitch += (random() - 0.5) * 0.4 + (135 + 35 * Math.sin(t * 2.1) - pitch) * 0.0005;
    phase += pitch / RATE;
    const pulse = phase >= 1 ? 1 : 0;
    if (phase >= 1) phase -= 1;
    if (i % 2400 === 0) formant = 350 + random() * 600;
    const syllable = Math.max(0, Math.sin(t * Math.PI * 4)) * (Math.sin(t * 0.9) > -0.6 ? 1 : 0);
    let x = pulse * syllable * 0.6 + (random() - 0.5) * 0.002;
    for (const [k, hz, q] of [[0, formant, 8], [2, formant * 2.4, 10]]) {
      const w = 2 * Math.PI * hz / RATE;
      const r = Math.exp(-w / (2 * q));
      const y = x + 2 * r * Math.cos(w) * states[k] - r * r * states[k + 1];
      states[k + 1] = states[k];
      states[k] = y;
      x = y * (1 - r);
    }
    total[i] += x * 2;
  }
}

// Стуки: короткий спалах шуму, що збуджує резонанс корпусу (hz) і швидко гасне.
function addKnocks(total, from, to, every, decay, hz, random) {
  for (let at = from + 0.2; at < to; at += every * (0.8 + 0.4 * random())) {
    let a = 0;
    let b = 0;
    const w = 2 * Math.PI * hz / RATE;
    const r = Math.exp(-1 / (decay * RATE));
    for (let i = Math.round(at * RATE), n = 0; n < 0.4 * RATE && i < total.length; i++, n++) {
      const input = n < 0.003 * RATE ? (random() - 0.5) * 0.6 : 0;
      const y = input + 2 * r * Math.cos(w) * a - r * r * b;
      b = a;
      a = y;
      total[i] += y * 0.05 + input * 0.3;
    }
  }
}

// Пальці вздовж струн: шурхіт, що наростає й спадає.
function addSlide(total, from, to, random) {
  let low = 0;
  for (let i = Math.round(from * RATE); i < Math.round(to * RATE); i++) {
    const t = i / RATE - from;
    low += 0.2 * ((random() - 0.5) - low);
    total[i] += (random() - 0.5 - low) * 0.012 * Math.max(0, Math.sin(t * Math.PI * 1.3));
  }
}

/** Усі три записи інструмента: [{ name, take, notes, samples, truth, steps }]. */
export function synthTakes(kind = 'guitar') {
  return [stringsTake(kind), tuningTake(kind), noiseTake(kind)];
}
