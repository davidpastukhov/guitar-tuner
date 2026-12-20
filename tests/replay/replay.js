// Розбір одного запису: розмітка, прогін тюнера, метрики. Без DOM: працює й у фоновому потоці.

import { describe, findOnsets, labelStrikes, noiseSegments } from './analysis.js';
import { measureFile } from './metrics.js';
import { runTuner } from './run.js';
import { decodeWav } from './wav.js';

/** Увесь розбір одного запису. buffer — WAV, name — шлях (за ним — інструмент і запис, якщо немає метаданих). */
export function replayRecording(buffer, name) {
  const { samples, sampleRate, meta } = decodeWav(buffer);
  const info = describe(meta, name);
  const duration = samples.length / sampleRate;
  const { onsets, floor, level, hopSeconds } = findOnsets(samples, sampleRate);
  const strikes = info.take === '3-noise' ? [] : labelStrikes(samples, sampleRate, info, { onsets, floor });
  const segments = info.take === '3-noise' ? noiseSegments(info, duration) : [];
  const frames = runTuner(samples, sampleRate, info);
  const measure = measureFile(frames, info, { strikes, onsets, segments });
  return { name, info, meta, sampleRate, duration, onsets, strikes, segments, frames, measure, level, hopSeconds, floor };
}
