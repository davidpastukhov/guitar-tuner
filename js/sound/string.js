// Струна: розширений алгоритм Карплуса — Стронга. Чисті функції без Web Audio.
//
// Одне коливання ходить по колу: лінія затримки завдовжки з період і фільтри після неї.
// Втрати гасять високі обертони швидше за основний тон, дисперсія робить їх трохи вищими за
// кратні (жорстка сталь), а дробова затримка доводить період до точного значення.

/** Параметр, що залежить від висоти струни: { value, atHz, power } з config.js. */
export function scale({ value, atHz, power }, frequency) {
  return value * (frequency / atHz) ** power;
}

/** Фільтр втрат y = (1 − a)·x + a·y₁: втрати зростають із квадратом частоти. */
function createLoss({ frequency, sampleRate, damping, w }) {
  // Оберти частіші у високих струн, тому їм потрібен слабший фільтр.
  const k = 2 * scale(damping, frequency) / frequency * (sampleRate / (2000 * Math.PI)) ** 2;
  const a = (2 * k + 1 - Math.sqrt(4 * k + 1)) / (2 * k);
  return {
    a,
    gain: (1 - a) / Math.sqrt(1 - 2 * a * Math.cos(w) + a * a),
    delay: Math.atan2(a * Math.sin(w), 1 - a * Math.cos(w)) / w,
  };
}

// Фазовий фільтр y = c·x + x₁ − c·y₁ не змінює гучності, лише затримує. Його затримка на частоті w.
function allpassDelay(c, w) {
  return 1 - 2 * Math.atan2(c * Math.sin(w), 1 + c * Math.cos(w)) / w;
}

/** Коефіцієнт фазового фільтра, що затримує частоту w на delay семплів. */
function allpassFor(delay, w) {
  return Math.sin((1 - delay) * w / 2) / Math.sin((1 + delay) * w / 2);
}

/**
 * Дисперсія жорсткої струни: обертон n вищий за кратний у √(1 + B·n²) разів.
 * Добирає коефіцієнт stages однакових фазових фільтрів за обертоном біля частоти matchHz.
 */
function createDispersion({ frequency, sampleRate, inharmonicity, stages, matchHz, w }) {
  const period = sampleRate / frequency;
  const stiffness = scale(inharmonicity, frequency);
  const n = Math.max(2, Math.round(matchHz / frequency));
  const ratio = Math.sqrt((1 + stiffness * n * n) / (1 + stiffness));
  // Наскільки коротшою має бути затримка кола для цього обертона.
  const target = period * (1 - 1 / ratio);
  const shortening = (c) => stages * (allpassDelay(c, w) - allpassDelay(c, w * n * ratio));
  let low = -0.95;
  let high = 0;
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (shortening(middle) > target) low = middle;
    else high = middle;
  }
  return { c: high, delay: stages * allpassDelay(high, w) };
}

/** Псевдовипадковий шум від −1 до 1: той самий для кожного дотику. */
export function createNoise(seed) {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 1073741823.5 - 1;
  };
}

/**
 * Перший період коливання. Щипок відтягує струну трикутником із вершиною в точці position (частка
 * довжини) і відпускає. Корпус чує силу на підставці, тобто нахил цього трикутника: крутий короткий
 * бік і пологий довгий. Звідси провали в спектрі, як у справжнього щипка. Подушечка пальця округлює
 * вершину: це фільтр низьких частот softness. noise — домішка тертя, крізь той самий фільтр.
 */
function createExcitation(length, { sampleRate, frequency, position, pluck }) {
  const peak = Math.max(1, Math.round(length * position));
  const triangle = (i) => (i < peak ? i / peak : (length - i) / (length - peak));
  const random = createNoise(7);
  const rough = Float64Array.from({ length }, random);
  const smooth = Math.exp(-2 * Math.PI * scale(pluck.softness, frequency) / sampleRate);
  const period = new Float64Array(length);
  let first = 0;
  let second = 0;
  // Перше коло лише розганяє фільтр, щоб період замикався без стрибка.
  for (let i = 0; i < 2 * length; i++) {
    const at = i % length;
    const slope = peak * (triangle(at + 1) - triangle(at));
    const x = slope + pluck.noise * (rough[at] - rough[(at + length - peak) % length]);
    first = (1 - smooth) * x + smooth * first;
    second = (1 - smooth) * first + smooth * second;
    period[at] = second;
  }
  return period;
}

/** Додає до output одну площину коливання струни. */
function addPlane(output, { frequency, sampleRate, decaySeconds, gain, string, pluck }) {
  const w = 2 * Math.PI * frequency / sampleRate;
  const loss = createLoss({ frequency, sampleRate, damping: string.damping, w });
  const { c: spread, delay: spreadDelay } = createDispersion({ frequency, sampleRate, w, ...string.dispersion });

  // Період рідко дорівнює цілому числу семплів. Решту (0,1…1,1 семпла) додає фазовий фільтр,
  // інакше високі струни фальшивили б на десятки центів.
  const delay = sampleRate / frequency - loss.delay - spreadDelay;
  const length = Math.floor(delay - 0.1);
  const tune = allpassFor(delay - length, w);

  // Основний тон стихає на 60 дБ за decaySeconds.
  const feedback = Math.min(0.99999, 10 ** (-3 / (frequency * decaySeconds)) / loss.gain);

  const line = createExcitation(length, { sampleRate, frequency, position: string.position, pluck });
  const { stages } = string.dispersion;
  const inputs = new Float64Array(stages + 1);
  const outputs = new Float64Array(stages + 1);
  let damped = 0;
  for (let i = 0, at = 0; i < output.length; i++) {
    const value = line[at];
    output[i] += gain * value;
    damped = (1 - loss.a) * value + loss.a * damped;
    let x = damped;
    for (let stage = 0; stage <= stages; stage++) {
      const c = stage === stages ? tune : spread;
      const y = c * (x - outputs[stage]) + inputs[stage];
      inputs[stage] = x;
      outputs[stage] = y;
      x = y;
    }
    line[at] = feedback * x;
    if (++at === length) at = 0;
  }
}

/**
 * Коливання струни без корпусу. string — розділ string тембру, pluck — спосіб щипка з config.js.
 * Струна коливається у двох площинах: одна стихає швидше, і вони трохи розстроєні, тому звук
 * спершу спадає швидко, далі повільно, і ледь помітно «дихає».
 */
export function renderString({ frequency, sampleRate, length, string, pluck }) {
  const output = new Float64Array(length);
  const decaySeconds = scale(string.decay, frequency);
  for (const { gain, cents, decay } of string.planes) {
    addPlane(output, {
      frequency: frequency * 2 ** (cents / 1200), sampleRate, decaySeconds: decaySeconds * decay, gain, string, pluck,
    });
  }
  return output;
}
