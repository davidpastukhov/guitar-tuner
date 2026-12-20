// Мікрофон і Web Audio. Нічого не знає про інтерфейс.

import { AUDIO } from '../config.js';

// Обробка голосу спотворює звук струни, тому її вимкнено. Ті самі параметри бере tests/record.html.
export const MICROPHONE = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
  channelCount: 1,
};

/** Скільки останніх семплів аналізує тюнер у кожному кадрі. */
export function windowSize(sampleRate) {
  return 2 ** Math.ceil(Math.log2(AUDIO.windowSeconds * sampleRate));
}

export function createAudioInput() {
  let context = null;
  let stream = null;
  let analyser = null;
  let buffer = null;
  let starting = null;

  async function open() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new DOMException('getUserMedia is unavailable', 'SecurityError');
    }
    stop();
    stream = await navigator.mediaDevices.getUserMedia({ audio: MICROPHONE });

    try {
      context = new AudioContext({ latencyHint: 'interactive' });
      analyser = context.createAnalyser();
      analyser.fftSize = windowSize(context.sampleRate);
      buffer = new Float32Array(analyser.fftSize);
      context.createMediaStreamSource(stream).connect(analyser);
    } catch (error) {
      stop();
      throw error;
    }
  }

  function isLive() {
    return stream?.getAudioTracks()[0]?.readyState === 'live';
  }

  function stop() {
    stream?.getTracks().forEach((track) => track.stop());
    context?.close();
    stream = context = analyser = buffer = null;
  }

  return {
    /** Вмикає мікрофон або відновлює його після паузи. Помилка — DOMException. */
    async start() {
      if (!isLive()) {
        starting ??= open().finally(() => { starting = null; });
        await starting;
      }
      // Без await: до дотику користувача браузер може не завершити цей проміс.
      if (context?.state !== 'running') context?.resume().catch(() => {});
    },

    stop,

    /** 'off' — мікрофон вимкнено, 'suspended' — браузер чекає на дотик, 'running' — слухаємо. */
    get state() {
      if (!context || !isLive()) return 'off';
      return context.state === 'running' ? 'running' : 'suspended';
    },

    /** Останні семпли з мікрофона. Буфер спільний для всіх викликів. */
    read() {
      analyser.getFloatTimeDomainData(buffer);
      return { samples: buffer, sampleRate: context.sampleRate };
    },
  };
}
