// Еталонний тон струни. Поки він активний, тюнер не слухає мікрофон, щоб не почути сам себе.

import { PLUCK, REFERENCE_TONE } from '../config.js';
import { toGain } from '../sound/volume.js';

/** onEnd викликається, коли тон відзвучав, його зупинено або не вдалося зіграти. */
export function createReferenceTone({ onEnd }) {
  // Власний, бо тон має звучати і без дозволу на мікрофон.
  let context = null;
  let volumeNode = null;
  let voice = null;
  let isActive = false;
  let run = 0; // номер дотику: новий дотик або stop() скасовує попередній
  let timer = 0;

  function finish() {
    if (!isActive) return;
    isActive = false;
    run++;
    clearTimeout(timer);
    voice = null;
    // Не одразу: обірваний тон ще мить плавно стихає.
    timer = setTimeout(() => context?.suspend().catch(() => {}), REFERENCE_TONE.suspendDelayMs);
    onEnd();
  }

  function finishAfterTone() {
    clearTimeout(timer);
    // Навушники відтворюють із затримкою, але її оцінка в браузері буває хибною.
    const latency = Math.min(context?.outputLatency || 0, REFERENCE_TONE.maxLatency);
    const seconds = REFERENCE_TONE.startDelay + PLUCK.seconds + latency + REFERENCE_TONE.pauseAfter;
    timer = setTimeout(finish, seconds * 1000);
  }

  return {
    /** true — від дотику й до кінця паузи після тону. */
    get isActive() {
      return isActive;
    },

    /** Викликати з обробника дотику: інакше браузер не дозволить звук.
     *  timbre — звучання інструмента; volume — відсотки. */
    async play({ frequency, timbre, volume }) {
      const current = ++run;
      isActive = true;
      clearTimeout(timer);
      voice?.stop();
      voice = null;
      try {
        if (!context) {
          context = new AudioContext({ latencyHint: 'interactive' });
          volumeNode = context.createGain();
          volumeNode.connect(context.destination);
        }
        // Вже зараз: якщо браузер так і не ввімкне звук, тюнер однаково знову слухатиме.
        finishAfterTone();
        const [{ playPluck }] = await Promise.all([import('../sound/pluck.js'), context.resume()]);
        if (current !== run) return;
        volumeNode.gain.value = toGain(volume);
        voice = playPluck(context, volumeNode, context.currentTime + REFERENCE_TONE.startDelay, { frequency, timbre });
        finishAfterTone();
      } catch (error) {
        console.error(error);
        if (current === run) finish();
      }
    },

    stop() {
      voice?.stop();
      finish();
    },
  };
}
