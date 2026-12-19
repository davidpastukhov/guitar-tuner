// «Шкала»: горизонтальна смуга з повзунком. Центр — 0 центів.

import { BAR, COLORS, TUNING, VISUAL } from '../../config.js';
import { formatCents } from '../notes.js';
import { centsToPosition, createCanvasView } from './canvas-view.js';
import { createCentsSmoother } from './smoothing.js';

export const showsCents = false;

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

function toX(cents) {
  // Відступ, щоб на краях уміщалися повзунок і підписи.
  return view.width / 2 + centsToPosition(cents) * (view.width / 2 - BAR.margin);
}

function draw() {
  const { context, height } = view;
  const middle = height / 2;
  view.clear();

  drawBand(-VISUAL.rangeCents, VISUAL.rangeCents, COLORS.track);
  drawBand(-TUNING.inTuneCents, TUNING.inTuneCents, COLORS.inTune);

  context.fillStyle = COLORS.scale;
  context.font = `${BAR.labelSize}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'top';
  for (const cents of [-VISUAL.rangeCents, 0, VISUAL.rangeCents]) {
    context.fillText(formatCents(cents), toX(cents), middle + BAR.sliderHeight / 2 + BAR.labelSize / 2);
  }

  if (!value) return;
  context.fillStyle = value.color;
  context.beginPath();
  context.roundRect(
    toX(value.cents) - BAR.sliderWidth / 2, middle - BAR.sliderHeight / 2,
    BAR.sliderWidth, BAR.sliderHeight, BAR.sliderWidth / 2,
  );
  context.fill();
}

function drawBand(from, to, color) {
  const left = toX(from);
  view.context.fillStyle = color;
  view.context.fillRect(left, (view.height - BAR.trackHeight) / 2, toX(to) - left, BAR.trackHeight);
}
