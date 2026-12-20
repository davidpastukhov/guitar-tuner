// Аплікатура акорду на грифі: струни, лади, пальці. Лише малює; про акорди, строї та звук не знає.
// Кольори — змінні з css/theme.css.

import { svg } from './svg.js';

const FONT = 'font-family: system-ui, sans-serif; text-anchor: middle; dominant-baseline: central;';
const NUT = 5;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function createText(text, x, y) {
  return svg('text', { x, y, style: `${FONT} font-size: 14px; font-weight: 700; fill: var(--finger-text);` }, text);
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
 * strings — масив { fret, finger }: fret — 'x' (не грати), 0 (відкрита) або номер ладу; finger — номер пальця.
 * frets — скільки ладів показати; spacing і fretHeight — відстані, px.
 *
 * Повертає { element, vibrate(index) }.
 */
export function createFretboard({ strings, frets = 4, spacing = 24, fretHeight = 30, label }) {
  const top = 30;
  const width = spacing * strings.length;
  const bottom = top + NUT + frets * fretHeight;
  const height = bottom + 6;
  const toX = (index) => (index + 0.5) * spacing;
  const toY = (fret) => top + NUT + fret * fretHeight;

  const board = [
    svg('rect', { x: 0, y: top, width, height: bottom - top, rx: 4, style: 'fill: var(--wood);' }),
    svg('rect', { x: 0, y: top, width, height: NUT, rx: 2, style: 'fill: var(--nut);' }),
    ...Array.from({ length: frets }, (_, i) => svg('rect', {
      x: 0, y: toY(i + 1) - 1, width, height: 2, style: 'fill: var(--fret);',
    })),
  ];

  const lines = [];
  const groups = strings.map(({ fret, finger }, index) => {
    const x = toX(index);
    // Товсті струни — ліворуч.
    const thickness = 3 - 1.8 * (index / Math.max(1, strings.length - 1));
    const line = svg('rect', {
      x: x - thickness / 2, y: top, width: thickness, height: bottom - top, style: 'fill: var(--string);',
    });
    lines.push(line);
    const group = svg('g', {}, line);
    if (fret === 'x' || fret === 0) group.append(createMark(fret, x, top - 12, Math.min(6, spacing / 4)));
    if (fret > 0) {
      const y = toY(fret - 0.5);
      group.append(svg('circle', { cx: x, cy: y, r: Math.min(11, spacing / 2 - 1), style: 'fill: var(--finger);' }));
      group.append(createText(finger, x, y + 1));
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
    role: 'img', 'aria-label': label, style: 'max-width: 100%; height: auto;',
  }, ...board, ...groups);
  return { element, vibrate };
}
