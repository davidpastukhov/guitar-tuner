// «Стрілка»: аналоговий індикатор із дугою від −50 до +50 центів.

import { COLORS, NEEDLE, TUNING, VISUAL } from '../../config.js';
import { formatCents } from '../notes.js';
import { centsToPosition, createCanvasView } from './canvas-view.js';
import { createCentsSmoother } from './smoothing.js';

export const showsCents = false;

const MAX_ANGLE = (NEEDLE.maxAngleDegrees * Math.PI) / 180;

let view = null;
let smoother = null;
let value = null; // { cents, color } або null, якщо тиша

export function init(canvas) {
  smoother = createCentsSmoother(VISUAL);
  value = null;
  view = createCanvasView(canvas, draw);
  draw();
}

export function update({ note, cents, color }) {
  const smoothed = smoother.push(note, cents, performance.now());
  value = smoothed && { cents: smoothed.cents, color };
  draw();
}

export function destroy() {
  view?.destroy();
  view = smoother = value = null;
}

// 0 центів — угору, від'ємні — ліворуч.
function toAngle(cents) {
  return centsToPosition(cents) * MAX_ANGLE - Math.PI / 2;
}

function layout() {
  const margin = NEEDLE.labelSize * 2;
  const radius = Math.max(0, Math.min(
    (view.width / 2 - margin) / Math.sin(MAX_ANGLE),
    view.height - margin - NEEDLE.hubRadius,
  ));
  // Центруємо по вертикалі весь індикатор: підписи, дугу й вісь стрілки.
  const y = (view.height + radius + margin - NEEDLE.hubRadius) / 2;
  return { x: view.width / 2, y, radius };
}

function draw() {
  const { context } = view;
  const dial = layout();
  view.clear();
  if (dial.radius === 0) return;

  context.lineCap = 'butt';
  drawArc(dial, -VISUAL.rangeCents, VISUAL.rangeCents, COLORS.track);
  drawArc(dial, -TUNING.inTuneCents, TUNING.inTuneCents, COLORS.inTune);
  for (let cents = -VISUAL.rangeCents; cents <= VISUAL.rangeCents; cents += NEEDLE.tickCents) {
    drawTick(dial, cents);
  }
  for (const cents of [-VISUAL.rangeCents, 0, VISUAL.rangeCents]) drawLabel(dial, cents);

  if (value) drawRay(dial, value.cents, 0, dial.radius - NEEDLE.arcWidth, NEEDLE.needleWidth, value.color);
  context.fillStyle = value?.color ?? COLORS.scale;
  context.beginPath();
  context.arc(dial.x, dial.y, NEEDLE.hubRadius, 0, 2 * Math.PI);
  context.fill();
}

function drawArc({ x, y, radius }, from, to, color) {
  const { context } = view;
  context.strokeStyle = color;
  context.lineWidth = NEEDLE.arcWidth;
  context.beginPath();
  context.arc(x, y, radius, toAngle(from), toAngle(to));
  context.stroke();
}

function drawRay({ x, y }, cents, from, to, width, color) {
  const { context } = view;
  const angle = toAngle(cents);
  context.strokeStyle = color;
  context.lineWidth = width;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(x + from * Math.cos(angle), y + from * Math.sin(angle));
  context.lineTo(x + to * Math.cos(angle), y + to * Math.sin(angle));
  context.stroke();
}

function drawTick(dial, cents) {
  const end = dial.radius - NEEDLE.arcWidth;
  drawRay(dial, cents, end - NEEDLE.tickLength, end, 2, COLORS.scale);
}

function drawLabel({ x, y, radius }, cents) {
  const { context } = view;
  const angle = toAngle(cents);
  const distance = radius + NEEDLE.arcWidth / 2 + NEEDLE.labelSize;
  context.fillStyle = COLORS.scale;
  context.font = `${NEEDLE.labelSize}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(formatCents(cents), x + distance * Math.cos(angle), y + distance * Math.sin(angle));
}
