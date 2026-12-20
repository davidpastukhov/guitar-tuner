// Звук у довідці: струни, акорди перебором і приклад ритму. Одночасно звучить щось одне.

import { HELP, METRONOME, PLUCK } from '../config.js';
import { createScheduler } from '../metronome/scheduler.js';
import { SOUNDS } from '../metronome/sounds/index.js';
import { playPluck, preparePluck } from '../sound/pluck.js';
import { toGain } from '../sound/volume.js';

/** Гучність — та сама, що в еталонного тону та метронома: settings.referenceVolume і settings.volume. */
export function createHelpSound(settings) {
  let context = null;
  let run = 0; // номер звуку: новий дотик або stop() скасовує попередній
  let voices = [];
  let output = null;
  let timer = 0;
  let frameId = 0;
  let onStop = null;

  function stop() {
    run++;
    clearInterval(timer);
    cancelAnimationFrame(frameId);
    for (const voice of voices) voice.stop();
    voices = [];
    // Плавно, щоб не клацнуло; разом з уже запланованими ударами.
    output?.gain.setTargetAtTime(0, context.currentTime, PLUCK.stopSeconds / 2);
    output = null;
    const callback = onStop;
    onStop = null;
    callback?.();
    timer = setTimeout(() => context?.suspend().catch(() => {}), HELP.suspendDelayMs);
  }

  // Викликати з обробника дотику. Повертає false, якщо тим часом почалося інше.
  async function begin(percent, share = 1) {
    stop();
    clearTimeout(timer);
    const current = run;
    context ??= new AudioContext({ latencyHint: 'interactive' });
    await context.resume();
    if (current !== run) return false;
    output = context.createGain();
    output.gain.value = toGain(percent) * share;
    output.connect(context.destination);
    return true;
  }

  return {
    stop,

    /**
     * Частоти звучать одна за одною. onNote(i) — у мить, коли починається i-та.
     * Разом вони не мають хрипіти, тому акорд тихіший за окрему струну.
     */
    async playNotes(frequencies, timbre, onNote = () => {}) {
      const share = frequencies.length > 1 ? HELP.chordShare : 1;
      if (!await begin(settings.referenceVolume, share)) return;
      // Спершу всі ноти акорду: інакше на повільному телефоні перші запізнилися б.
      for (const frequency of frequencies) preparePluck(context, { frequency, timbre });
      const start = context.currentTime + HELP.startDelay;
      voices = frequencies.map((frequency, i) => (
        playPluck(context, output, start + i * HELP.strumSeconds, { frequency, timbre })
      ));
      const current = run;
      let next = 0;
      const follow = () => {
        while (next < frequencies.length && context.currentTime >= start + next * HELP.strumSeconds) onNote(next++);
        if (next < frequencies.length) frameId = requestAnimationFrame(follow);
      };
      follow();
      const seconds = HELP.startDelay + frequencies.length * HELP.strumSeconds + PLUCK.seconds;
      timer = setTimeout(() => {
        if (current === run) stop();
      }, seconds * 1000);
    },

    /** Метроном до stop(). onBeat(index) — разом зі звуком; onEnd — коли його зупинено. */
    async playRhythm({ bpm, beats, onBeat, onEnd }) {
      const ready = begin(settings.volume);
      onStop = onEnd; // одразу: зупинити можуть ще до першого удару
      if (!await ready) return;
      const current = run;
      const { load } = SOUNDS.find(({ id }) => id === settings.soundId) ?? SOUNDS[0];
      const sound = await load();
      if (current !== run) return;
      let upcoming = [];
      const scheduler = createScheduler({
        now: () => context.currentTime,
        onBeat(beat) {
          sound.play(context, output, beat.time, { accent: beat.index === 0 });
          upcoming.push(beat);
        },
      });
      scheduler.setBpm(bpm);
      scheduler.setBeats(beats);
      scheduler.start(context.currentTime + METRONOME.startDelay);
      const tick = () => scheduler.tick(METRONOME.lookahead);
      tick();
      timer = setInterval(tick, METRONOME.timerMs);
      const follow = () => {
        frameId = requestAnimationFrame(follow);
        while (upcoming[0]?.time <= context.currentTime) onBeat(upcoming.shift().index);
      };
      follow();
    },
  };
}
