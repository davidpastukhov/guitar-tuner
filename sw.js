// Офлайн-робота. Усі файли кешуються при встановленні й далі віддаються з кешу.
// Нова версія завантажується повністю у фоні й діє після кнопки «Оновити» або з наступного
// запуску, тому файли різних версій не змішуються.

// Хеш умісту файлів. Після будь-яких змін онови: правильне значення показує tests/pwa.html.
const VERSION = '517c931b154d';

const FILES = [
  './index.html',
  './manifest.json',
  './css/help.css',
  './css/style.css',
  './css/theme.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './js/chords/chords.js',
  './js/config.js',
  './js/help/diagrams.js',
  './js/help/help-sound.js',
  './js/help/help-ui.js',
  './js/help/topics.js',
  './js/info.js',
  './js/main.js',
  './js/metronome/background-audio.js',
  './js/metronome/meters.js',
  './js/metronome/metronome-ui.js',
  './js/metronome/metronome.js',
  './js/metronome/output-latency.js',
  './js/metronome/preset-editor.js',
  './js/metronome/preset-storage.js',
  './js/metronome/presets-ui.js',
  './js/metronome/presets.js',
  './js/metronome/scheduler.js',
  './js/metronome/sounds/glass.js',
  './js/metronome/sounds/index.js',
  './js/metronome/sounds/minimal.js',
  './js/metronome/sounds/standard.js',
  './js/metronome/sounds/tone.js',
  './js/metronome/tap-tempo.js',
  './js/metronome/wake-lock.js',
  './js/settings-ui.js',
  './js/settings.js',
  './js/sound/body.js',
  './js/sound/pluck.js',
  './js/sound/string.js',
  './js/sound/volume.js',
  './js/swipe.js',
  './js/tabs.js',
  './js/theme.js',
  './js/tuner/attack.js',
  './js/tuner/audio-input.js',
  './js/tuner/calibration-ui.js',
  './js/tuner/calibration.js',
  './js/tuner/color.js',
  './js/tuner/harmonics.js',
  './js/tuner/hold.js',
  './js/tuner/note-switch.js',
  './js/tuner/notes.js',
  './js/tuner/pitch-tracker.js',
  './js/tuner/pitch.js',
  './js/tuner/readout.js',
  './js/tuner/reference-tone.js',
  './js/tuner/smoothing.js',
  './js/tuner/spectrum.js',
  './js/tuner/string-match.js',
  './js/tuner/tuner-ui.js',
  './js/tuner/tuner.js',
  './js/tuner/tuning-choice.js',
  './js/tuner/tunings-ui.js',
  './js/tuner/tunings.js',
  './js/tuner/visualizations/bar.js',
  './js/tuner/visualizations/canvas-view.js',
  './js/tuner/visualizations/index.js',
  './js/tuner/visualizations/minimal.js',
  './js/tuner/visualizations/needle.js',
  './js/tuner/visualizations/wave.js',
  './js/ui/drag-sort.js',
  './js/ui/fretboard.js',
  './js/ui/string-board.js',
  './js/ui/svg.js',
  './js/update.js',
];

const PREFIX = 'guitar-tuner-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // reload: повз кеш браузера, щоб не зберегти стару версію файлу.
    await cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })));
  })());
});

self.addEventListener('message', (event) => {
  // Користувач натиснув «Оновити».
  if (event.data === 'activate') event.waitUntil(self.skipWaiting());
  // Сторінка питає, яка версія працює.
  if (event.data === 'version') event.ports[0].postMessage(VERSION);
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Інші сайти на тому самому домені мають власні кеші: їх не чіпаємо.
    const old = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE);
    await Promise.all(old.map((name) => caches.delete(name)));
    // Щоб офлайн працював уже з першого відкриття.
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(respond(request));
});

async function respond(request) {
  const cache = await caches.open(CACHE);
  const path = request.url.slice(self.registration.scope.length).replace(/[?#].*$/, '');
  const cached = await cache.match(path === '' ? './index.html' : request, { ignoreSearch: true });
  return cached ?? fetch(request);
}
