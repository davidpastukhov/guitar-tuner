// «Хвиля»: вертикальна стрічка кардіографа. Центи — по горизонталі, час тече знизу вгору.

import { TUNING, WAVE } from '../../config.js';
import { COLORS } from '../../theme.js';
import { formatCents } from '../notes.js';
import {
  centsToPosition, createCanvasView, createFadingGradient, drawScaleLabels,
} from './canvas-view.js';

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
  return view.width / 2 + centsToPosition(cents) * (view.width / 2 - WAVE.margin);
}

// Полотно закінчується над рядком підписів.
function getBottom() {
  return view.height - WAVE.axisHeight;
}

function toY(time, now) {
  return (getBottom() - WAVE.headOffset) * (1 - (now - time) / HISTORY_MS);
}

function draw(now) {
  view.clear();
  drawGrid();
  segments.forEach((points, i) => {
    const isCurrent = head && i === segments.length - 1;
    drawLine(isCurrent ? [...points, head] : points, now);
  });
  fadeEdges();
  drawScaleLabels(view, WAVE.labelled, (cents) => ({ x: toX(cents), y: view.height - WAVE.axisHeight / 2 }));
  if (head) drawHead(now);
}

function drawGrid() {
  const { context } = view;
  // Зелена зона з м'яким переходом: її межа — посередині переходу.
  const edge = TUNING.inTuneCents + WAVE.zoneFadeCents;
  const left = toX(-edge);
  const right = toX(edge);
  context.fillStyle = createFadingGradient(
    view, [left, 0, right, 0], COLORS.zone, COLORS.zoneEdge, WAVE.zoneFadeCents / edge,
  );
  context.fillRect(left, 0, right - left, getBottom());

  context.lineWidth = 1;
  context.lineCap = 'butt';
  context.strokeStyle = COLORS.guide;
  for (const cents of WAVE.guides) {
    drawVertical(toX(-cents));
    drawVertical(toX(cents));
  }
  context.strokeStyle = COLORS.zeroLine;
  context.setLineDash([3, 5]);
  drawVertical(toX(0));
  context.setLineDash([]);
}

function drawVertical(x) {
  const { context } = view;
  context.beginPath();
  context.moveTo(x, 0);
  context.lineTo(x, getBottom());
  context.stroke();
}

// Полотно й лінія плавно тануть угорі та внизу замість різкого обриву.
function fadeEdges() {
  const { context, width, height } = view;
  const bottom = getBottom();
  if (bottom <= 0) return;
  const mask = context.createLinearGradient(0, 0, 0, bottom);
  mask.addColorStop(0, 'rgba(0, 0, 0, 0)');
  mask.addColorStop(WAVE.topFade, 'rgba(0, 0, 0, 1)');
  mask.addColorStop(1 - WAVE.bottomFade, 'rgba(0, 0, 0, 1)');
  mask.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.globalCompositeOperation = 'destination-in';
  context.fillStyle = mask;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = 'source-over';
}

// Плавна крива замість ламаної: відрізки з'єднують середини між точками, а самі точки лише
// вигинають лінію.
function drawLine(points, now) {
  const { context } = view;
  const at = (i) => ({ x: toX(points[i].cents), y: toY(points[i].time, now) });
  const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  context.lineWidth = WAVE.lineWidth;
  context.lineCap = context.lineJoin = 'round';
  let i = 1;
  while (i < points.length) {
    // Сусідні відрізки одного кольору малюємо одним шляхом: так швидше.
    const { color } = points[i];
    context.strokeStyle = color;
    context.beginPath();
    let previous = at(i - 1);
    const start = i === 1 ? previous : middle(at(i - 2), previous);
    context.moveTo(start.x, start.y);
    for (; i < points.length && points[i].color === color; i++) {
      const point = at(i);
      const end = middle(previous, point);
      context.quadraticCurveTo(previous.x, previous.y, end.x, end.y);
      previous = point;
    }
    // Кінець лінії — сама точка поточного значення.
    if (i === points.length) context.lineTo(previous.x, previous.y);
    context.stroke();
  }
}

// Маленька точка в легкому ореолі, поруч — число центів.
function drawHead(now) {
  const { context, width } = view;
  const x = toX(head.cents);
  const y = toY(head.time, now);
  context.fillStyle = head.color;
  context.globalAlpha = 0.2;
  drawCircle(x, y, WAVE.haloRadius);
  context.globalAlpha = 1;
  drawCircle(x, y, WAVE.dotRadius);

  context.font = `600 ${WAVE.labelSize}px system-ui, sans-serif`;
  context.textBaseline = 'middle';
  const gap = WAVE.haloRadius + 8;
  // Біля правого краю число переходить ліворуч від точки.
  const fits = x + gap + context.measureText('+000').width <= width;
  context.textAlign = fits ? 'left' : 'right';
  context.fillText(head.label, fits ? x + gap : x - gap, y);
}

function drawCircle(x, y, radius) {
  const { context } = view;
  context.beginPath();
  context.arc(x, y, radius, 0, 2 * Math.PI);
  context.fill();
}
