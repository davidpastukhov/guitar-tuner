// Повідомлення «Є нова версія». Завантажується після старту, щоб не гальмувати тюнер.

// Як часто перевіряти оновлення, коли до застосунку повертаються, мс.
const CHECK_INTERVAL_MS = 60 * 60 * 1000;

/** registration — реєстрація service worker. */
export function watchForUpdates(registration) {
  const { serviceWorker } = navigator;
  const banner = document.getElementById('update');
  const button = document.getElementById('update-button');
  let lastCheck = Date.now();

  function setVisible(visible) {
    banner.hidden = !visible;
    document.body.classList.toggle('has-update', visible);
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

  registration.addEventListener('updatefound', watchInstalling);
  watchInstalling();
  check();

  // Застосунок може лишатися відкритим у фоні кілька днів.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - lastCheck < CHECK_INTERVAL_MS) return;
    lastCheck = Date.now();
    registration.update().catch(() => {}); // немає інтернету
  });
}
