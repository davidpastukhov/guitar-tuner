// Чи справді зіграно іншу ноту. Чиста логіка без DOM.
//
// Від удару по одній струні відгукуються й інші відкриті: E4 збуджує A2, бо її третій обертон —
// та сама E4. Коли палець глушить E4 перед наступним щипком, мікрофон чує лише відгук A2.
// Тому стрибок висоти приймаємо швидко тільки після нового удару, а без нього — коли
// нова висота тримається довго.

import { centsBetween } from './notes.js';

export function createNoteSwitch({ jumpCents, struckMs, unstruckMs }) {
  let current = null; // прийнята висота: { frequency, time }
  let candidate = null; // інша висота, що чекає підтвердження: { frequency, since }
  let struckAt = -Infinity;

  const isNear = (frequency, other) => Math.abs(centsBetween(frequency, other.frequency)) <= jumpCents;

  return {
    /** Викликати, поки тон після удару по струні не встановився. */
    strike(time) {
      struckAt = time;
    },

    /** Повертає 'same' — та сама нота, 'new' — інша, 'wait' — ще не підтверджено. */
    push(frequency, time) {
      // Плавна зміна — це кілок, а не інша струна, хоч би як далеко вона зайшла.
      if (current && isNear(frequency, current)) {
        current = { frequency, time };
        candidate = null;
        return 'same';
      }
      if (candidate && isNear(frequency, candidate)) candidate.frequency = frequency;
      else candidate = { frequency, since: time };
      // Після останнього удару попередня нота вже звучала, отже, вдарили саме її.
      const isEcho = current !== null && current.time >= struckAt;
      if (time - candidate.since < (isEcho ? unstruckMs : struckMs)) return 'wait';
      current = { frequency, time };
      candidate = null;
      return 'new';
    },

    /** Тиша: наступна нота може бути будь-якою. */
    reset() {
      current = candidate = null;
    },
  };
}
