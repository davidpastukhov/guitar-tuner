// Спільне для візуалізацій на canvas: розмір, чіткість на щільних екранах, вісь центів.

import { VISUAL } from '../../config.js';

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
