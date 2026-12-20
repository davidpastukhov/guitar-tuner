// Зміна порядку списку: довге натискання піднімає рядок, далі його тягнуть між іншими.
// Що саме в списку, не знає.

import { DRAG } from '../config.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/**
 * list — елемент, чиї діти — рядки; scroller — те, що гортається;
 * handle — селектор частини рядка, за яку його беруть.
 * onMove(from, to) — рядок покладено на нове місце: порядок у DOM має змінити той, хто викликає.
 * Піднятий рядок надсилає подію 'dragtake': свайп між вкладками скасовується (js/swipe.js).
 */
export function setUpDragSort({ list, scroller, handle, onMove }) {
  let press = null; // палець на рядку: { id, row, x, y, timer }
  let drag = null; // рядок піднято: див. lift()
  let ignoreClick = false; // click після перетягування не має вибирати рядок

  function forget() {
    clearTimeout(press?.timer);
    press = null;
  }

  function lift() {
    const { row, y, id } = press;
    list.setPointerCapture(id); // рух потрібен і за межами списку
    const rows = [...list.children];
    drag = {
      id,
      row,
      y,
      pointerY: y,
      from: rows.indexOf(row),
      to: rows.indexOf(row),
      startScroll: scroller.scrollTop,
      frameId: 0,
      time: performance.now(),
      // Місця рядків до перетягування; size — висота разом із проміжком.
      rows: rows.map((element) => ({
        element,
        top: element.offsetTop,
        height: element.offsetHeight,
        size: element.offsetHeight + parseFloat(getComputedStyle(element).marginBottom),
      })),
    };
    forget();
    ignoreClick = true;
    row.dispatchEvent(new CustomEvent('dragtake', { bubbles: true }));
    list.classList.add('is-sorting');
    row.classList.add('is-dragging');
    navigator.vibrate?.(DRAG.vibrationMs);
    follow(performance.now());
  }

  // Щокадру: рядок за пальцем, сусіди розсуваються, біля країв список гортається.
  function follow(now) {
    drag.frameId = requestAnimationFrame(follow);
    scrollNearEdge((now - drag.time) / 1000);
    drag.time = now;
    const { rows, from, row } = drag;
    const own = rows[from];
    const last = rows.at(-1);
    const wanted = own.top + drag.pointerY - drag.y + scroller.scrollTop - drag.startScroll;
    // Не далі за межі списку: інакше сторінка довшала б, а прокрутка не мала б кінця.
    const top = Math.min(Math.max(wanted, rows[0].top), last.top + last.height - own.height);
    const shift = top - own.top;
    const bottom = top + own.height;
    row.style.transform = `translateY(${shift}px) scale(${DRAG.scale})`;
    drag.to = from;
    rows.forEach(({ element, top: otherTop, height }, i) => {
      if (i === from) return;
      const middle = otherTop + height / 2;
      const goesDown = i < from && top < middle;
      const goesUp = i > from && bottom > middle;
      if (goesDown) drag.to--;
      if (goesUp) drag.to++;
      element.style.transform = goesDown ? `translateY(${own.size}px)` : goesUp ? `translateY(${-own.size}px)` : '';
    });
  }

  function scrollNearEdge(seconds) {
    const { top, bottom } = scroller.getBoundingClientRect();
    const depth = Math.max(top + DRAG.edge - drag.pointerY, drag.pointerY - (bottom - DRAG.edge));
    if (depth <= 0) return;
    const direction = drag.pointerY < (top + bottom) / 2 ? -1 : 1;
    scroller.scrollTop += direction * Math.min(1, depth / DRAG.edge) * DRAG.scrollSpeed * seconds;
  }

  // Рядок плавно стає на місце, і лише тоді змінюється порядок.
  function drop(isCancelled) {
    const { row, rows, from, frameId } = drag;
    const to = isCancelled ? from : drag.to;
    cancelAnimationFrame(frameId);
    drag = null;
    const passed = to > from ? rows.slice(from + 1, to + 1) : rows.slice(to, from);
    const distance = Math.sign(to - from) * passed.reduce((sum, { size }) => sum + size, 0);
    const start = row.style.transform;
    if (isCancelled) for (const { element } of rows) element.style.transform = '';
    const finish = () => {
      list.classList.remove('is-sorting');
      row.classList.remove('is-dragging');
      for (const { element } of rows) element.style.transform = '';
      if (to !== from) onMove(from, to);
    };
    row.style.transform = `translateY(${distance}px)`;
    if (reducedMotion.matches) {
      finish();
      return;
    }
    const animation = row.animate([{ transform: start }, { transform: row.style.transform }],
      { duration: DRAG.dropMs, easing: 'ease-out' });
    animation.onfinish = animation.oncancel = finish;
  }

  list.addEventListener('pointerdown', (event) => {
    ignoreClick = false;
    if (drag) drop(true); // другий палець скасовує
    forget();
    // Попередній рядок ще стає на місце.
    if (list.classList.contains('is-sorting')) return;
    if (!event.isPrimary || event.button !== 0 || !event.target.closest(handle)) return;
    const row = [...list.children].find((child) => child.contains(event.target));
    press = { id: event.pointerId, row, x: event.clientX, y: event.clientY, timer: setTimeout(lift, DRAG.holdMs) };
  });

  list.addEventListener('pointermove', (event) => {
    if (event.pointerId === drag?.id) drag.pointerY = event.clientY;
    else if (event.pointerId === press?.id
      && Math.hypot(event.clientX - press.x, event.clientY - press.y) > DRAG.tolerance) forget();
  });

  for (const type of ['pointerup', 'pointercancel']) {
    list.addEventListener(type, (event) => {
      if (event.pointerId === press?.id) forget();
      if (event.pointerId === drag?.id) drop(type === 'pointercancel');
    });
  }

  // Поки рядок піднято, сторінка не гортається. passive: false — інакше заборона не діє.
  list.addEventListener('touchmove', (event) => {
    if (drag && event.cancelable) event.preventDefault();
  }, { passive: false });

  // Довге натискання не має відкривати меню браузера.
  list.addEventListener('contextmenu', (event) => {
    if (press || drag) event.preventDefault();
  });

  list.addEventListener('click', (event) => {
    if (!ignoreClick || event.detail === 0) return; // detail 0 — клавіатура
    ignoreClick = false;
    event.preventDefault();
    event.stopPropagation();
  }, { capture: true });
}
