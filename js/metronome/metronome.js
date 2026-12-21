// Метроном: поєднує планувальник, звук і екран. Завантажується при першому відкритті вкладки.

import { METRONOME } from '../config.js';
import { saveSettings } from '../settings.js';
import { boostCurve, toGain } from '../sound/volume.js';
import { createBackgroundAudio } from './background-audio.js';
import { METERS } from './meters.js';
import { createMetronomeUi } from './metronome-ui.js';
import { createLatencyFilter } from './output-latency.js';
import { createPresetsUi } from './presets-ui.js';
import { createScheduler } from './scheduler.js';
import { SOUNDS } from './sounds/index.js';
import { createTapTempo } from './tap-tempo.js';
import { createWakeLock } from './wake-lock.js';

const DEFAULT_METER = '4/4';

export function createMetronome(settings) {
  let context = null;
  let volume = null; // спільна гучність: метроном і зразок звуку
  let boost = null; // підсилення понад максимум (WaveShaper); усі звуки йдуть через нього
  let output = null; // через нього йдуть усі заплановані удари, щоб їх можна було заглушити
  let sound = null; // модуль вибраного звуку; null, доки не завантажився
  let isPlaying = false;
  let run = 0; // номер запуску: «Стоп» під час старту скасовує його
  let timer = 0;
  let previewTimer = 0;
  let frameId = 0;
  let upcoming = []; // заплановані удари, які ще не показано
  let beforeTap = null; // { bpm, song } до останнього «Настукати», щоб його можна було скасувати

  const scheduler = createScheduler({
    now: () => context?.currentTime ?? 0,
    onBeat(beat) {
      sound.play(context, output, beat.time, { accent: beat.index === 0 });
      upcoming.push(beat);
    },
  });
  const background = createBackgroundAudio({ title: 'Метроном', onPlay: start, onPause: stop });
  const wakeLock = createWakeLock();
  const filterLatency = createLatencyFilter(METRONOME.latency);
  const tapTempo = createTapTempo(METRONOME.tap);
  const ui = createMetronomeUi({
    meters: METERS,
    onToggle: () => (isPlaying ? stop() : start()),
    onBpmChange: changeBpm,
    onBpmCommit: () => saveSettings(settings),
    onTap(time) {
      beforeTap = { bpm: settings.bpm, song: presets.getSelection() };
      const bpm = tapTempo.tap(time);
      if (bpm === null) return;
      changeBpm(bpm);
      saveSettings(settings);
    },
    onTapCancel() {
      if (!beforeTap) return;
      tapTempo.undo();
      setBpm(beforeTap.bpm);
      presets.setSelection(beforeTap.song);
      beforeTap = null;
      saveSettings(settings);
    },
    onMeterChange(id) {
      presets.setSelection(null);
      setMeter(id);
      saveSettings(settings);
    },
    onSettingsOpen: showSettings,
  });
  const presets = createPresetsUi({
    getTempo: () => ({ bpm: settings.bpm, meterId: settings.meterId }),
    onSelect({ bpm, meterId }) {
      setBpm(bpm);
      ui.showBpm();
      if (meterId !== settings.meterId) setMeter(meterId);
      saveSettings(settings);
    },
    onError: ui.showError,
  });

  // Перший виклик має бути після дотику: інакше браузер не дозволить звук.
  async function openContext() {
    setAudioSession('playback');
    if (!context) {
      context = new AudioContext({ latencyHint: 'interactive' });
      volume = context.createGain();
      volume.gain.value = toGain(settings.volume);
      volume.connect(context.destination);
      // Без передискретизації (oversample): вона затримує звук на ~4 мс і дає піки понад 1.
      boost = context.createWaveShaper();
      boost.connect(volume);
      applyBoost();
    }
    await context.resume();
  }

  // iPhone: 'playback' грає і в беззвучному режимі, але не дає тюнеру мікрофон,
  // тому після виходу з метронома повертаємо 'auto'. В інших браузерах цього немає.
  function setAudioSession(type) {
    if (navigator.audioSession) navigator.audioSession.type = type;
  }

  function openOutput() {
    output = context.createGain();
    output.connect(boost);
  }

  async function applySound(id) {
    const entry = SOUNDS.find((item) => item.id === id) ?? SOUNDS[0];
    settings.soundId = entry.id;
    const module = await entry.load();
    // Поки файл завантажувався, могли вибрати інший звук.
    if (settings.soundId === entry.id) sound = module;
  }

  async function start() {
    if (isPlaying) return;
    isPlaying = true;
    const current = ++run;
    clearTimeout(previewTimer);
    ui.showBpm();
    ui.setPlaying(true);
    background.start();
    wakeLock.acquire();
    try {
      await openContext();
      if (!sound) await applySound(settings.soundId);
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
    wakeLock.release();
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

  function showBeats(now) {
    frameId = requestAnimationFrame(showBeats);
    // Звук доходить до динаміка або навушників із затримкою.
    const audible = context.currentTime - filterLatency(context.outputLatency, now);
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

  function changeBpm(value) {
    presets.setSelection(null); // темп уже не відповідає вибраній пісні
    setBpm(value);
    ui.showBpm();
  }

  function setMeter(id) {
    const meter = METERS.find((item) => item.id === id) ?? METERS.find((item) => item.id === DEFAULT_METER);
    settings.meterId = meter.id;
    if (output) dropPlanned(0);
    scheduler.setBeats(meter.beats);
    ui.setMeter(meter);
  }


  // Без підсилення крива не потрібна: звук іде без змін.
  function applyBoost() {
    boost.curve = settings.boost ? boostCurve(settings.boostLevel, METRONOME.boost) : null;
  }

  // Акцент і звичайна доля, щоб почути вибір. Під час гри зразок не потрібен.
  async function playSample() {
    if (isPlaying) return;
    clearTimeout(previewTimer);
    try {
      await openContext();
    } catch (error) {
      console.warn('Зразок звуку не зіграно', error);
      return;
    }
    if (isPlaying || !sound) return;
    const time = context.currentTime + METRONOME.startDelay;
    sound.play(context, boost, time, { accent: true });
    sound.play(context, boost, time + METRONOME.sampleGap, { accent: false });
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      if (!isPlaying) context.suspend();
    }, METRONOME.sampleMs);
  }

  async function showSettings() {
    const { openMetronomeSettings } = await import('../settings-ui.js');
    openMetronomeSettings({
      settings,
      sounds: SOUNDS,
      async onSoundChange(id) {
        try {
          await applySound(id);
        } catch (error) {
          console.error(error);
          return;
        }
        saveSettings(settings);
        playSample();
      },
      onVolumeChange(percent) {
        settings.volume = percent;
        // Плавно, щоб не було тріску.
        volume?.gain.setTargetAtTime(toGain(percent), context.currentTime, 0.01);
      },
      onVolumeCommit() {
        saveSettings(settings);
        playSample();
      },
      onBoostChange(enabled) {
        settings.boost = enabled;
        if (boost) applyBoost();
        saveSettings(settings);
        playSample();
      },
      onBoostLevelChange(percent) {
        settings.boostLevel = percent;
        if (boost) applyBoost();
      },
      onBoostLevelCommit() {
        saveSettings(settings);
        playSample();
      },
    });
  }

  // Екран гасне або застосунок згорнуто: ритм має тривати.
  // Таймери у фоні сповільнюються, тому одразу плануємо удари надовго вперед.
  function handleVisibility() {
    if (!output) return;
    if (document.hidden) {
      tick();
      return;
    }
    wakeLock.acquire();
    // Система могла призупинити звук, наприклад, через дзвінок.
    context.resume().catch(() => {});
    dropPlanned(METRONOME.lookahead);
  }

  document.addEventListener('visibilitychange', handleVisibility);
  setBpm(settings.bpm);
  setMeter(settings.meterId);
  ui.setPlaying(false);
  // Якщо не вийде, «Старт» спробує ще раз.
  applySound(settings.soundId).catch((error) => console.error(error));

  return {
    /** Перехід на іншу вкладку: клацання заважало б тюнеру. */
    leave() {
      stop();
      background.close();
      setAudioSession('auto');
    },
  };
}
