// Удар по струні: гучність різко зростає, а тон перші миті нестабільний.
// Чиста логіка без DOM.

export function createAttackDetector({ ratio, lookbackMs, settleMs }) {
  let levels = []; // недавня гучність: { level, time }
  let settledAt = -Infinity;

  return {
    /**
     * Повертає true, доки тон після удару ще не встановився.
     * isStruck — удар помічено інакше: нову струну зіграно тихіше, ніж звучать інші.
     */
    push(level, time, isStruck = false) {
      levels = levels.filter((item) => time - item.time <= lookbackMs);
      const quietest = Math.min(...levels.map((item) => item.level));
      levels.push({ level, time });
      if (time >= settledAt && (isStruck || level > quietest * ratio)) settledAt = time + settleMs;
      return time < settledAt;
    },
  };
}
