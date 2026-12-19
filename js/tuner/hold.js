// Чи утримується нота в строї достатньо довго. Чиста логіка без DOM і таймерів.

export function createHoldDetector({ maxCents, holdMs }) {
  let since = null; // коли нота увійшла в зелену зону
  let isHeld = false;

  function reset() {
    since = null;
    isHeld = false;
  }

  return {
    reset,

    /** justHeld — true лише один раз за кожне утримання. */
    push(cents, now) {
      if (Math.abs(cents) > maxCents) {
        reset();
        return { isHeld, justHeld: false };
      }
      since ??= now;
      const wasHeld = isHeld;
      isHeld = now - since >= holdMs;
      return { isHeld, justHeld: isHeld && !wasHeld };
    },
  };
}
