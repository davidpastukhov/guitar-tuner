// Екран метронома: темп, розмір, кружечки долей, старт/стоп.

import { METRONOME } from '../config.js';
import { setUpInfo } from '../info.js';

export function createMetronomeUi({
  meters, onToggle, onBpmChange, onBpmCommit, onTap, onTapCancel, onMeterChange, onSettingsOpen,
}) {
  const meterList = document.getElementById('meter-list');
  const beatList = document.getElementById('beats');
  const bpmValue = document.getElementById('bpm');
  const slider = document.getElementById('bpm-slider');
  const half = document.getElementById('bpm-half');
  const double = document.getElementById('bpm-double');
  const tap = document.getElementById('tap');
  const toggle = document.getElementById('metronome-toggle');
  const status = document.getElementById('metronome-status');

  const meterButtons = meters.map(({ id }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mode';
    button.textContent = id;
    button.addEventListener('click', () => onMeterChange(id));
    return button;
  });
  meterList.replaceChildren(...meterButtons);

  let dots = [];
  let bpm = 0;
  let isBpmShown = false; // доки темпом не скористались, замість числа — іконка

  function step(delta) {
    onBpmChange(bpm + delta);
  }

  // Дотик змінює темп на 1, утримання — швидко.
  function setUpStepButton(button, delta) {
    let timer = 0;

    function repeat() {
      step(delta);
      timer = setTimeout(repeat, METRONOME.holdRepeatMs);
    }

    function release() {
      if (!timer) return;
      clearTimeout(timer);
      timer = 0;
      onBpmCommit();
    }

    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || timer) return;
      step(delta);
      timer = setTimeout(repeat, METRONOME.holdDelayMs);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
      button.addEventListener(type, release);
    }
    // Довге натискання не має відкривати меню браузера.
    button.addEventListener('contextmenu', (event) => event.preventDefault());
    // Клавіатура: click без натискання вказівника.
    button.addEventListener('click', (event) => {
      if (event.detail !== 0) return;
      step(delta);
      onBpmCommit();
    });
  }

  function showBeat(index) {
    dots.forEach((dot, i) => dot.classList.toggle('is-active', i === index));
  }

  setUpStepButton(document.getElementById('bpm-down'), -1);
  setUpStepButton(document.getElementById('bpm-up'), 1);
  slider.min = METRONOME.bpm.min;
  slider.max = METRONOME.bpm.max;
  slider.addEventListener('input', () => onBpmChange(Number(slider.value)));
  slider.addEventListener('change', onBpmCommit);
  toggle.addEventListener('click', onToggle);
  document.getElementById('metronome-settings-button').addEventListener('click', onSettingsOpen);

  for (const [button, factor] of [[half, 0.5], [double, 2]]) {
    button.addEventListener('click', () => {
      onBpmChange(Math.round(bpm * factor));
      onBpmCommit();
    });
  }

  // pointerdown точніший за click: той спрацьовує, коли палець уже піднято.
  tap.addEventListener('pointerdown', (event) => onTap(event.timeStamp));
  setUpInfo(document.getElementById('metronome'));

  // Дотик виявився не ударом, а свайпом між вкладками або прокруткою.
  for (const type of ['swipestart', 'pointercancel']) tap.addEventListener(type, onTapCancel);
  tap.addEventListener('click', (event) => {
    if (event.detail === 0) onTap(event.timeStamp); // клавіатура
  });

  return {
    setBpm(value) {
      bpm = value;
      if (isBpmShown) bpmValue.textContent = value;
      slider.value = value;
      half.disabled = Math.round(value / 2) < METRONOME.bpm.min;
      double.disabled = value * 2 > METRONOME.bpm.max;
    },

    /** Іконка поступається числу до закриття застосунку. */
    showBpm() {
      isBpmShown = true;
      bpmValue.textContent = bpm;
    },

    setMeter({ id, beats }) {
      for (const button of meterButtons) {
        button.setAttribute('aria-pressed', String(button.textContent === id));
      }
      dots = Array.from({ length: beats }, () => {
        const dot = document.createElement('span');
        dot.className = 'beat';
        return dot;
      });
      beatList.replaceChildren(...dots);
    },

    setPlaying(isPlaying) {
      toggle.textContent = isPlaying ? 'Стоп' : 'Старт';
      toggle.classList.toggle('is-playing', isPlaying);
      status.textContent = '';
      if (!isPlaying) showBeat(null);
    },

    /** Підсвічує долю; null — жодної. */
    showBeat,

    showError(message) {
      status.textContent = message;
    },
  };
}
