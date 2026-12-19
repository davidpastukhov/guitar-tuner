// Експоненційне згладжування центів у часі. Чиста логіка без DOM.

export function createCentsSmoother({ smoothingMs, maxGapMs }) {
  let last = null; // { note, cents, time }

  return {
    /**
     * Повертає { cents, isContinuous } або null, якщо тиша (cents = null).
     * isContinuous = false — інша нота, початок звуку чи довга пауза: згладжування почато заново.
     */
    push(note, cents, time) {
      if (cents === null) {
        last = null;
        return null;
      }
      const isContinuous = last !== null && last.note === note && time - last.time < maxGapMs;
      const smoothed = isContinuous
        ? last.cents + (cents - last.cents) * (1 - Math.exp((last.time - time) / smoothingMs))
        : cents;
      last = { note, cents: smoothed, time };
      return { cents: smoothed, isContinuous };
    },
  };
}
