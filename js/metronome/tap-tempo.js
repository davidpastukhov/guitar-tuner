// Темп із натискань у ритм пісні. Чиста логіка без DOM.

export function createTapTempo({ maxTaps, resetMs }) {
  let taps = [];
  let previous = []; // натискання до останнього, щоб його можна було скасувати

  return {
    /** time — час натискання, мс. Повертає BPM або null, якщо натискань ще замало. */
    tap(time) {
      previous = taps;
      // Після довгої паузи людина почала рахувати заново.
      if (taps.length && time - taps[taps.length - 1] > resetMs) taps = [];
      taps = [...taps, time].slice(-maxTaps);
      if (taps.length < 2) return null;
      const interval = (time - taps[0]) / (taps.length - 1);
      return Math.round(60000 / interval);
    },

    /** Скасовує останнє натискання: дотик виявився свайпом або прокруткою. */
    undo() {
      taps = previous;
    },
  };
}
