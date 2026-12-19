// Гра з погашеним екраном. Android присипляє сторінки у фоні, але не медіаплеєри.
// Тому, поки метроном грає, по колу відтворюється беззвучний <audio>,
// а на екрані блокування є кнопка паузи. Сам ритм іде через Web Audio.

const SAMPLE_RATE = 8000;
// Для дуже коротких записів Chrome не показує керування на екрані блокування.
const DURATION = 10; // с
const HEADER_SIZE = 44;

export function createBackgroundAudio({ title, onPlay, onPause }) {
  const session = navigator.mediaSession;
  let audio = null;

  function setHandlers(play, pause) {
    session?.setActionHandler('play', play);
    session?.setActionHandler('pause', pause);
  }

  return {
    start() {
      if (!audio) {
        audio = new Audio(URL.createObjectURL(createSilence()));
        audio.loop = true;
      }
      // Без цього ритм усе одно звучить, просто менш надійно у фоні.
      audio.play().catch((error) => console.warn('Фонове аудіо не запущено', error));
      if (!session) return;
      session.metadata = new MediaMetadata({ title });
      session.playbackState = 'playing';
      setHandlers(onPlay, onPause);
    },

    /** Керування лишається на екрані блокування, щоб можна було продовжити. */
    pause() {
      audio?.pause();
      if (session) session.playbackState = 'paused';
    },

    /** Прибирає керування з екрана блокування. */
    close() {
      if (audio) {
        audio.pause();
        URL.revokeObjectURL(audio.src);
        audio.removeAttribute('src');
        audio.load();
        audio = null;
      }
      if (!session) return;
      session.metadata = null;
      session.playbackState = 'none';
      setHandlers(null, null);
    },
  };
}

// WAV: 8 біт, моно. Тиша в цьому форматі — значення 128.
function createSilence() {
  const size = SAMPLE_RATE * DURATION;
  const bytes = new Uint8Array(HEADER_SIZE + size).fill(128);
  const view = new DataView(bytes.buffer);
  const writeText = (offset, text) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeText(0, 'RIFF');
  view.setUint32(4, HEADER_SIZE - 8 + size, true);
  writeText(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); // розмір опису формату
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // канали
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE, true); // байтів за секунду
  view.setUint16(32, 1, true); // байтів на семпл
  view.setUint16(34, 8, true); // бітів на семпл
  writeText(36, 'data');
  view.setUint32(40, size, true);
  return new Blob([bytes], { type: 'audio/wav' });
}
