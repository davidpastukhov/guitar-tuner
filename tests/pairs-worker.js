// Одна перевірка для tests/pairs.html в окремому потоці. tracker — адреса модуля тюнера.

import { checkPairs } from './pitch-scenarios.js';

self.addEventListener('message', async ({ data: { id, tracker, strings, condition, seed } }) => {
  const { createPitchTracker } = await import(tracker);
  self.postMessage({ id, result: checkPairs(createPitchTracker, strings, condition, seed) });
});
