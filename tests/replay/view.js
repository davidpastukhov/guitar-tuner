// Графік одного запису: що показав тюнер проти того, що було насправді. Лише для tests/replay.html.

import { RULES } from './metrics.js';

const PX_PER_SECOND = 60;
const HEIGHT = 340;
const LEVEL_HEIGHT = 50;

const midi = (hz) => 69 + 12 * Math.log2(hz / 440);

/** Малює result (від replayRecording) на новому canvas і повертає його. */
export function drawRecording(result) {
  const { info, duration, frames, strikes, onsets, segments, level, hopSeconds } = result;
  const canvas = document.createElement('canvas');
  const ratio = devicePixelRatio || 1;
  const width = Math.ceil(duration * PX_PER_SECOND) + 60;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${HEIGHT}px`;
  canvas.width = width * ratio;
  canvas.height = HEIGHT * ratio;
  const g = canvas.getContext('2d');
  g.scale(ratio, ratio);
  g.fillStyle = '#14181c';
  g.fillRect(0, 0, width, HEIGHT);

  const pitches = info.targets.map(midi);
  const low = Math.min(...pitches) - 4;
  const high = Math.max(...pitches) + 6;
  const plotHeight = HEIGHT - LEVEL_HEIGHT - 20;
  const x = (t) => 40 + t * PX_PER_SECOND;
  const y = (m) => 10 + (high - m) / (high - low) * plotHeight;

  // Запис 3: що рахується (червонуватий фон) і що ні (сірий).
  for (const segment of segments) {
    g.fillStyle = segment.count ? 'rgba(255, 92, 92, 0.07)' : 'rgba(154, 164, 171, 0.12)';
    g.fillRect(x(segment.from), 0, (segment.to - segment.from) * PX_PER_SECOND, HEIGHT - LEVEL_HEIGHT);
    g.fillStyle = '#9aa4ab';
    g.font = '12px system-ui';
    g.fillText(segment.id, x(segment.from) + 4, 14);
  }

  // Струни строю.
  g.font = '12px system-ui';
  info.notes.forEach((note, i) => {
    g.strokeStyle = 'rgba(242, 244, 245, 0.12)';
    g.beginPath();
    g.moveTo(40, y(pitches[i]));
    g.lineTo(width, y(pitches[i]));
    g.stroke();
    g.fillStyle = '#9aa4ab';
    g.fillText(note, 4, y(pitches[i]) + 4);
  });

  // Удари: зелена лінія — врахований, сіра пунктирна — сумнівний або шум.
  const labelled = new Map(strikes.map((strike) => [strike.time, strike]));
  for (const onset of onsets) {
    const strike = labelled.get(onset.time);
    const counted = strike && !strike.doubt;
    g.strokeStyle = counted ? 'rgba(74, 222, 128, 0.5)' : 'rgba(154, 164, 171, 0.5)';
    g.setLineDash(counted ? [] : [4, 4]);
    g.beginPath();
    g.moveTo(x(onset.time), 0);
    g.lineTo(x(onset.time), HEIGHT - LEVEL_HEIGHT);
    g.stroke();
    if (strike?.strength === 'loud') {
      g.fillStyle = '#facc15';
      g.fillText('сильно', x(onset.time) + 3, HEIGHT - LEVEL_HEIGHT - 6);
    }
  }
  // Не удари (глушіння, дотик, кілок): коротка позначка внизу.
  g.strokeStyle = 'rgba(96, 165, 250, 0.6)';
  for (const onset of result.ignored ?? []) {
    g.beginPath();
    g.moveTo(x(onset.time), HEIGHT - LEVEL_HEIGHT - 16);
    g.lineTo(x(onset.time), HEIGHT - LEVEL_HEIGHT);
    g.stroke();
  }
  g.setLineDash([]);

  // Насправді: висота кожного врахованого удару.
  g.strokeStyle = '#f2f4f5';
  g.lineWidth = 2;
  for (const strike of strikes) {
    if (strike.doubt || !strike.track.length) continue;
    g.beginPath();
    strike.track.forEach((point, i) => (i ? g.lineTo : g.moveTo).call(g, x(point.time), y(midi(point.hz))));
    g.stroke();
  }
  g.lineWidth = 1;

  // Показав тюнер: зелене — та струна, червоне — інша, жовте — нота на шумі.
  let s = -1;
  for (let n = 0; n < frames.time.length; n++) {
    const index = frames.index[n];
    if (index < 0) continue;
    const t = frames.time[n];
    while (s + 1 < strikes.length && strikes[s + 1].time <= t) s++;
    const strike = strikes[s];
    let color = '#facc15';
    if (info.take !== '3-noise') {
      if (!strike || strike.doubt || strike.string === null) color = '#9aa4ab';
      else if (index === strike.string) color = '#4ade80';
      // Перші миті після удару ще видно попередню струну: метрики це не рахують помилкою.
      else color = t - strike.time < RULES.oldSeconds ? '#9aa4ab' : '#ff5c5c';
    }
    g.fillStyle = color;
    g.fillRect(x(t) - 1, y(pitches[index] + frames.cents[n] / 100) - 1, 2, 2);
  }

  // Гучність, дБ.
  const base = HEIGHT - 4;
  g.strokeStyle = '#7d878e';
  g.beginPath();
  for (let n = 0; n < level.length; n += 2) {
    const db = Math.max(-80, 20 * Math.log10(level[n] + 1e-9));
    const yy = base - (db + 80) / 80 * (LEVEL_HEIGHT - 6);
    (n ? g.lineTo : g.moveTo).call(g, x(n * hopSeconds), yy);
  }
  g.stroke();

  // Секунди.
  g.fillStyle = '#7d878e';
  for (let t = 0; t <= duration; t += 5) g.fillText(`${t} с`, x(t) + 2, HEIGHT - LEVEL_HEIGHT - 20 + 14);
  return canvas;
}
