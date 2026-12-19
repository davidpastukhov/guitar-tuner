// Адаптивне згладжування центів. Чиста логіка без DOM.
// Дрібне тремтіння гаситься сильно, а справжня зміна тону показується швидко.

// Після паузи між вимірами не стрибаємо, а продовжуємо плавно, мс.
const MAX_STEP_MS = 40;

export function createCentsSmoother({ slowMs, fastMs, fastCents, jumpCents }) {
  let last = null; // { note, cents, time }

  return {
    push(note, cents, time) {
      const change = last ? Math.abs(cents - last.cents) : 0;
      // Інша струна або дуже велика зміна: згладжувати немає сенсу.
      if (!last || last.note !== note || change > jumpCents) {
        last = { note, cents, time };
        return cents;
      }
      const speed = Math.min(1, change / fastCents);
      const smoothingMs = slowMs + (fastMs - slowMs) * speed;
      const elapsed = Math.min(MAX_STEP_MS, time - last.time);
      const smoothed = last.cents + (cents - last.cents) * (1 - Math.exp(-elapsed / smoothingMs));
      last = { note, cents: smoothed, time };
      return smoothed;
    },

    reset() {
      last = null;
    },
  };
}
