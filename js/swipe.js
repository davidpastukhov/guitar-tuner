// Свайп ліворуч і праворуч. Про вкладки не знає: лише повідомляє напрямок.

import { NAVIGATION } from './config.js';

// На цих елементах свайп не починається, крім позначених data-swipe (рядки списків, струни,
// «Старт» і кнопки темпу в метрономі).
const INTERACTIVE = 'button, input, select, textarea, label, a';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// iPhone не зважає на user-scalable=no, тому масштабування щипком вимикаємо тут.
for (const type of ['gesturestart', 'gesturechange']) {
  document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
}

function canStart({ target, clientX, isPrimary, pointerType }) {
  if (!isPrimary || pointerType === 'mouse') return false;
  // Біля країв — системний жест «Назад».
  if (Math.min(clientX, window.innerWidth - clientX) < NAVIGATION.edgeWidth) return false;
  const control = target.closest(INTERACTIVE);
  return !control || 'swipe' in control.dataset;
}

/**
 * area — де можна почати свайп; getScreen() — елемент, що рухається за пальцем.
 * step: +1 — палець рухається ліворуч, до наступного екрана; −1 — праворуч.
 * Коли дотик став свайпом, елемент під пальцем отримує подію 'swipestart', а його click скасовано.
 */
export function setUpSwipe({ area, getScreen, canSwipe, onSwipe }) {
  let gesture = null; // { id, target, x, y, time, dx, screen }; screen — лише коли рух горизонтальний
  let ignoreClick = false; // click після свайпу не має натискати кнопку під пальцем

  function finish(step) {
    const { screen, dx } = gesture;
    gesture = null;
    if (!screen) return;
    const from = { transform: screen.style.transform, opacity: screen.style.opacity };
    screen.style.transform = screen.style.opacity = '';
    if (step) onSwipe(step);
    else if (dx && !reducedMotion.matches) {
      screen.animate([from, { transform: 'none', opacity: 1 }],
        { duration: NAVIGATION.slideMs, easing: 'ease-out' });
    }
  }

  function follow() {
    const { screen, dx } = gesture;
    const isPossible = canSwipe(-Math.sign(dx));
    const shift = isPossible ? dx : dx * NAVIGATION.edgeResistance;
    screen.style.transform = `translateX(${shift}px)`;
    screen.style.opacity = isPossible ? 1 - Math.abs(dx) / window.innerWidth : 1;
  }

  // Куди перейти після відпускання; 0 — лишитися.
  function getStep(now) {
    const { screen, dx, time } = gesture;
    const distance = Math.abs(dx);
    if (!screen || !canSwipe(-Math.sign(dx))) return 0;
    const isLong = distance >= window.innerWidth * NAVIGATION.swipeShare;
    const isFast = distance >= NAVIGATION.flickDistance && distance / (now - time) >= NAVIGATION.flickSpeed;
    return isLong || isFast ? -Math.sign(dx) : 0;
  }

  area.addEventListener('pointerdown', (event) => {
    ignoreClick = false;
    if (gesture) finish(0); // другий палець скасовує свайп
    if (!canStart(event)) return;
    gesture = {
      id: event.pointerId,
      target: event.target,
      x: event.clientX,
      y: event.clientY,
      time: event.timeStamp,
      dx: 0,
      screen: null,
    };
  });

  area.addEventListener('pointermove', (event) => {
    if (event.pointerId !== gesture?.id) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.screen) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < NAVIGATION.startDistance) return;
      if (Math.abs(dy) >= Math.abs(dx)) {
        gesture = null; // вертикальний рух: це прокрутка
        return;
      }
      gesture.screen = getScreen();
      ignoreClick = true;
      gesture.target.dispatchEvent(new CustomEvent('swipestart', { bubbles: true }));
    }
    gesture.dx = dx;
    follow();
  });

  area.addEventListener('pointerup', (event) => {
    if (event.pointerId === gesture?.id) finish(getStep(event.timeStamp));
  });

  area.addEventListener('pointercancel', (event) => {
    if (event.pointerId === gesture?.id) finish(0);
  });

  // Палець підняв рядок списку (js/ui/drag-sort.js): далі рух належить йому.
  area.addEventListener('dragtake', () => {
    if (gesture) finish(0);
  });

  area.addEventListener('click', (event) => {
    if (!ignoreClick || event.detail === 0) return; // detail 0 — клавіатура
    ignoreClick = false;
    event.preventDefault();
    event.stopPropagation();
  }, { capture: true });
}
