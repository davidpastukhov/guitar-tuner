// Розбір одного запису: розмітка, прогін тюнера, метрики. Без DOM: працює й у фоновому потоці.

import { describe, findOnsets, labelStrikes, noiseSegments } from './analysis.js';
import { measureFile } from './metrics.js';
import { runTuner } from './run.js';
import { decodeWav } from './wav.js';

/**
 * Увесь розбір одного запису. buffer — WAV, name — шлях (за ним — інструмент і запис, якщо немає метаданих).
 * onsets — удари; ignored — події, що не є ударами (глушіння, дотик, кілок; записи 1–2), з причиною.
 */
export function replayRecording(buffer, name) {
  const { samples, sampleRate, meta } = decodeWav(buffer);
  const info = describe(meta, name);
  const duration = samples.length / sampleRate;
  const found = findOnsets(samples, sampleRate);
  const { floor, level, hopSeconds } = found;
  const strikes = info.take === '3-noise' ? [] : labelStrikes(samples, sampleRate, info, { onsets: found.onsets, floor });
  const onsets = found.onsets.filter((onset) => !onset.ignored);
  const ignored = found.onsets.filter((onset) => onset.ignored);
  const segments = info.take === '3-noise' ? noiseSegments(info, duration) : [];
  const frames = runTuner(samples, sampleRate, info);
  const measure = measureFile(frames, info, { strikes, onsets, segments });
  return { name, info, meta, sampleRate, duration, onsets, ignored, strikes, segments, frames, measure, level, hopSeconds, floor };
}
