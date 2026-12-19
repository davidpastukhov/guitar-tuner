// Усі числові параметри застосунку — тут.

export const PITCH = {
  // Робочий діапазон 60–1000 Гц із невеликим запасом на краях.
  minFrequency: 58,
  maxFrequency: 1050,
  // Мінімальна гучність (RMS, 0…1). Тихіше — вважаємо тишею.
  minRms: 0.003,
  // Поріг YIN: що менший, то чистішим має бути тон.
  yinThreshold: 0.1,
};

export const AUDIO = {
  // Мінімальна довжина вікна аналізу, с. Округлюється вгору до степеня двійки:
  // 4096 семплів при 44,1 і 48 кГц.
  windowSeconds: 0.08,
};

export const SMOOTHING = {
  // Скільки останніх вимірів бере медіанний фільтр.
  medianSize: 5,
  // Скільки мс тримати останнє значення, коли сигнал зник.
  holdMs: 250,
};

// Опорна частота A4, Гц. Від неї обчислюються всі ноти.
export const A4 = { default: 440, min: 430, max: 450, step: 1 };

export const TUNING = {
  // Режим «Вручну»: більше відхилення (у центах) означає, що грає інша струна.
  wrongStringCents: 300,
  // Межа зеленої зони: до неї струна вважається настроєною.
  inTuneCents: 5,
  // Скільки мс протримати ноту в зеленій зоні, щоб з'явилося «Готово».
  readyHoldMs: 1000,
  // Тривалість вібрації при «Готово», мс.
  readyVibrationMs: 80,
};

const GREEN = [74, 222, 128];
const YELLOW = [250, 204, 21];
const RED = [255, 92, 92];

export const COLORS = {
  // Колір за модулем відхилення. Між точками — плавний перехід.
  deviation: [
    { cents: TUNING.inTuneCents, color: GREEN },
    { cents: 8, color: YELLOW },
    { cents: 12, color: YELLOW },
    { cents: 18, color: RED },
  ],
  inTune: `rgb(${GREEN.join(', ')})`,
  inTuneZone: 'rgba(74, 222, 128, 0.16)',
  zeroLine: 'rgba(242, 244, 245, 0.45)',
  // Смуга або дуга шкали та її підписи.
  track: 'rgba(242, 244, 245, 0.16)',
  scale: '#9aa4ab',
};

// Спільне для всіх візуалізацій.
export const VISUAL = {
  // Край осі, центи: від −50 до +50.
  rangeCents: 50,
  // Згладжування руху, мс: що більше, то плавніше, але з більшою затримкою.
  smoothingMs: 50,
  // Довша пауза між кадрами (застосунок був у фоні) починає рух заново.
  maxGapMs: 500,
};

export const WAVE = {
  // Скільки секунд історії видно на екрані.
  historySeconds: 12,
  // Не частіше ніж раз на стільки мс додаємо точку в історію.
  pointMs: 30,
  // Розміри в CSS-пікселях.
  lineWidth: 4,
  dotRadius: 9,
  labelSize: 30,
};

export const NEEDLE = {
  // Нахил стрілки на краю шкали, градуси від вертикалі.
  maxAngleDegrees: 55,
  tickCents: 10,
  // Розміри в CSS-пікселях.
  arcWidth: 12,
  tickLength: 10,
  needleWidth: 6,
  hubRadius: 12,
  labelSize: 16,
};

export const BAR = {
  // Розміри в CSS-пікселях.
  margin: 20,
  trackHeight: 28,
  sliderWidth: 14,
  sliderHeight: 84,
  labelSize: 16,
};

export const METRONOME = {
  bpm: { default: 100, min: 30, max: 250 },
  // Гучність, відсотки.
  volume: { default: 100, min: 0, max: 100 },
  // Tap: скільки останніх натискань враховувати й після якої паузи (мс) рахувати заново.
  tap: { maxTaps: 6, resetMs: 2200 },
  // На скільки секунд наперед плануються удари. Менше — більший ризик пропуску.
  lookahead: 0.2,
  // Те саме з погашеним екраном: браузер може будити таймер лише раз на хвилину.
  hiddenLookahead: 70,
  // Як часто планувальник перевіряє, чи пора додати удари, мс.
  timerMs: 25,
  // Пауза між «Стартом» і першим ударом, с.
  startDelay: 0.1,
  // Утримання −1/+1: затримка перед швидкою зміною та її крок, мс.
  holdDelayMs: 400,
  holdRepeatMs: 70,
  // Зразок звуку в налаштуваннях: пауза між двома ударами (с) і загальна тривалість (мс).
  sampleGap: 0.4,
  sampleMs: 1200,
};

export const MINIMAL = {
  // Частка кольору відхилення у фоні; решта — звичайний темний фон.
  tintPercent: 35,
};
