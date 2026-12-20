// Спільне для візуалізацій на canvas: розмір, чіткість на щільних екранах, шкала центів.

import { VISUAL } from '../../config.js';
import { COLORS } from '../../theme.js';
import { formatCents } from '../notes.js';

/** onResize викликається після кожної зміни розміру: вона стирає малюнок. */
export function createCanvasView(canvas, onResize) {
  const context = canvas.getContext('2d');
  const view = { context, width: 0, height: 0, clear, destroy };
  const observer = new ResizeObserver(() => {
    resize();
    onResize();
  });

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    view.width = canvas.clientWidth;
    view.height = canvas.clientHeight;
    canvas.width = Math.round(view.width * ratio);
    canvas.height = Math.round(view.height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function clear() {
    context.clearRect(0, 0, view.width, view.height);
  }

  function destroy() {
    observer.disconnect();
    clear();
  }

  resize();
  observer.observe(canvas);
  return view;
}

/** Центи → місце на осі від −1 до +1. Більші відхилення притискаються до краю. */
export function centsToPosition(cents) {
  return Math.max(-1, Math.min(1, cents / VISUAL.rangeCents));
}

/** Підписи шкали, однакові в усіх візуалізаціях. place(cents) повертає { x, y } центра. */
export function drawScaleLabels({ context }, place) {
  context.fillStyle = COLORS.scale;
  context.font = `500 ${VISUAL.labelSize}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const cents of VISUAL.labelled) {
    const { x, y } = place(cents);
    context.fillText(formatCents(cents), x, y);
  }
}

/** Поділки шкали: викликає draw(cents, isMajor) для кожної. */
export function forEachTick(draw) {
  const { rangeCents, tickCents, majorTickCents } = VISUAL;
  for (let cents = -rangeCents; cents <= rangeCents; cents += tickCents) {
    draw(cents, cents % majorTickCents === 0);
  }
}

/** Градієнт, що тане на обох кінцях. fade — частка довжини, на якій з'являється колір. */
export function createFadingGradient({ context }, [x0, y0, x1, y1], color, transparent, fade) {
  const gradient = context.createLinearGradient(x0, y0, x1, y1);
  gradient.addColorStop(0, transparent);
  gradient.addColorStop(fade, color);
  gradient.addColorStop(1 - fade, color);
  gradient.addColorStop(1, transparent);
  return gradient;
}
