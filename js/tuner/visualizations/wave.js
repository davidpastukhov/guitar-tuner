// «Хвиля»: вертикальна стрічка кардіографа. Центи — по горизонталі, час тече знизу вгору.

import { COLORS, TUNING, VISUAL, WAVE } from '../../config.js';
import { formatCents } from '../notes.js';
import { centsToPosition, createCanvasView } from './canvas-view.js';
import { createCentsSmoother } from './smoothing.js';

/** Візуалізація сама показує центи, тому велике число під нотою зайве. */
export const showsCents = true;

const HISTORY_MS = WAVE.historySeconds * 1000;

let view = null;
let smoother = null;
let segments = []; // неперервні лінії: масиви точок { time, cents, color }
let head = null; // поточне значення: { time, cents, color, label }

export function init(canvas) {
  smoother = createCentsSmoother(VISUAL);
  view = createCanvasView(canvas, () => draw(performance.now()));
  draw(performance.now());
}

/** Під час тиші стрічка тече далі без нової лінії. */
export function update({ note, cents, color }) {
  const now = performance.now();
  const smoothed = smoother.push(note, cents, now);
  if (smoothed) addValue(smoothed, formatCents(cents), color, now);
  else head = null;
  dropOldPoints(now);
  draw(now);
}

export function destroy() {
  view?.destroy();
  view = smoother = head = null;
  segments = [];
}

function addValue({ cents, isContinuous }, label, color, now) {
  head = { time: now, cents, color, label };
  // Інша струна або пауза у фоні: з'єднувати такі значення лінією немає сенсу.
  if (!isContinuous) segments.push([]);
  const points = segments[segments.length - 1];
  const last = points[points.length - 1];
  if (!last || now - last.time >= WAVE.pointMs) points.push(head);
}

function dropOldPoints(now) {
  const oldest = now - HISTORY_MS;
  for (const points of segments) {
    // Одну точку за верхнім краєм лишаємо, щоб лінія доходила до краю.
    while (points.length > 1 && points[1].time < oldest) points.shift();
  }
  segments = segments.filter((points) => points[points.length - 1].time >= oldest);
}

function toX(cents) {
  return view.width / 2 + centsToPosition(cents) * (view.width / 2 - WAVE.dotRadius);
}

function toY(time, now) {
  const bottom = view.height - WAVE.labelSize;
  return bottom * (1 - (now - time) / HISTORY_MS);
}

function draw(now) {
  view.clear();
  drawGrid();
  segments.forEach((points, i) => {
    const isCurrent = head && i === segments.length - 1;
    drawLine(isCurrent ? [...points, head] : points, now);
  });
  if (head) drawHead(now);
}

function drawGrid() {
  const { context, width, height } = view;
  const left = toX(-TUNING.inTuneCents);
  context.fillStyle = COLORS.inTuneZone;
  context.fillRect(left, 0, toX(TUNING.inTuneCents) - left, height);

  context.strokeStyle = COLORS.zeroLine;
  context.lineWidth = 2;
  context.lineCap = 'butt';
  context.setLineDash([6, 8]);
  context.beginPath();
  context.moveTo(width / 2, 0);
  context.lineTo(width / 2, height);
  context.stroke();
  context.setLineDash([]);
}

function drawLine(points, now) {
  const { context } = view;
  context.lineWidth = WAVE.lineWidth;
  context.lineCap = context.lineJoin = 'round';
  let i = 1;
  while (i < points.length) {
    // Сусідні відрізки одного кольору малюємо одним шляхом: так швидше.
    const { color } = points[i];
    context.strokeStyle = color;
    context.beginPath();
    context.moveTo(toX(points[i - 1].cents), toY(points[i - 1].time, now));
    for (; i < points.length && points[i].color === color; i++) {
      context.lineTo(toX(points[i].cents), toY(points[i].time, now));
    }
    context.stroke();
  }
}

function drawHead(now) {
  const { context, width } = view;
  const x = toX(head.cents);
  const y = toY(head.time, now);
  context.fillStyle = head.color;
  context.beginPath();
  context.arc(x, y, WAVE.dotRadius, 0, 2 * Math.PI);
  context.fill();

  context.font = `700 ${WAVE.labelSize}px system-ui, sans-serif`;
  context.textBaseline = 'middle';
  const gap = WAVE.dotRadius * 2;
  // Біля правого краю число переходить ліворуч від кружечка.
  const fits = x + gap + context.measureText('+000').width <= width;
  context.textAlign = fits ? 'left' : 'right';
  context.fillText(head.label, fits ? x + gap : x - gap, y);
}
