// Корпус інструмента й кімната: фільтри для готового звуку струни. Чисті функції без Web Audio.

import { createNoise } from './string.js';

/** Додає до output сигнал input, пропущений крізь резонанс { hz, q, gain }. */
function addResonance(output, input, sampleRate, { hz, q, gain }) {
  const w = 2 * Math.PI * hz / sampleRate;
  const alpha = Math.sin(w) / (2 * q);
  const b = gain * alpha / (1 + alpha);
  const a1 = -2 * Math.cos(w) / (1 + alpha);
  const a2 = (1 - alpha) / (1 + alpha);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x = input[i];
    const y = b * (x - x2) - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    output[i] += y;
  }
}

/**
 * Струна → звук інструмента. knock — легкий стук щипка по корпусу: { level, seconds }.
 * start — семпл, у якому струну зірвано.
 */
export function addBody(samples, sampleRate, { modes, knock }, start) {
  const struck = Float64Array.from(samples);
  const random = createNoise(11);
  const length = Math.round(knock.seconds * sampleRate);
  let peak = 0;
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(samples[start + i]));
  for (let i = 0; i < length; i++) struck[start + i] += knock.level * peak * random() * (1 - i / length) ** 2;
  const output = Float64Array.from(samples);
  for (const mode of modes) addResonance(output, struck, sampleRate, mode);
  return output;
}

/**
 * Невелика кімната. Спершу окремі відбиття від столу й найближчих стін — early: { ms, gain }.
 * Далі суцільне відлуння: кілька ліній затримки, що живлять одна одну (feedback delay network).
 * Високі частоти відлуння стихають швидше. Довжини ліній, мс, не кратні, тож дзвону немає.
 */
export function addRoom(samples, sampleRate, { early, wet, seconds, delaysMs, dampingHz }) {
  const lines = delaysMs.map((ms) => new Float64Array(Math.round(ms * sampleRate / 1000)));
  const gains = delaysMs.map((ms) => 10 ** (-3 * ms / 1000 / seconds));
  const smooth = Math.exp(-2 * Math.PI * dampingHz / sampleRate);
  const reflections = early.map(({ ms, gain }) => ({ offset: Math.round(ms * sampleRate / 1000), gain }));
  const count = lines.length;
  const damped = new Float64Array(count);
  const positions = new Int32Array(count);
  const output = new Float64Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    let sum = 0;
    for (let k = 0; k < count; k++) {
      damped[k] = (1 - smooth) * lines[k][positions[k]] + smooth * damped[k];
      sum += damped[k];
    }
    output[i] = samples[i] + wet * sum;
    for (const { offset, gain } of reflections) if (i >= offset) output[i] += gain * samples[i - offset];
    // Матриця Хаусхолдера: енергія розподіляється між лініями без втрат, втрати — лише в gains.
    for (let k = 0; k < count; k++) {
      lines[k][positions[k]] = gains[k] * (damped[k] - 2 * sum / count) + samples[i];
      if (++positions[k] === lines[k].length) positions[k] = 0;
    }
  }
  return output;
}
