// Вікна з поясненнями: кнопка «і» з data-info="id вікна" відкриває його.

/** Підключає всі кнопки «і» всередині root. */
export function setUpInfo(root) {
  for (const button of root.querySelectorAll('[data-info]')) {
    const dialog = document.getElementById(button.dataset.info);
    button.addEventListener('click', () => dialog.showModal());
    // Вікно одне на кілька кнопок, тому onclick, а не ще один обробник.
    dialog.onclick = (event) => {
      // Дотик до кнопки або повз вікно: тоді ціллю є саме тло dialog.
      if (event.target === dialog || event.target.closest('[data-close]')) dialog.close();
    };
  }
}
