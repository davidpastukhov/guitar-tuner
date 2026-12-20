// Затримка звуку до динаміка або навушників — щоб кружечки світилися разом зі звуком.
// Браузер лише оцінює її, і на Android після зміни аудіопристрою чи повернення
// в застосунок оцінка може бути хибною: величезною, зростати або спадати щосекунди.
// Тоді кружечки завмирали б або бігли швидше за звук, тому віримо лише правдоподібному
// значенню, яке певний час не змінюється.

/** Повертає push(value, now): виміряна затримка, с, і час, мс → затримка, якій можна вірити, с. */
export function createLatencyFilter({ maxSeconds, toleranceSeconds, stableMs }) {
  let trusted = 0;
  let candidate = null; // значення, стабільність якого перевіряємо
  let since = 0; // відколи воно не змінюється

  return function push(value, now) {
    if (!(value >= 0 && value <= maxSeconds)) {
      candidate = null;
      return trusted;
    }
    if (candidate === null || Math.abs(value - candidate) > toleranceSeconds) {
      candidate = value;
      since = now;
    } else if (now - since >= stableMs) {
      trusted = candidate;
    }
    return trusted;
  };
}
