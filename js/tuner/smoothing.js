// Адаптивне згладжування центів. Чиста логіка без DOM.
// Дрібне тремтіння гаситься сильно, а справжня зміна тону показується швидко.
//
// Виміряна висота запізнюється: вікно аналізу й медіана кажуть, якою вона була мить тому. Тому показ іде не до
// останнього виміру, а туди, куди висота рухається: струну, яку тягнуть кілком, він наздоганяє раніше, а за
// високим початком сильного удару, що вже спадає, не женеться.

// Після паузи між вимірами не стрибаємо, а продовжуємо плавно, мс.
const MAX_STEP_MS = 40;
// Крок між кадрами, доки його ще не видно, мс.
const FRAME_MS = 17;

export function createCentsSmoother({ slowMs, fastMs, fastCents, jumpCents, maxSpeed = Infinity, trendMs = 0, lagMs = 0 }) {
  let last = null; // { note, cents, time, step }: step — звичайний крок між кадрами
  let measured = []; // виміри за останні trendMs без пауз: { cents, time }

  /** На скільки центів висота зміниться за lagMs, якщо рухатиметься, як досі. */
  function getAhead() {
    if (measured.length < 3) return 0;
    const [first] = measured;
    const latest = measured.at(-1);
    return (latest.cents - first.cents) / (latest.time - first.time) * lagMs;
  }

  return {
    /**
     * trust — наскільки вірити рухові висоти, 0…1: коли звук швидко стихає (струну глушать), вона «злітає».
     * canJump — чи можна стати на далеке значення (понад jumpCents) одразу; інакше й до нього рухаємося рівно.
     */
    push(note, cents, time, trust = 1, canJump = true) {
      // Інша струна або дуже велика зміна: згладжувати немає сенсу.
      if (!last || last.note !== note || (canJump && Math.abs(cents - last.cents) > jumpCents)) {
        last = { note, cents, time, step: last?.step ?? FRAME_MS };
        measured = [{ cents, time }];
        return cents;
      }
      const isPaused = time - last.time > MAX_STEP_MS;
      measured = isPaused ? [] : measured.filter((item) => time - item.time <= trendMs);
      measured.push({ cents, time });
      const change = cents + getAhead() * trust - last.cents;
      const speed = Math.min(1, Math.abs(change) / fastCents);
      const smoothingMs = slowMs + (fastMs - slowMs) * speed;
      const elapsed = Math.min(MAX_STEP_MS, time - last.time);
      const step = isPaused ? last.step : elapsed;
      const move = change * (1 - Math.exp(-elapsed / smoothingMs));
      // Після пропущеного кадру стрілка робить звичайний крок, а не подвійний.
      const longest = maxSpeed * Math.min(step, Math.max(last.step, FRAME_MS));
      const smoothed = last.cents + Math.max(-longest, Math.min(longest, move));
      last = { note, cents: smoothed, time, step };
      return smoothed;
    },

    /** Показане значення тієї самої ноти, центи, або null. */
    getShown(note) {
      return last?.note === note ? last.cents : null;
    },

    /** Стати на cents одразу: далі рух починається звідти. */
    land(note, cents, time) {
      last = { note, cents, time: time - FRAME_MS, step: last?.step ?? FRAME_MS };
      measured = [];
    },

    reset() {
      last = null;
      measured = [];
    },
  };
}
