// Записи для перевірки тюнера: що записати, накопичення звуку, назва файлу. Чиста логіка без DOM:
// цим самим кодом tests/record.html записує мікрофон, а tests/replay-check.html — синтезований звук.

import { encodeWav } from './wav.js';

/** Версія формату метаданих у WAV. */
export const FORMAT = 1;

/**
 * Три записи з docs/tuner-recordings.md, розділ 1. steps — кроки з підказкою на екрані й відліком:
 * мітки їхніх початків потрапляють у WAV і розмічають запис. count — чи рахувати ноту на цьому кроці
 * як помилку (на акорді й одразу після нього нота справжня).
 */
export const TAKES = [
  {
    id: '1-strings',
    title: 'Струни',
    text: (strings) => `Від найтовщої до найтоншої, кожну з ${strings} струн по 3 рази: тихо → нормально → дуже сильно. `
      + 'Між ударами — пауза ~3 с, інші струни не глуши. Помилився — не зупиняйся, просто повтори струну.',
    minutes: '~1,5 хв',
  },
  {
    id: '2-tuning',
    title: 'Налаштування',
    text: (strings) => (strings > 4
      ? 'Розладнай 3 струни (наприклад, 6-ту, 3-тю й 1-шу) на око'
      : 'Розладнай 2 струни (наприклад, 4-ту й 1-шу) на око')
      + ' й налаштуй їх так, як робиш зазвичай: щипай, крути кілок. Наприкінці зіграй усі струни по одній у довільному порядку.',
    minutes: '~2 хв',
  },
  {
    id: '3-noise',
    title: 'Шуми',
    text: () => `Підказки з'являтимуться по черзі з відліком — просто роби, що написано. Запис зупиниться сам.`,
    minutes: '~40 с',
    steps: [
      { id: 'silence', seconds: 5, text: 'Тиша. Нічого не роби.', count: true },
      { id: 'speech', seconds: 10, text: 'Говори будь-що звичайним голосом.', count: true },
      { id: 'knock', seconds: 5, text: 'Постукай пальцями по корпусу.', count: true },
      { id: 'slide', seconds: 5, text: 'Проведи пальцями вздовж струн.', count: true },
      { id: 'chord', seconds: 4, text: 'Зіграй акорд боєм.', count: false },
      { id: 'mute', seconds: 3, text: 'Заглуши струни долонею.', count: true },
      { id: 'bridge', seconds: 6, text: 'Тримай струни заглушеними й 3 рази стукни кісточкою пальця по підставці.', count: true },
    ],
  },
];

/** Накопичує звук шматками. Пікові значення й перевантаження — для індикатора на екрані. */
export function createRecording(sampleRate) {
  const chunks = [];
  let length = 0;
  let peak = 0; // найгучніше від початку
  let recentPeak = 0; // найгучніше від останнього takeRecentPeak()
  let clipped = 0; // семплів на межі шкали

  return {
    sampleRate,
    push(chunk) {
      const copy = Float32Array.from(chunk);
      chunks.push(copy);
      length += copy.length;
      for (const sample of copy) {
        const level = Math.abs(sample);
        if (level > recentPeak) recentPeak = level;
        if (level >= 0.999) clipped++;
      }
      peak = Math.max(peak, recentPeak);
    },
    get seconds() {
      return length / sampleRate;
    },
    get peak() {
      return peak;
    },
    get clipped() {
      return clipped;
    },
    takeRecentPeak() {
      const value = recentPeak;
      recentPeak = 0;
      return value;
    },
    /** Увесь звук одним масивом. */
    samples() {
      const all = new Float32Array(length);
      let at = 0;
      for (const chunk of chunks) {
        all.set(chunk, at);
        at += chunk.length;
      }
      return all;
    },
    /** WAV (ArrayBuffer) з метаданими meta. */
    toWav(meta) {
      return encodeWav(this.samples(), sampleRate, {
        format: FORMAT, sampleRate, seconds: Math.round(this.seconds * 100) / 100, peak, clipped, ...meta,
      });
    },
  };
}

const pad = (value) => String(value).padStart(2, '0');

/** Назва файлу: dad_1-strings_20261221-1530.wav. Дата — щоб нові записи не затирали старі. */
export function fileName(instrument, takeId, date) {
  const safe = instrument.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'instrument';
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
  return `${safe}_${takeId}_${stamp}.wav`;
}
