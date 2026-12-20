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
  // Якщо за стільки мс браузер не ввімкнув звук сам, показуємо кнопку «Почати».
  startButtonDelayMs: 400,
  // Мінімальна довжина вікна аналізу, с. Округлюється вгору до степеня двійки:
  // 4096 семплів при 44,1 і 48 кГц.
  windowSeconds: 0.08,
};

export const SMOOTHING = {
  // Скільки останніх вимірів бере медіанний фільтр.
  medianSize: 5,
  // Скільки мс тримати останнє значення, коли сигнал зник.
  holdMs: 250,
  // Згладжування центів, мс: що більше, то плавніше, але повільніше.
  // Дрібне тремтіння гасить slowMs, зміну від fastCents і більше — fastMs.
  slowMs: 220,
  fastMs: 50,
  fastCents: 25,
  // Більшу зміну показуємо відразу.
  jumpCents: 60,
};

// Удар по струні: перші миті тон нестабільний, тому його не показуємо.
export const ATTACK = {
  // Гучність вимірюємо за останні levelSeconds, с.
  levelSeconds: 0.04,
  // Удар — це зростання гучності в ratio разів за lookbackMs.
  ratio: 1.6,
  lookbackMs: 100,
  // Скільки мс після удару чекати, доки тон установиться.
  settleMs: 120,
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
  // «Готово» зникає, коли нота відійшла далі, ніж на стільки центів.
  readyExitCents: 8,
  // Повторна вібрація для тієї самої струни — лише якщо вона була розладнана
  // більше ніж на rearmCents протягом rearmMs.
  rearmCents: 15,
  rearmMs: 1000,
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
  inTuneZoneStrong: 'rgba(74, 222, 128, 0.3)',
  inTuneZoneEdge: 'rgba(74, 222, 128, 0)',
  zeroLine: 'rgba(242, 244, 245, 0.45)',
  guide: 'rgba(242, 244, 245, 0.1)',
  // Вісь і великі поділки; axisEdge — той самий колір, повністю прозорий.
  axis: 'rgba(242, 244, 245, 0.38)',
  axisEdge: 'rgba(242, 244, 245, 0)',
  // Повзунок «Шкали»: світлий, щоб не зливався із зеленою зоною.
  slider: '#f2f4f5',
  // Підписи шкали.
  scale: '#7d878e',
  // Те саме, що --bg у style.css.
  background: '#14181c',
};

// Спільне для всіх візуалізацій.
export const VISUAL = {
  // Край осі, центи: від −50 до +50.
  rangeCents: 50,
  // Поділки: дрібні й великі, центи.
  tickCents: 5,
  majorTickCents: 10,
  // Які поділки підписати й розмір підпису, px.
  labelled: [-40, -20, 0, 20, 40],
  labelSize: 12,
};

export const WAVE = {
  // Скільки секунд історії видно на екрані.
  historySeconds: 6,
  // Довша пауза між кадрами (застосунок був у фоні) розриває лінію, мс.
  maxGapMs: 500,
  // Не частіше ніж раз на стільки мс додаємо точку в історію.
  pointMs: 30,
  // Тонкі вертикальні лінії по обидва боки від центру, центи.
  guides: [10, 20, 30, 40],
  // Зелена зона тане на краях: ширина переходу по обидва боки від межі, центи.
  zoneFadeCents: 2,
  // Яка частка висоти полотна тане вгорі та внизу.
  topFade: 0.3,
  bottomFade: 0.1,
  // Розміри в CSS-пікселях. headOffset — відстань поточної точки від низу полотна.
  margin: 12,
  axisHeight: 20,
  headOffset: 36,
  lineWidth: 3,
  dotRadius: 4.5,
  haloRadius: 10,
  labelSize: 22,
};

export const NEEDLE = {
  // Нахил стрілки на краю шкали, градуси від вертикалі.
  maxAngleDegrees: 55,
  // Розміри в CSS-пікселях. topGap — місце для напису «Зіграй струну».
  topGap: 20,
  arcWidth: 2,
  tickGap: 8,
  majorTick: 12,
  minorTick: 6,
  // Товщина стрілки біля осі та біля заокругленого кінця.
  needleWidth: 7,
  needleTipWidth: 4,
  hubRadius: 7,
};

export const BAR = {
  // Розміри в CSS-пікселях.
  margin: 20,
  majorTick: 22,
  minorTick: 10,
  zoneHeight: 110,
  sliderWidth: 3,
  sliderHeight: 76,
  sliderOutline: 3,
  knobRadius: 6,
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
  // Затримка звуку, яку враховують кружечки. Більшій за maxSeconds не віримо; менша діє,
  // коли протягом stableMs змінюється не більше ніж на toleranceSeconds.
  latency: { maxSeconds: 0.5, toleranceSeconds: 0.03, stableMs: 500 },
};

export const MINIMAL = {
  // Частка кольору відхилення у фоні; решта — звичайний темний фон.
  tintPercent: 35,
};
