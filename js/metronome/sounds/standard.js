// «Стандартний»: чітке коротке «клац». Акцент вищий і гучніший.

const ACCENT = { frequency: 1600, level: 0.9 };
const NORMAL = { frequency: 1050, level: 0.55 };
const ATTACK = 0.001; // с
const DURATION = 0.05; // с

/** Планує один удар на час time і підключає його до destination. */
export function play(context, destination, time, { accent }) {
  const { frequency, level } = accent ? ACCENT : NORMAL;

  const oscillator = context.createOscillator();
  oscillator.type = 'triangle';
  oscillator.frequency.value = frequency;

  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0, time);
  envelope.gain.linearRampToValueAtTime(level, time + ATTACK);
  envelope.gain.exponentialRampToValueAtTime(0.0001, time + DURATION);

  oscillator.connect(envelope).connect(destination);
  oscillator.start(time);
  oscillator.stop(time + DURATION);
}
