// Метроном: поєднує планувальник, звук і екран. Завантажується при першому відкритті вкладки.

import { METRONOME } from '../config.js';
import { saveSettings } from '../settings.js';
import { createBackgroundAudio } from './background-audio.js';
import { METERS } from './meters.js';
import { createMetronomeUi } from './metronome-ui.js';
import { createScheduler } from './scheduler.js';
import * as sound from './sounds/standard.js';

const DEFAULT_METER = '4/4';

export function createMetronome(settings) {
  let context = null;
  let output = null; // через нього йдуть усі заплановані удари, щоб їх можна було заглушити
  let isPlaying = false;
  let run = 0; // номер запуску: «Стоп» під час старту скасовує його
  let timer = 0;
  let frameId = 0;
  let upcoming = []; // заплановані удари, які ще не показано

  const scheduler = createScheduler({
    now: () => context?.currentTime ?? 0,
    onBeat(beat) {
      sound.play(context, output, beat.time, { accent: beat.index === 0 });
      upcoming.push(beat);
    },
  });
  const background = createBackgroundAudio({ title: 'Метроном', onPlay: start, onPause: stop });
  const ui = createMetronomeUi({
    meters: METERS,
    onToggle: () => (isPlaying ? stop() : start()),
    onBpmChange: setBpm,
    onBpmCommit: () => saveSettings(settings),
    onMeterChange(id) {
      setMeter(id);
      saveSettings(settings);
    },
  });

  function openOutput() {
    output = context.createGain();
    output.connect(context.destination);
  }

  async function start() {
    if (isPlaying) return;
    isPlaying = true;
    const current = ++run;
    ui.setPlaying(true);
    background.start();
    try {
      context ??= new AudioContext({ latencyHint: 'interactive' });
      await context.resume();
    } catch (error) {
      console.error(error);
      if (current !== run) return;
      stop();
      ui.showError('Не вдалося ввімкнути звук');
      return;
    }
    if (current !== run) return;
    openOutput();
    upcoming = [];
    scheduler.start(context.currentTime + METRONOME.startDelay);
    timer = setInterval(tick, METRONOME.timerMs);
    tick();
    frameId = requestAnimationFrame(showBeats);
  }

  function stop() {
    if (!isPlaying) return;
    isPlaying = false;
    run++;
    clearInterval(timer);
    cancelAnimationFrame(frameId);
    output?.disconnect();
    output = null;
    context?.suspend();
    background.pause();
    ui.setPlaying(false);
  }

  // Таймер лише будить планувальник; час ударів задає годинник аудіо.
  function tick() {
    scheduler.tick(document.hidden ? METRONOME.hiddenLookahead : METRONOME.lookahead);
  }

  // Скасовує удари, заплановані далі ніж на delay секунд наперед.
  function dropPlanned(delay) {
    const from = scheduler.rewind(context.currentTime + delay);
    if (from === null) return;
    output.gain.setValueAtTime(0, from);
    openOutput();
    upcoming = upcoming.filter((beat) => beat.time < from);
  }

  function showBeats() {
    frameId = requestAnimationFrame(showBeats);
    // Звук доходить до динаміка або навушників із затримкою.
    const audible = context.currentTime - (context.outputLatency || 0);
    let current = null;
    while (upcoming.length && upcoming[0].time <= audible) current = upcoming.shift();
    if (current) ui.showBeat(current.index);
  }

  function setBpm(value) {
    const { min, max } = METRONOME.bpm;
    settings.bpm = Math.max(min, Math.min(max, value));
    scheduler.setBpm(settings.bpm);
    ui.setBpm(settings.bpm);
  }

  function setMeter(id) {
    const meter = METERS.find((item) => item.id === id) ?? METERS.find((item) => item.id === DEFAULT_METER);
    settings.meterId = meter.id;
    if (output) dropPlanned(0);
    scheduler.setBeats(meter.beats);
    ui.setMeter(meter);
  }

  // Екран гасне або застосунок згорнуто: ритм має тривати.
  // Таймери у фоні сповільнюються, тому одразу плануємо удари надовго вперед.
  function handleVisibility() {
    if (!output) return;
    if (document.hidden) {
      tick();
      return;
    }
    // Система могла призупинити звук, наприклад, через дзвінок.
    context.resume().catch(() => {});
    dropPlanned(METRONOME.lookahead);
  }

  document.addEventListener('visibilitychange', handleVisibility);
  setBpm(settings.bpm);
  setMeter(settings.meterId);
  ui.setPlaying(false);

  return {
    /** Перехід на іншу вкладку: клацання заважало б тюнеру. */
    leave() {
      stop();
      background.close();
    },
  };
}
