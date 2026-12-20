// «Шкала»: горизонтальна лінійка з поділками й повзунком. Центр — 0 центів.

import { BAR, TUNING, VISUAL } from '../../config.js';
import { COLORS } from '../../theme.js';
import {
  centsToPosition, createCanvasView, createFadingGradient, drawScaleLabels, forEachTick,
} from './canvas-view.js';

export const showsCents = false;

let view = null;
let value = null; // { cents } або null, якщо тиша

export function init(canvas) {
  value = null;
  view = createCanvasView(canvas, draw);
  draw();
}

export function update({ cents }) {
  value = cents === null ? null : { cents };
  draw();
}

export function destroy() {
  view?.destroy();
  view = value = null;
}

function toX(cents) {
  // Відступ, щоб на краях уміщалися повзунок і підписи.
  return view.width / 2 + centsToPosition(cents) * (view.width / 2 - BAR.margin);
}

function draw() {
  const { context, height } = view;
  const middle = height / 2;
  view.clear();
  drawZone(middle);

  // Вісь, що тане на краях.
  const left = toX(-VISUAL.rangeCents);
  const right = toX(VISUAL.rangeCents);
  context.fillStyle = createFadingGradient(view, [left, 0, right, 0], COLORS.axis, COLORS.axisEdge, 0.15);
  context.fillRect(left, middle - 0.5, right - left, 1);

  forEachTick((cents, isMajor) => {
    const length = isMajor ? BAR.majorTick : BAR.minorTick;
    context.fillStyle = isMajor ? COLORS.axis : COLORS.guide;
    context.fillRect(toX(cents) - 0.5, middle - length / 2, 1, length);
  });
  const labelY = middle + BAR.sliderHeight / 2 + VISUAL.labelSize * 1.5;
  drawScaleLabels(view, BAR.labelled, (cents) => ({ x: toX(cents), y: labelY }));
  if (value) drawSlider(middle);
}

// Зелена зона з м'якими верхнім і нижнім краями.
function drawZone(middle) {
  const { context } = view;
  const top = middle - BAR.zoneHeight / 2;
  const left = toX(-TUNING.inTuneCents);
  context.fillStyle = createFadingGradient(
    view, [0, top, 0, top + BAR.zoneHeight], COLORS.zoneStrong, COLORS.zoneEdge, 0.4,
  );
  context.fillRect(left, top, toX(TUNING.inTuneCents) - left, BAR.zoneHeight);
}

// Тонка риска з кружечком угорі. Контур кольору фону відділяє її від поділок.
function drawSlider(middle) {
  const { context } = view;
  const x = toX(value.cents);
  const top = middle - BAR.sliderHeight / 2;
  const path = new Path2D();
  path.roundRect(x - BAR.sliderWidth / 2, top, BAR.sliderWidth, BAR.sliderHeight, BAR.sliderWidth / 2);
  path.arc(x, top, BAR.knobRadius, 0, 2 * Math.PI);
  context.strokeStyle = COLORS.background;
  context.lineWidth = BAR.sliderOutline * 2; // внутрішню половину перекриє заливка
  context.stroke(path);
  context.fillStyle = COLORS.slider;
  context.fill(path);
}
