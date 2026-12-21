// Удар по струні: гучність різко зростає, а тон перші миті нестабільний.
// Чиста логіка без DOM.
//
// Зростання тихіше за minLevel — це шум тиші, а не удар. Якби він починав очікування, справжній удар
// припав би на його середину, і в кінці очікування те саме зростання гучності почалося б знову.

export function createAttackDetector({ ratio, lookbackMs, settleMs, minLevel = 0 }) {
  let levels = []; // недавня гучність: { level, time }
  let settledAt = -Infinity;
  let hasRisen = false; // чи зростала гучність за останнє очікування

  return {
    /** Чи останній удар — справжнє зростання гучності, а не лише нове в спектрі (isStruck). */
    get hasRisen() {
      return hasRisen;
    },

    /** Коли скінчиться (чи скінчилось) останнє очікування, мс. */
    get settledAt() {
      return settledAt;
    },

    /**
     * Повертає true, доки тон після удару ще не встановився.
     * isStruck — удар помічено інакше: нову струну зіграно тихіше, ніж звучать інші.
     */
    push(level, time, isStruck = false) {
      levels = levels.filter((item) => time - item.time <= lookbackMs);
      const quietest = Math.min(...levels.map((item) => item.level));
      levels.push({ level, time });
      const isRise = level >= minLevel && level > quietest * ratio;
      if (time >= settledAt && (isStruck || isRise)) {
        settledAt = time + settleMs;
        hasRisen = isRise;
      } else if (time < settledAt && isRise) {
        hasRisen = true;
      }
      return time < settledAt;
    },
  };
}
