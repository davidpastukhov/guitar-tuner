// «Мінімал»: велика нота, центи й колір усього екрана. Canvas не потрібен, вигляд — у style.css.

import { MINIMAL } from '../../config.js';

export const showsCents = false;

const { classList, style } = document.body;
let shownColor = null;

export function init() {
  classList.add('is-minimal');
  style.setProperty('--tint-share', `${MINIMAL.tintPercent}%`);
}

export function update({ color }) {
  if (color === shownColor) return;
  shownColor = color;
  // Без кольору (тиша) діє звичайний темний фон.
  if (color) style.setProperty('--tint', color);
  else style.removeProperty('--tint');
}

export function destroy() {
  classList.remove('is-minimal');
  style.removeProperty('--tint');
  style.removeProperty('--tint-share');
  shownColor = null;
}
