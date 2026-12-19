// «Готово»: чи утримується нота в строї достатньо довго. Чиста логіка без DOM і таймерів.

/** Відлік іде в межах maxCents, а «Готово» зникає лише за exitCents: так воно не блимає. */
export function createHoldDetector({ maxCents, exitCents, holdMs }) {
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
      if (Math.abs(cents) > (isHeld ? exitCents : maxCents)) {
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

/**
 * Сигнал «Готово» (вібрація) — один раз на струну. Знову можливий лише тоді,
 * коли струна була розладнана більше ніж на rearmCents протягом rearmMs.
 */
export function createReadySignal({ rearmCents, rearmMs }) {
  let signalled = new Set(); // струни, про які вже повідомили
  let outSince = null;
  let outString = null;

  return {
    /** Викликати для кожного виміру. Повертає true, коли треба подати сигнал. */
    push(string, cents, justHeld, now) {
      if (Math.abs(cents) <= rearmCents) {
        outSince = null;
      } else if (outSince === null || outString !== string) {
        outSince = now;
        outString = string;
      } else if (now - outSince >= rearmMs) {
        signalled.delete(string);
      }
      if (!justHeld || signalled.has(string)) return false;
      signalled.add(string);
      return true;
    },

    /** Струна змовкла: час розладу рахуємо заново. */
    pause() {
      outSince = null;
    },

    /** Новий стрій: усі струни треба настроювати заново. */
    reset() {
      signalled = new Set();
      outSince = null;
    },
  };
}
