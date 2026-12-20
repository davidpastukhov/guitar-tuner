// Тема: темна, світла або як у системі. Самі кольори — у css/theme.css.

import { DEVIATION } from './config.js';
import { parseHex } from './tuner/color.js';

// Перша — за замовчуванням.
export const THEMES = [
  { id: 'dark', name: 'Темна' },
  { id: 'light', name: 'Світла' },
  { id: 'system', name: 'Як у системі' },
];

// Кольори полотен: назва в COLORS → змінна в css/theme.css.
const VARIABLES = {
  background: '--bg',
  inTune: '--in-tune',
  zone: '--zone',
  zoneStrong: '--zone-strong',
  zoneEdge: '--zone-edge',
  zeroLine: '--zero-line',
  guide: '--guide',
  axis: '--axis',
  axisEdge: '--axis-edge',
  slider: '--slider',
  scale: '--scale',
};

/**
 * Кольори поточної теми для canvas, бо він не розуміє CSS-змінних. Заповнює createTheme.
 * deviation — точки градієнта для centsToColor.
 */
export const COLORS = {};

const root = document.documentElement;
const systemLight = matchMedia('(prefers-color-scheme: light)');

function readColors() {
  const style = getComputedStyle(root);
  const read = (variable) => style.getPropertyValue(variable).trim();
  for (const [name, variable] of Object.entries(VARIABLES)) COLORS[name] = read(variable);
  COLORS.deviation = DEVIATION.map(({ cents, variable }) => ({ cents, color: parseHex(read(variable)) }));
}

/** id — вибрана тема; onChange викликається після кожної зміни кольорів. */
export function createTheme({ id, onChange }) {
  let selected = id;

  function apply() {
    const isLight = selected === 'light' || (selected === 'system' && systemLight.matches);
    root.dataset.theme = isLight ? 'light' : 'dark';
    readColors();
    // Колір рядка стану Android.
    document.querySelector('meta[name="theme-color"]').content = COLORS.background;
    // Без цього браузер телефона може сам затемнити сторінку, коли система темна.
    document.querySelector('meta[name="color-scheme"]').content = isLight ? 'only light' : 'dark';
  }

  systemLight.addEventListener('change', () => {
    if (selected !== 'system') return;
    apply();
    onChange();
  });
  apply();

  return {
    select(newId) {
      selected = newId;
      apply();
      onChange();
    },
  };
}
