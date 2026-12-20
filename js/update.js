// Повідомлення «Є нова версія». Завантажується після старту, щоб не гальмувати тюнер.

import { UPDATE } from './config.js';

/** registration — реєстрація service worker. */
export function watchForUpdates(registration) {
  const { serviceWorker } = navigator;
  const banner = document.getElementById('update');
  const button = document.getElementById('update-button');
  let lastCheck = -Infinity;

  function setVisible(visible) {
    banner.hidden = !visible;
  }

  // Нова версія завантажена повністю й чекає. Без controller це перше встановлення.
  function check() {
    if (registration.waiting && serviceWorker.controller) setVisible(true);
  }

  function watchInstalling() {
    registration.installing?.addEventListener('statechange', check);
  }

  button.addEventListener('click', () => {
    button.disabled = true;
    if (registration.waiting) registration.waiting.postMessage('activate');
    else location.reload();
  });
  document.getElementById('update-close').addEventListener('click', () => setVisible(false));

  // Нова версія запрацювала: перезавантажуємо всі відкриті вікна, щоб файли
  // різних версій не змішувалися. Після першого встановлення це не потрібно.
  let hadController = Boolean(serviceWorker.controller);
  serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) location.reload();
    hadController = true;
  });

  // Шукає нову версію на сайті. Знайдена завантажується у фоні, далі — check().
  function lookForUpdate() {
    if (Date.now() - lastCheck < UPDATE.checkIntervalMs) return;
    lastCheck = Date.now();
    registration.update().catch(() => {}); // немає інтернету
  }

  registration.addEventListener('updatefound', watchInstalling);
  watchInstalling();
  check();
  lookForUpdate();

  // Застосунок може лишатися відкритим у фоні кілька днів. Версія, що вже чекає, нагадує про
  // себе при кожному поверненні, навіть якщо повідомлення закрили.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    check();
    lookForUpdate();
  });
}
