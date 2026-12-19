// Не дає екрану згаснути, поки грає метроном.

export function createWakeLock() {
  let isWanted = false;
  let lock = null;

  function release() {
    isWanted = false;
    lock?.release().catch(() => {});
    lock = null;
  }

  return {
    /** Викликати й після повернення в застосунок: у фоні браузер знімає блокування. */
    async acquire() {
      isWanted = true;
      if (!navigator.wakeLock || (lock && !lock.released)) return;
      try {
        const newLock = await navigator.wakeLock.request('screen');
        // Поки чекали, метроном зупинили або блокування вже отримано.
        if (!isWanted || (lock && !lock.released)) newLock.release().catch(() => {});
        else lock = newLock;
      } catch (error) {
        // Наприклад, режим економії заряду. Ритм триватиме й з погашеним екраном.
        console.warn('Екран може згаснути', error);
      }
    },
    release,
  };
}
