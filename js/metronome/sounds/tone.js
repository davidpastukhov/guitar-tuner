// Спільне для звуків: один тон із різким початком і плавним затуханням.

/** attack і duration — секунди, level — гучність від 0 до 1. */
export function playTone(context, destination, time, { type, frequency, level, attack, duration }) {
  const oscillator = context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.value = frequency;

  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0, time);
  envelope.gain.linearRampToValueAtTime(level, time + attack);
  envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);

  oscillator.connect(envelope).connect(destination);
  oscillator.start(time);
  oscillator.stop(time + duration);
}
