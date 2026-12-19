// «Скляний»: дзвін келиха. Обертони скла не кратні основному тону, а верхні гаснуть швидше.

import { playTone } from './tone.js';

const ACCENT = { frequency: 2637, level: 1 };
const NORMAL = { frequency: 2093, level: 0.55 };
const PARTIALS = [
  { ratio: 1, level: 0.5, duration: 0.4 },
  { ratio: 2.32, level: 0.22, duration: 0.22 },
  { ratio: 4.25, level: 0.1, duration: 0.1 },
];

export function play(context, destination, time, { accent }) {
  const { frequency, level } = accent ? ACCENT : NORMAL;
  for (const partial of PARTIALS) {
    playTone(context, destination, time, {
      type: 'sine',
      frequency: frequency * partial.ratio,
      level: level * partial.level,
      attack: 0.001,
      duration: partial.duration,
    });
  }
}
