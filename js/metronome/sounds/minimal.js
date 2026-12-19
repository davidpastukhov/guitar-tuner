// «Мінімалістичний»: тихий м'який «тік» без різких верхів.

import { playTone } from './tone.js';

const TICK = { type: 'sine', attack: 0.003, duration: 0.06 };
const ACCENT = { ...TICK, frequency: 880, level: 0.45 };
const NORMAL = { ...TICK, frequency: 660, level: 0.28 };

export function play(context, destination, time, { accent }) {
  playTone(context, destination, time, accent ? ACCENT : NORMAL);
}
