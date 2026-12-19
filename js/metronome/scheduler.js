// Планувальник ударів. Чиста логіка: годинник і відтворення передаються ззовні.
// Час кожного удару рахується від опорної точки, тому похибка не накопичується.

/** now() — поточний час, с; onBeat({ time, index }) — запланувати удар, index 0 — акцент. */
export function createScheduler({ now, onBeat }) {
  let interval = 0.5; // с між ударами
  let beats = 4;
  let anchor = 0; // час, від якого рахується сітка
  let count = 0; // скільки інтервалів від anchor до наступного удару
  let index = 0; // доля наступного удару
  let lastTime = null; // час останнього запланованого удару
  let planned = []; // заплановані, але ще не зіграні

  const nextTime = () => anchor + count * interval;

  return {
    start(time) {
      anchor = time;
      count = 0;
      index = 0;
      lastTime = null;
      planned = [];
    },

    /** Діє з наступного ще не запланованого удару. */
    setBpm(bpm) {
      interval = 60 / bpm;
      if (lastTime === null) return;
      anchor = lastTime;
      count = 1;
      // Стало значно швидше, і цей удар уже мав пролунати: граємо його зараз.
      if (nextTime() < now()) {
        anchor = now();
        count = 0;
      }
    },

    /** Новий розмір починається з першої долі. */
    setBeats(value) {
      beats = value;
      index = 0;
    },

    /** Планує всі удари на lookahead секунд наперед. */
    tick(lookahead) {
      const time = now();
      planned = planned.filter((beat) => beat.time > time);

      // Застосунок зависав: пропущені удари не граємо, але сітку й долю зберігаємо.
      const missed = Math.max(0, Math.ceil((time - nextTime()) / interval));
      count += missed;
      index = (index + missed) % beats;

      while (nextTime() <= time + lookahead) {
        const beat = { time: nextTime(), index };
        planned.push(beat);
        onBeat(beat);
        lastTime = beat.time;
        count++;
        index = (index + 1) % beats;
      }
    },

    /**
     * Забуває удари від часу from: tick запланує їх заново.
     * Повертає час першого забутого удару або null. Заглушити їх має той, хто викликає.
     */
    rewind(from) {
      const first = planned.find((beat) => beat.time >= from);
      if (!first) return null;
      planned = planned.filter((beat) => beat.time < from);
      anchor = first.time;
      count = 0;
      index = first.index;
      lastTime = planned.length ? planned[planned.length - 1].time : first.time - interval;
      return first.time;
    },
  };
}
