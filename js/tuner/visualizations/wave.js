// «Хвиля»: вертикальна стрічка кардіографа. Центи — по горизонталі, час тече знизу вгору.

import { COLORS, TUNING, WAVE } from '../../config.js';
import { formatCents } from '../notes.js';

/** Візуалізація сама показує центи, тому велике число під нотою зайве. */
export const showsCents = true;

const HISTORY_MS = WAVE.historySeconds * 1000;

let canvas = null;
let context = null;
let observer = null;
let width = 0;
let height = 0;
let segments = []; // неперервні лінії: масиви точок { time, cents, color }
let head = null; // поточне значення: { time, cents, color, note, label }
let lastUpdate = 0;

export function init(element) {
  canvas = element;
  context = canvas.getContext('2d');
  observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
}

/** Викликається щокадру. cents = null — тиша: стрічка тече далі без нової лінії. */
export function update({ note, cents, color }) {
  const now = performance.now();
  if (cents === null) head = null;
  else addValue(note, cents, color, now);
  lastUpdate = now;
  dropOldPoints(now);
  draw(now);
}

export function destroy() {
  observer?.disconnect();
  context?.clearRect(0, 0, width, height);
  canvas = context = observer = head = null;
  segments = [];
}

function addValue(note, cents, color, now) {
  const elapsed = now - lastUpdate;
  // Інша струна або пауза у фоні: з'єднувати такі значення лінією немає сенсу.
  const isContinuous = head?.note === note && elapsed < WAVE.maxGapMs;
  const smoothed = isContinuous
    ? head.cents + (cents - head.cents) * (1 - Math.exp(-elapsed / WAVE.smoothingMs))
    : cents;
  head = { time: now, cents: smoothed, color, note, label: formatCents(cents) };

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

function resize() {
  const ratio = window.devicePixelRatio || 1;
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  draw(performance.now());
}

function toX(cents) {
  const limited = Math.max(-WAVE.rangeCents, Math.min(WAVE.rangeCents, cents));
  return width / 2 + (limited / WAVE.rangeCents) * (width / 2 - WAVE.dotRadius);
}

function toY(time, now) {
  const bottom = height - WAVE.labelSize;
  return bottom * (1 - (now - time) / HISTORY_MS);
}

function draw(now) {
  context.clearRect(0, 0, width, height);
  drawGrid();
  segments.forEach((points, i) => {
    const isCurrent = head && i === segments.length - 1;
    drawLine(isCurrent ? [...points, head] : points, now);
  });
  if (head) drawHead(now);
}

function drawGrid() {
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
