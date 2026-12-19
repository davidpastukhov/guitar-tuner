// Точка входу: одразу запускає тюнер.

import { PITCH, SMOOTHING } from './config.js';
import { createAudioInput } from './tuner/audio-input.js';
import { createMedianFilter, detectPitch } from './tuner/pitch.js';
import { createTunerUi } from './tuner/tuner-ui.js';

const input = createAudioInput();
const median = createMedianFilter(SMOOTHING.medianSize);
const ui = createTunerUi({ onMicRequest: startListening });

let frameId = 0;
let lastPitchTime = -Infinity;

async function startListening() {
  if (input.state === 'off') {
    cancelAnimationFrame(frameId);
    ui.showWaiting();
  }
  try {
    await input.start();
  } catch (error) {
    console.error(error);
    ui.showError(error);
    return;
  }
  cancelAnimationFrame(frameId);
  frameId = requestAnimationFrame(update);
}

function update(now) {
  frameId = requestAnimationFrame(update);

  if (input.state !== 'running') {
    median.reset();
    ui.showMicOff();
    return;
  }

  const { samples, sampleRate } = input.read();
  const pitch = detectPitch(samples, sampleRate, PITCH);
  if (pitch) {
    lastPitchTime = now;
    ui.showFrequency(median.push(pitch.frequency));
  } else if (now - lastPitchTime > SMOOTHING.holdMs) {
    median.reset();
    ui.showSilence();
  }
}

// Поки застосунок був у фоні, система могла забрати мікрофон.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && input.state !== 'running') startListening();
});

startListening();
