// Екран тюнера: показує частоту, стан і кнопку мікрофона.

const ERROR_TEXT = {
  NotAllowedError: 'Немає доступу до мікрофона. Дозволь його в налаштуваннях сайту.',
  NotFoundError: 'Мікрофон не знайдено',
  NotReadableError: 'Мікрофон зайнятий іншою програмою',
  SecurityError: 'Потрібен HTTPS або localhost',
};

const formatter = new Intl.NumberFormat('uk-UA', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  useGrouping: false,
});

export function createTunerUi({ onMicRequest }) {
  const frequency = document.getElementById('frequency');
  const status = document.getElementById('status');
  const button = document.getElementById('mic-button');
  button.addEventListener('click', onMicRequest);

  function render(value, message, needsButton = false) {
    // Не чіпаємо DOM без потреби: цей код викликається щокадру.
    if (frequency.textContent !== value) frequency.textContent = value;
    if (status.textContent !== message) status.textContent = message;
    if (button.hidden === needsButton) button.hidden = !needsButton;
  }

  return {
    showFrequency: (hertz) => render(formatter.format(hertz), ''),
    showSilence: () => render('—', 'Зіграй струну'),
    showWaiting: () => render('—', 'Дозволь доступ до мікрофона'),
    showMicOff: () => render('—', 'Мікрофон вимкнено', true),
    showError: (error) => render('—', ERROR_TEXT[error.name] ?? 'Не вдалося ввімкнути мікрофон', true),
  };
}
