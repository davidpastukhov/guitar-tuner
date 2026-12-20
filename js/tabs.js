// Вкладки внизу екрана. Їхній порядок задає розмітка: кнопка [data-tab] і секція з таким самим id.

import { NAVIGATION } from './config.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/** onOpen(name, previous) викликається й для вже відкритої вкладки: тоді вони однакові. */
export function createTabs({ initial, onOpen }) {
  const main = document.querySelector('main');
  const buttons = [...document.querySelectorAll('[data-tab]')];
  const names = buttons.map((button) => button.dataset.tab);
  let current = initial;

  const getScreen = () => document.getElementById(current);
  const getNeighbour = (step) => names[names.indexOf(current) + step];

  function open(name) {
    const previous = current;
    if (name !== previous) {
      const step = Math.sign(names.indexOf(name) - names.indexOf(previous));
      getScreen().hidden = true;
      current = name;
      getScreen().hidden = false;
      for (const button of buttons) {
        button.setAttribute('aria-pressed', String(button.dataset.tab === name));
      }
      main.scrollTop = 0;
      slideIn(step);
    }
    animateIcon(name);
    onOpen(name, previous);
  }

  // Новий екран в'їжджає з того боку, де його вкладка.
  function slideIn(step) {
    if (reducedMotion.matches) return;
    getScreen().animate([
      { transform: `translateX(${step * NAVIGATION.slideDistance}px)`, opacity: 0 },
      { transform: 'none', opacity: 1 },
    ], { duration: NAVIGATION.slideMs, easing: 'ease-out' });
  }

  // Іконка активної вкладки один раз «оживає». Самі рухи — у css/style.css.
  function animateIcon(name) {
    for (const { classList } of buttons) classList.remove('is-animating');
    if (reducedMotion.matches) return;
    const button = buttons[names.indexOf(name)];
    button.getBoundingClientRect(); // без цього повторний дотик не почав би анімацію спочатку
    button.classList.add('is-animating');
  }

  for (const button of buttons) button.addEventListener('click', () => open(button.dataset.tab));

  return {
    open,
    getScreen,
    /** step: −1 — вкладка ліворуч, +1 — праворуч. */
    hasNeighbour: (step) => getNeighbour(step) !== undefined,
    openNeighbour: (step) => open(getNeighbour(step)),
  };
}
