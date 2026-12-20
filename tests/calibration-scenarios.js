// Калібрування на звуці, а не на готових частотах: ноти іншого інструмента, гул, удари долонею.
// Чисті функції: той самий seed — той самий звук.

import { A4, CALIBRATION } from '../js/config.js';
import { createCalibration } from '../js/tuner/calibration.js';
import { noteFrequency } from '../js/tuner/notes.js';

const RATE = 48000;
const SIZE = 4096;
const HOP = 800; // 60 кадрів за секунду

const gainOf = (db) => 10 ** (db / 20);

function createRandom(seed) {
  let state = (seed * 7919 + 12345) % 2147483647;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

/**
 * Звук із нот і поштовхів, гучність 0 дБ — звичайний щипок.
 * tones — [{ note, at, end, db, attack, decay, beat }]: at і end — с; attack — наростання, с;
 *   decay — за скільки секунд стихає на 60 дБ; beat — биття гучності, Гц.
 * thumps — [{ at, db }]: короткий глухий удар без висоти, наприклад долонею по струнах.
 */
function render({ tones, thumps = [], seconds, seed }) {
  const random = createRandom(seed);
  const total = new Float32Array(Math.round(seconds * RATE));
  for (const { note, at, end = seconds, db = 0, attack = 0.004, decay = 5, beat = 0 } of tones) {
    const hz = noteFrequency(note, 440) * 2 ** ((random() * 4 - 2) / 1200);
    const from = Math.round(at * RATE);
    const to = Math.min(total.length, Math.round(end * RATE));
    const gain = 0.2 * gainOf(db);
    [1, 0.6, 0.35, 0.2, 0.1].forEach((level, index) => {
      const step = 2 * Math.PI * hz * (index + 1) / RATE;
      const phase = random() * 6;
      const fade = 6.9 * (1 + 0.3 * index) / (decay * RATE);
      for (let i = from; i < to; i++) {
        const t = i - from;
        total[i] += gain * level * Math.sin(step * t + phase) * Math.exp(-fade * t)
          * Math.min(1, t / (attack * RATE)) * Math.min(1, (to - i) / (0.03 * RATE))
          * (beat ? 0.5 + 0.5 * Math.cos(2 * Math.PI * beat * t / RATE) : 1);
      }
    });
  }
  for (const { at, db } of thumps) {
    let low = 0;
    const from = Math.round(at * RATE);
    for (let i = from; i < Math.min(total.length, from + 0.12 * RATE); i++) {
      low += 0.04 * ((random() - 0.5) * 2 - low);
      total[i] += gainOf(db) * 2 * low * Math.exp(-(i - from) / (0.02 * RATE));
    }
  }
  for (let i = 0; i < total.length; i++) total[i] += (random() - 0.5) * 0.0008;
  return total;
}

/** Ноти по черзі: кожна звучить hold секунд, далі її глушать. Крок — every секунд. */
const inTurn = (notes, { hold = 1, every = 2.4, ...rest } = {}) => notes.map((note, i) => (
  { note, at: 0.3 + i * every, end: 0.3 + i * every + hold, ...rest }));

/** Гул: відкриті струни озиваються на кожну ноту й звучать далі, коли її вже заглушено. */
const humAfter = (played, hum) => played.flatMap(({ at }) => hum.map((tone) => ({ at: at + 0.01, attack: 0.05, decay: 14, ...tone })));

const THREE = inTurn(['D3', 'G3', 'E4']);

// [назва, звук, скільки нот зіграно]
const SCENARIOS = [
  ['струну заглушено, інша гуде', { tones: [...THREE, ...humAfter(THREE, [{ note: 'A2', db: -20 }])] }, 3],
  ['гул змінює висоту', { tones: [...THREE,
    ...humAfter(THREE, [{ note: 'B3', db: -14, decay: 4 }, { note: 'A2', db: -20, decay: 20 }])] }, 3],
  ['гул зникає й повертається', { tones: [...THREE, ...humAfter(THREE, [{ note: 'A2', db: -12, beat: 0.7 }])] }, 3],
  ['долоня глушить струну, інша гуде', {
    tones: [...THREE, ...humAfter(THREE, [{ note: 'A2', db: -18 }])],
    thumps: THREE.map(({ end }) => ({ at: end - 0.02, db: -2 })) }, 3],
  ['та сама струна далі гуде сама', {
    tones: THREE.flatMap((tone) => [tone, { ...tone, end: tone.end + 1.3, db: -16, decay: 14 }]),
    thumps: THREE.map(({ end }) => ({ at: end - 0.02, db: -6 })) }, 3],
  ['долонею по струнах, нот не було', {
    tones: [{ note: 'A2', at: 0, db: -20, decay: 12 }], thumps: [1, 2.2, 3.4].map((at) => ({ at, db: 0 })), seconds: 5 }, 0],
  ['коротка нота, далі лише гул', {
    tones: [{ note: 'G3', at: 0.3, end: 0.6 }, { note: 'A2', at: 0.31, db: -16, decay: 14, attack: 0.05 }], seconds: 3 }, 0],
  ['одна довга нота', { tones: [{ note: 'A2', at: 0.3, decay: 7 }, { note: 'E4', at: 0.3, db: -16, decay: 12 }], seconds: 7 }, 1],
  ['піаніно з педаллю: попередні ноти звучать далі', {
    tones: inTurn(['C4', 'E4', 'G3', 'A3'], { every: 1.1, hold: 4, decay: 6 }), seconds: 5 }, 4],
  ['та сама нота чотири рази без пауз', { tones: inTurn(Array(4).fill('A3'), { every: 1, hold: 0.98 }), seconds: 4.6 }, 4],
  ['тихіша нота на тлі попередньої', {
    tones: [{ note: 'A2', at: 0.3 }, { note: 'E3', at: 1.6, db: -4 }, { note: 'B3', at: 2.9, db: -6 }], seconds: 4.4 }, 3],
  ['скрипка: м’який початок', {
    tones: inTurn(['G3', 'D4', 'A4'], { every: 1.6, hold: 1.2, attack: 0.3, decay: 60 }), seconds: 5.2 }, 3],
];

/** [{ name, played, counted }] — скільки нот зіграно і скільки зараховано, для кожного seed. */
export function checkCalibration(createTracker, seeds = [1, 2, 3]) {
  return SCENARIOS.map(([name, { seconds = 7.5, ...sound }, played]) => ({
    name,
    played,
    counted: seeds.map((seed) => {
      const samples = render({ ...sound, seconds, seed });
      const tracker = createTracker();
      const calibration = createCalibration(CALIBRATION, A4);
      for (let end = SIZE; end <= samples.length; end += HOP) {
        const time = end / RATE * 1000;
        const { measured, ...sensed } = tracker.push(samples.subarray(end - SIZE, end), RATE, time);
        calibration.push({ ...sensed, frequency: measured, time });
      }
      return calibration.progress.count;
    }),
  }));
}
