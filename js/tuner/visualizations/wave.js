// «Хвиля»: вертикальна стрічка кардіографа. Центи — по горизонталі, час тече знизу вгору.

import { COLORS, TUNING, WAVE } from '../../config.js';
import { formatCents } from '../notes.js';
import { centsToPosition, createCanvasView } from './canvas-view.js';

/** Візуалізація сама показує центи, тому велике число під нотою зайве. */
export const showsCents = true;

const HISTORY_MS = WAVE.historySeconds * 1000;

let view = null;
let segments = []; // неперервні лінії: масиви точок { time, cents, color }
let head = null; // поточне значення: { time, cents, color, note, label }
let lastUpdate = 0;

export function init(canvas) {
  view = createCanvasView(canvas, () => draw(performance.now()));
  draw(performance.now());
}

/** Під час тиші стрічка тече далі без нової лінії. */
export function update({ note, cents, color }) {
  const now = performance.now();
  if (cents === null) head = null;
  else addValue(note, cents, color, now);
  lastUpdate = now;
  dropOldPoints(now);
  draw(now);
}

export function destroy() {
  view?.destroy();
  view = head = null;
  segments = [];
}

function addValue(note, cents, color, now) {
  // Інша струна або пауза у фоні: з'єднувати такі значення лінією немає сенсу.
  const isContinuous = head?.note === note && now - lastUpdate < WAVE.maxGapMs;
  head = { time: now, cents, color, note, label: formatCents(cents) };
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
  drawZone();
  for (const cents of WAVE.guides) {
    drawGuide(-cents);
    drawGuide(cents);
  }

  const { context, width, height } = view;
  context.strokeStyle = COLORS.zeroLine;
  context.lineWidth = 1;
  context.lineCap = 'butt';
  context.setLineDash([3, 5]);
  drawVertical(width / 2, 0, height);
  context.setLineDash([]);
}

// Зелена зона: рівна всередині, з м'яким переходом на межах.
function drawZone() {
  const { context, height } = view;
  const edge = TUNING.inTuneCents + WAVE.zoneFadeCents;
  const left = toX(-edge);
  const right = toX(edge);
  // Перехід завширшки 2 × zoneFadeCents, тобто межа зони — посередині нього.
  const fade = WAVE.zoneFadeCents / edge;
  const gradient = context.createLinearGradient(left, 0, right, 0);
  gradient.addColorStop(0, COLORS.inTuneZoneEdge);
  gradient.addColorStop(fade, COLORS.inTuneZone);
  gradient.addColorStop(1 - fade, COLORS.inTuneZone);
  gradient.addColorStop(1, COLORS.inTuneZoneEdge);
  context.fillStyle = gradient;
  context.fillRect(left, 0, right - left, height);
}

function drawGuide(cents) {
  const { context, height } = view;
  const x = toX(cents);
  const isLabelled = WAVE.labelled.includes(Math.abs(cents));
  const top = isLabelled ? WAVE.guideLabelSize * 1.5 : 0;
  context.strokeStyle = COLORS.guide;
  context.lineWidth = 1;
  context.lineCap = 'butt';
  drawVertical(x, top, height);
  if (!isLabelled) return;
  context.fillStyle = COLORS.scale;
  context.font = `${WAVE.guideLabelSize}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'top';
  context.fillText(formatCents(cents), x, 0);
}

function drawVertical(x, from, to) {
  const { context } = view;
  context.beginPath();
  context.moveTo(x, from);
  context.lineTo(x, to);
  context.stroke();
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
