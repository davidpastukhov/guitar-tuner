// Діаграма грифа: струни, лади, назви нот, пальці акорду. Лише малює й повідомляє про дотик;
// про акорди, строї та звук не знає. Кольори — змінні з css/theme.css.

import { svg } from './svg.js';

const FONT = 'font-family: system-ui, sans-serif; text-anchor: middle; dominant-baseline: central;';
const NUT = 5;
// Лади з крапками на грифі: за ними легше рахувати.
const INLAYS = [3, 5, 7, 9];

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function createText(text, x, y, size, color, weight = 600) {
  return svg('text', {
    x, y, style: `${FONT} font-size: ${size}px; font-weight: ${weight}; fill: var(${color});`,
  }, text);
}

// Над порожком: ○ — струна звучить відкритою, × — її не грають.
function createMark(fret, x, y, size) {
  const style = 'fill: none; stroke: var(--text); stroke-width: 2; stroke-linecap: round;';
  if (fret === 0) return svg('circle', { cx: x, cy: y, r: size, style });
  return svg('path', { d: `M${x - size} ${y - size}l${2 * size} ${2 * size}m0 ${-2 * size}l${-2 * size} ${2 * size}`, style });
}

/**
 * Гриф вертикально, порожок угорі, перша струна масиву — ліворуч (у гітари це найтовща, 6-та).
 *
 * strings — масив { name, note?, fret?, finger?, isAccent? }:
 *   name — для читання з екрана («Струна 6, E2»); note — підпис над струною;
 *   fret — null (без позначки), 'x' (не грати), 0 (відкрита) або номер ладу; finger — номер пальця;
 *   isAccent — виділити підпис.
 * frets — скільки ладів показати; spacing і fretHeight — відстані, px; showNumbers — номери струн унизу.
 * onStringTap(index) робить струни кнопками.
 *
 * Повертає { element, vibrate(index) }.
 */
export function createFretboard({
  strings, frets = 4, spacing = 24, fretHeight = 30, showNumbers = false, label = null, onStringTap = null,
}) {
  const top = 30;
  const width = spacing * strings.length;
  const bottom = top + NUT + frets * fretHeight;
  const height = bottom + (showNumbers ? 26 : 6);
  const toX = (index) => (index + 0.5) * spacing;
  const toY = (fret) => top + NUT + fret * fretHeight;

  const board = [
    svg('rect', { x: 0, y: top, width, height: bottom - top, rx: 4, style: 'fill: var(--wood);' }),
    ...INLAYS.filter((fret) => fret <= frets).map((fret) => svg('circle', {
      cx: width / 2, cy: toY(fret - 0.5), r: Math.min(5, spacing / 5), style: 'fill: var(--inlay);',
    })),
    svg('rect', { x: 0, y: top, width, height: NUT, rx: 2, style: 'fill: var(--nut);' }),
    ...Array.from({ length: frets }, (_, i) => svg('rect', {
      x: 0, y: toY(i + 1) - 1, width, height: 2, style: 'fill: var(--fret);',
    })),
  ];

  const lines = [];
  const groups = strings.map(({ name, note, fret = null, finger, isAccent }, index) => {
    const x = toX(index);
    // Товсті струни — ліворуч.
    const thickness = 3 - 1.8 * (index / Math.max(1, strings.length - 1));
    const line = svg('rect', {
      x: x - thickness / 2, y: top, width: thickness, height: bottom - top, style: 'fill: var(--string);',
    });
    lines.push(line);
    const group = svg('g', {}, line);
    if (note) group.append(createText(note, x, top - 14, 16, isAccent ? '--accent' : '--text'));
    if (fret === 'x' || fret === 0) group.append(createMark(fret, x, top - 12, Math.min(6, spacing / 4)));
    if (fret > 0) {
      const y = toY(fret - 0.5);
      group.append(svg('circle', { cx: x, cy: y, r: Math.min(11, spacing / 2 - 1), style: 'fill: var(--finger);' }));
      if (finger) group.append(createText(finger, x, y + 1, 14, '--finger-text', 700));
    }
    if (showNumbers) group.append(createText(strings.length - index, x, bottom + 15, 14, '--text-dim', 400));
    if (onStringTap) {
      const tap = () => {
        vibrate(index);
        onStringTap(index);
      };
      // Прозорий прямокутник: струна тонка, а дотик має бути зручним.
      group.prepend(svg('rect', { x: x - spacing / 2, y: 0, width: spacing, height, style: 'fill: transparent;' }));
      group.setAttribute('role', 'button');
      group.setAttribute('tabindex', '0');
      group.setAttribute('aria-label', name);
      group.style.cursor = 'pointer';
      group.addEventListener('click', tap);
      group.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        tap();
      });
    }
    return group;
  });

  /** Струна мить тремтить: видно, що саме звучить. */
  function vibrate(index) {
    if (reducedMotion.matches) return;
    lines[index].animate([
      { transform: 'translateX(0)' }, { transform: 'translateX(1.5px)' },
      { transform: 'translateX(-1.5px)' }, { transform: 'translateX(0)' },
    ], { duration: 70, iterations: 8 });
  }

  const element = svg('svg', {
    viewBox: `0 0 ${width} ${height}`, width, height,
    role: onStringTap ? 'group' : 'img', 'aria-label': label,
    style: 'max-width: 100%; height: auto;',
  }, ...board, ...groups);
  return { element, vibrate };
}
