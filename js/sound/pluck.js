// Звук щипка струни: струна → корпус → кімната. Усі параметри — PLUCK у config.js.

import { PLUCK } from '../config.js';
import { addBody, addRoom } from './body.js';
import { renderString, scale } from './string.js';

// Готові ноти: повторний дотик звучить одразу, без обчислень.
const cache = new Map();

/** Плавні початок і кінець, щоб не було клацання й обриву, та однакова найбільша гучність. */
function finish(samples, sampleRate, attackSeconds) {
  const fadeIn = attackSeconds * sampleRate;
  const fadeOut = PLUCK.fadeOutSeconds * sampleRate;
  const last = samples.length - 1;
  const result = new Float32Array(samples.length);
  let peak = 0;
  for (let i = 0; i <= last; i++) {
    const edge = Math.min(1, i / fadeIn, (last - i) / fadeOut);
    result[i] = samples[i] * (0.5 - 0.5 * Math.cos(Math.PI * edge));
    peak = Math.max(peak, Math.abs(result[i]));
  }
  for (let i = 0; i <= last; i++) result[i] *= PLUCK.level / peak;
  return result;
}

/** Готовий звук ноти частотою frequency, Гц. timbre — ключ PLUCK.timbres. Чиста функція. */
export function renderPluck({ frequency, sampleRate, timbre = PLUCK.defaultTimbre }) {
  const { string, body, room } = PLUCK.timbres[timbre];
  const pluck = PLUCK.plucks[PLUCK.defaultPluck];
  const length = Math.round(PLUCK.seconds * sampleRate);
  const dry = renderString({ frequency, sampleRate, length, string, pluck });
  const wet = addRoom(addBody(dry, sampleRate, body, pluck.knock), sampleRate, room);
  return finish(wet, sampleRate, scale(pluck.attack, frequency));
}

function getSamples(options) {
  const key = Object.values(options).join();
  if (!cache.has(key)) {
    if (cache.size >= PLUCK.cacheSize) cache.delete(cache.keys().next().value); // найдавніша
    cache.set(key, renderPluck(options));
  }
  return cache.get(key);
}

/** Обчислює ноту заздалегідь: далі playPluck зіграє її без затримки. */
export function preparePluck(context, { frequency, timbre = PLUCK.defaultTimbre }) {
  getSamples({ frequency, timbre, sampleRate: context.sampleRate });
}

/** Грає ноту в момент time. stop() обриває її без клацання. */
export function playPluck(context, destination, time, { frequency, timbre = PLUCK.defaultTimbre }) {
  const samples = getSamples({ frequency, timbre, sampleRate: context.sampleRate });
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
