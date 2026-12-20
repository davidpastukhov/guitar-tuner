// Звук щипка струни: алгоритм Карплуса — Стронга.
// Один період коливання ходить по колу (лінія затримки) і з кожним обертом трохи
// втрачає енергію, а високі обертони — швидше за низькі, як у справжньої струни.

import { PLUCK } from '../config.js';

/** Фільтр y = (1 − a)·x + a·y₁, що гасить високі обертони: параметр, втрати й затримка на частоті w. */
function createDamping(frequency, sampleRate, w) {
  // Оберти частіші у високих струн, тому їм потрібен слабший фільтр.
  const reference = 2 * Math.PI * PLUCK.dampingHz / sampleRate;
  const k = 2 * PLUCK.damping / (frequency * reference ** 2);
  const a = (2 * k + 1 - Math.sqrt(4 * k + 1)) / (2 * k);
  return {
    a,
    gain: (1 - a) / Math.sqrt(1 - 2 * a * Math.cos(w) + a * a),
    delay: Math.atan2(a * Math.sin(w), 1 - a * Math.cos(w)) / w,
  };
}

/** Перший період: струну відтягнуто в точці PLUCK.position, різкі краї згладжено. */
function createExcitation(length, sampleRate) {
  const edge = Math.max(1, Math.round(length * PLUCK.position));
  const share = edge / length;
  const smooth = Math.exp(-2 * Math.PI * PLUCK.attackHz / sampleRate);
  const period = new Float64Array(length);
  let y = 0;
  // Перше коло лише розганяє фільтр, щоб період замикався без стрибка.
  for (let i = 0; i < 2 * length; i++) {
    const x = i % length < edge ? 1 - share : -share;
    y = (1 - smooth) * x + smooth * y;
    period[i % length] = y;
  }
  return period;
}

/** Готовий звук ноти частотою frequency, Гц. Чиста функція. */
export function renderPluck({ frequency, sampleRate }) {
  const samples = new Float32Array(Math.round(PLUCK.seconds * sampleRate));
  const w = 2 * Math.PI * frequency / sampleRate;
  const damping = createDamping(frequency, sampleRate, w);

  // Період рідко дорівнює цілому числу семплів. Решту (0,1…1,1 семпла) додає
  // фазовий фільтр, інакше високі струни фальшивили б на десятки центів.
  const delay = sampleRate / frequency - damping.delay;
  const length = Math.floor(delay - 0.1);
  const rest = delay - length;
  const c = Math.sin((1 - rest) * w / 2) / Math.sin((1 + rest) * w / 2);

  // Основний тон стихає на 60 дБ за decaySeconds, хоч би яка була нота.
  const loss = Math.min(0.9999, 10 ** (-3 / (frequency * PLUCK.decaySeconds)) / damping.gain);

  const line = createExcitation(length, sampleRate);
  let damped = 0;
  let previous = 0;
  let passed = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const position = i % length;
    const value = line[position];
    damped = (1 - damping.a) * value + damping.a * damped;
    passed = c * damped + previous - c * passed;
    previous = damped;
    line[position] = loss * passed;
    samples[i] = value;
    peak = Math.max(peak, Math.abs(value));
  }

  // Плавні початок і кінець, щоб не було клацання.
  const fadeIn = PLUCK.fadeInSeconds * sampleRate;
  const fadeOut = PLUCK.fadeOutSeconds * sampleRate;
  const last = samples.length - 1;
  for (let i = 0; i < samples.length; i++) {
    samples[i] *= PLUCK.level / peak * Math.min(1, i / fadeIn, (last - i) / fadeOut);
  }
  return samples;
}

/** Грає ноту в момент time. stop() обриває її без клацання. */
export function playPluck(context, destination, time, { frequency }) {
  const samples = renderPluck({ frequency, sampleRate: context.sampleRate });
  const buffer = context.createBuffer(1, samples.length, context.sampleRate);
  buffer.copyToChannel(samples, 0);

  const source = context.createBufferSource();
  source.buffer = buffer;
  const envelope = context.createGain();
  source.connect(envelope).connect(destination);
  source.start(time);

  return {
    stop() {
      const now = context.currentTime;
      envelope.gain.setValueAtTime(1, now);
      envelope.gain.linearRampToValueAtTime(0, now + PLUCK.stopSeconds);
      source.stop(now + PLUCK.stopSeconds);
    },
  };
}
