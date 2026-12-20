// Повідомлення «Доступна нова версія» і «Оновлено до v…». Завантажується після старту, щоб не гальмувати тюнер.

import { APP_VERSION, UPDATE } from './config.js';

const VERSION_KEY = 'guitar-tuner-version'; // хеш версії, що працювала минулого разу

/** Хеш версії, яку віддає service worker. */
function askVersion(worker) {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }) => resolve(data);
    worker.postMessage('version', [port2]);
  });
}

/** registration — реєстрація service worker. */
export function watchForUpdates(registration) {
  const { serviceWorker } = navigator;
  const banner = document.getElementById('update');
  const text = document.getElementById('update-text');
  const button = document.getElementById('update-button');
  let lastCheck = -Infinity;

  function hide() {
    banner.hidden = true;
  }

  function show(message, hasButton) {
    text.textContent = message;
    button.hidden = !hasButton;
    banner.hidden = false;
  }

  // Нова версія завантажена повністю й чекає. Без controller це перше встановлення.
  function check() {
    if (registration.waiting && serviceWorker.controller) show('Доступна нова версія', true);
  }

  // Якщо застосунок закрили, не натиснувши «Оновити», браузер сам умикає нову версію з
  // наступного запуску. Порівнюємо з минулим разом, щоб про це сказати.
  async function reportDone() {
    const version = await askVersion(serviceWorker.controller);
    const previous = localStorage.getItem(VERSION_KEY);
    localStorage.setItem(VERSION_KEY, version);
    // Перше встановлення — не оновлення. Новіша версія вже чекає — важливіше сказати про неї.
    if (previous === null || previous === version || !banner.hidden) return;
    show(`Оновлено до v${APP_VERSION}`, false);
    setTimeout(() => {
      if (button.hidden) hide(); // поки показували, могла з'явитися ще новіша
    }, UPDATE.doneMs);
  }

  function watchInstalling() {
    registration.installing?.addEventListener('statechange', check);
  }

  button.addEventListener('click', () => {
    button.disabled = true;
    if (registration.waiting) registration.waiting.postMessage('activate');
    else location.reload();
  });
  document.getElementById('update-close').addEventListener('click', hide);

  // Нова версія запрацювала: перезавантажуємо всі відкриті вікна, щоб файли
  // різних версій не змішувалися. Після першого встановлення це не потрібно.
  let hadController = Boolean(serviceWorker.controller);
  serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) location.reload();
    else reportDone();
    hadController = true;
  });

  // Шукає нову версію на сайті. Знайдена завантажується у фоні, далі — check().
  function lookForUpdate() {
    if (Date.now() - lastCheck < UPDATE.checkIntervalMs) return;
    lastCheck = Date.now();
    registration.update().catch(() => {}); // немає інтернету
  }

  // Поки застосунок на екрані. Закритого повідомлення це не повертає: нагадаємо при поверненні.
  setInterval(() => {
    if (!document.hidden) lookForUpdate();
  }, UPDATE.periodMs);

  registration.addEventListener('updatefound', watchInstalling);
  watchInstalling();
  check();
  if (hadController) reportDone();
  lookForUpdate();

  // Застосунок може лишатися відкритим у фоні кілька днів. Версія, що вже чекає, нагадує про
  // себе при кожному поверненні, навіть якщо повідомлення закрили.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    check();
    lookForUpdate();
  });
}
