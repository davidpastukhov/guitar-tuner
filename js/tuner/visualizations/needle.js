// «Стрілка»: аналоговий індикатор із дугою від −50 до +50 центів.

import { NEEDLE, TUNING, VISUAL } from '../../config.js';
import { COLORS } from '../../theme.js';
import {
  centsToPosition, createCanvasView, createFadingGradient, drawScaleLabels, forEachTick,
} from './canvas-view.js';

export const showsCents = false;

const MAX_ANGLE = (NEEDLE.maxAngleDegrees * Math.PI) / 180;

let view = null;
let value = null; // { cents, color } або null, якщо тиша

export function init(canvas) {
  value = null;
  view = createCanvasView(canvas, draw);
  draw();
}

export function update({ cents, color }) {
  value = cents === null ? null : { cents, color };
  draw();
}

export function destroy() {
  view?.destroy();
  view = value = null;
}

// 0 центів — угору, від'ємні — ліворуч.
function toAngle(cents) {
  return centsToPosition(cents) * MAX_ANGLE - Math.PI / 2;
}

function layout() {
  const margin = VISUAL.labelSize * 2;
  const radius = Math.max(0, Math.min(
    (view.width / 2 - margin) / Math.sin(MAX_ANGLE),
    view.height - margin - NEEDLE.topGap - NEEDLE.hubRadius,
  ));
  // Центруємо по вертикалі весь індикатор: підписи, дугу й вісь стрілки.
  const y = (view.height + radius + margin + NEEDLE.topGap - NEEDLE.hubRadius) / 2;
  return { x: view.width / 2, y, radius };
}

function pointAt({ x, y }, cents, distance) {
  const angle = toAngle(cents);
  return { x: x + distance * Math.cos(angle), y: y + distance * Math.sin(angle) };
}

function draw() {
  const dial = layout();
  view.clear();
  if (dial.radius === 0) return;
  drawZone(dial);
  drawArc(dial);
  forEachTick((cents, isMajor) => drawTick(dial, cents, isMajor));
  drawScaleLabels(view, NEEDLE.labelled, (cents) => pointAt(dial, cents, dial.radius + VISUAL.labelSize * 1.2));
  if (value) drawNeedle(dial);
  drawHub(dial);
}

// Зелений сектор, що проступає ближче до дуги.
function drawZone({ x, y, radius }) {
  const { context } = view;
  const gradient = context.createRadialGradient(x, y, radius * 0.35, x, y, radius);
  gradient.addColorStop(0, COLORS.zoneEdge);
  gradient.addColorStop(1, COLORS.zoneStrong);
  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(x, y);
  context.arc(x, y, radius, toAngle(-TUNING.inTuneCents), toAngle(TUNING.inTuneCents));
  context.fill();
}

function drawArc({ x, y, radius }) {
  const { context } = view;
  const left = x - radius * Math.sin(MAX_ANGLE);
  const right = x + radius * Math.sin(MAX_ANGLE);
  context.lineCap = 'butt';
  context.lineWidth = NEEDLE.arcWidth;
  context.strokeStyle = createFadingGradient(view, [left, 0, right, 0], COLORS.axis, COLORS.axisEdge, 0.2);
  context.beginPath();
  context.arc(x, y, radius, toAngle(-VISUAL.rangeCents), toAngle(VISUAL.rangeCents));
  context.stroke();

  context.strokeStyle = COLORS.inTune;
  context.lineWidth = NEEDLE.arcWidth * 1.5;
  context.beginPath();
  context.arc(x, y, radius, toAngle(-TUNING.inTuneCents), toAngle(TUNING.inTuneCents));
  context.stroke();
}

function drawTick(dial, cents, isMajor) {
  const { context } = view;
  const start = pointAt(dial, cents, dial.radius - NEEDLE.tickGap);
  const length = isMajor ? NEEDLE.majorTick : NEEDLE.minorTick;
  const end = pointAt(dial, cents, dial.radius - NEEDLE.tickGap - length);
  context.strokeStyle = isMajor ? COLORS.axis : COLORS.guide;
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(start.x, start.y);
  context.lineTo(end.x, end.y);
  context.stroke();
}

// Стрілка трохи звужується догори й має заокруглений кінець.
function drawNeedle(dial) {
  const { context } = view;
  const angle = toAngle(value.cents);
  const side = Math.PI / 2;
  const tipRadius = NEEDLE.needleTipWidth / 2;
  const tip = pointAt(dial, value.cents, dial.radius - NEEDLE.tickGap - tipRadius);
  context.fillStyle = value.color;
  context.beginPath();
  context.arc(dial.x, dial.y, NEEDLE.needleWidth / 2, angle + side, angle - side);
  context.arc(tip.x, tip.y, tipRadius, angle - side, angle + side);
  context.fill();
}

function drawHub({ x, y }) {
  const { context } = view;
  context.beginPath();
  context.arc(x, y, NEEDLE.hubRadius, 0, 2 * Math.PI);
  context.fillStyle = COLORS.background;
  context.fill();
  context.strokeStyle = value?.color ?? COLORS.axis;
  context.lineWidth = 2;
  context.stroke();
}
