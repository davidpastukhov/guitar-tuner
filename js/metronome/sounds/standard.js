// «Стандартний»: чітке коротке «клац». Акцент вищий і гучніший.

import { playTone } from './tone.js';

const CLICK = { type: 'triangle', attack: 0.001, duration: 0.05 };
const ACCENT = { ...CLICK, frequency: 1600, level: 0.9 };
const NORMAL = { ...CLICK, frequency: 1050, level: 0.55 };

export function play(context, destination, time, { accent }) {
  playTone(context, destination, time, accent ? ACCENT : NORMAL);
}
