// Нота ↔ частота ↔ центи. Чисті функції без DOM.

// Відстань від C у півтонах.
const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ACCIDENTALS = { '': 0, '♯': 1, '♭': -1 };
const A4_MIDI = 69;

/** 'E♭2' → { letter: 'E', accidental: '♭', octave: 2, midi: 39 } */
export function parseNote(name) {
  const match = /^([A-G])([♯♭]?)(\d)$/.exec(name);
  if (!match) throw new Error(`Некоректна нота: ${name}`);
  const [, letter, accidental, digit] = match;
  const octave = Number(digit);
  const midi = 12 * (octave + 1) + SEMITONES[letter] + ACCIDENTALS[accidental];
  return { letter, accidental, octave, midi };
}

/** Частота ноти в Гц відносно опорної A4. */
export function noteFrequency(name, a4) {
  return a4 * 2 ** ((parseNote(name).midi - A4_MIDI) / 12);
}

/** Відхилення від цілі в центах: додатне — зависоко, від'ємне — занизько. */
export function centsBetween(frequency, target) {
  return 1200 * Math.log2(frequency / target);
}

/** Цілі центи зі знаком: «−12», «0», «+3». */
export function formatCents(cents) {
  const rounded = Math.round(cents);
  if (rounded === 0) return '0';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)}`;
}

/** Індекс найближчої за висотою цілі. */
export function nearestIndex(frequency, targets) {
  const distances = targets.map((target) => Math.abs(centsBetween(frequency, target)));
  return distances.indexOf(Math.min(...distances));
}
