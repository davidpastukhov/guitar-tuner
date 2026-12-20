// Струни на грифі, що лежить, як у руках: ліворуч голівка з назвами нот, далі порожок і лади.
// Лише малює й повідомляє про дотик; про строї та звук не знає. Кольори — змінні з css/theme.css.

import { svg } from './svg.js';

const FONT = 'font-family: system-ui, sans-serif; text-anchor: middle; dominant-baseline: central;';
const WIDTH = 340;
const HEAD = 74; // голівка з підписами
const STRING_START = 60; // струна починається за порожком, на голівці
const NUT = 5;
const FRETS = 5;
const SCALE = 900; // довжина струни від порожка до підставки: від неї залежать відстані між ладами

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function createText(text, x, y, size, color, weight) {
  return svg('text', {
    x, y, style: `${FONT} font-size: ${size}px; font-weight: ${weight}; fill: var(${color});`,
  }, text);
}

const createRect = (x, y, width, height, color, rx = 0) => (
  svg('rect', { x, y, width, height, rx, style: `fill: var(${color});` })
);

// Кругла в перерізі: тінь на грифі, а в басових струн — обмотка.
function createString(y, { thickness, isWound }) {
  const length = WIDTH - STRING_START;
  const line = svg('g', {},
    createRect(STRING_START, y + thickness / 2, length, 2, '--string-shadow'),
    createRect(STRING_START, y - thickness / 2, length, thickness, '--string', thickness / 2));
  if (isWound) {
    line.append(svg('path', {
      d: `M${STRING_START + 2} ${y}H${WIDTH}`,
      style: `stroke: var(--string-winding); stroke-width: ${thickness}; stroke-dasharray: 1 2;`,
    }));
  }
  return line;
}

/**
 * strings — масив { name, note, thickness, isWound?, isAccent? } від верхньої на грифі до нижньої:
 *   name — для читання з екрана («Струна 6, E2»); note — підпис; thickness — товщина, px;
 *   isWound — з обмоткою; isAccent — виділити підпис.
 * rowHeight — відстань між струнами, px. onStringTap(index) — дотик до струни.
 */
export function createStringBoard({ strings, rowHeight, label, onStringTap }) {
  const height = rowHeight * strings.length;
  const board = [
    createRect(0, 0, WIDTH, height, '--wood', 8),
    createRect(0, 0, HEAD, height, '--headstock', 8),
    // Лади ледь помітні, щоб їх не сплутати зі струнами.
    svg('g', { opacity: 0.35 }, ...Array.from({ length: FRETS }, (_, i) => (
      createRect(HEAD + SCALE * (1 - 2 ** (-(i + 1) / 12)), 0, 1.5, height, '--fret')
    ))),
    createRect(HEAD - NUT, 0, NUT, height, '--nut'),
  ];

  const rows = strings.map((string, index) => {
    const y = (index + 0.5) * rowHeight;
    const line = createString(y, string);
    const tap = () => {
      vibrate(line);
      onStringTap(index);
    };
    const row = svg('g', {
      role: 'button', tabindex: 0, 'aria-label': string.name, style: 'cursor: pointer;',
    },
    // Прозорий прямокутник: струна тонка, а дотик має бути зручним.
    svg('rect', { x: 0, y: y - rowHeight / 2, width: WIDTH, height: rowHeight, style: 'fill: transparent;' }),
    createText(strings.length - index, 13, y + 1, 14, '--headstock-text', 400),
    createText(string.note, 39, y + 1, 17, string.isAccent ? '--finger' : '--string', 700),
    line);
    row.addEventListener('click', tap);
    row.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      tap();
    });
    return row;
  });

  return svg('svg', {
    viewBox: `0 0 ${WIDTH} ${height}`, width: WIDTH, height, role: 'group', 'aria-label': label,
    style: 'max-width: 100%; height: auto;',
  }, ...board, ...rows);
}

/** Струна мить тремтить: видно, що саме звучить. */
function vibrate(line) {
  if (reducedMotion.matches) return;
  line.animate([
    { transform: 'translateY(0)' }, { transform: 'translateY(2px)' },
    { transform: 'translateY(-2px)' }, { transform: 'translateY(0)' },
  ], { duration: 70, iterations: 8 });
}
