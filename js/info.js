// Невеликі вікна .sheet: пояснення за кнопками «і» та спільне для всіх закриття.

/** Кнопки з data-close («×», «Скасувати», «Зрозуміло») закривають вікно.
 *  byBackdrop — закриває й дотик повз вікно. */
export function setUpClosing(dialog, { byBackdrop = false } = {}) {
  // onclick, а не ще один обробник: вікно одне на кілька кнопок «і».
  dialog.onclick = (event) => {
    // Дотик повз вікно: тоді ціллю є саме тло dialog.
    const isOutside = byBackdrop && event.target === dialog;
    if (isOutside || event.target.closest('[data-close]')) dialog.close();
  };
}

/** Підключає всі кнопки «і» всередині root: data-info="id вікна" відкриває його. */
export function setUpInfo(root) {
  for (const button of root.querySelectorAll('[data-info]')) {
    const dialog = document.getElementById(button.dataset.info);
    button.addEventListener('click', () => dialog.showModal());
    setUpClosing(dialog, { byBackdrop: true });
  }
}
