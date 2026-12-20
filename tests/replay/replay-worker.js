// Фоновий потік для tests/replay.html: один запис за раз.

import { replayRecording } from './replay.js';

self.addEventListener('message', async ({ data: { id, url, buffer, name } }) => {
  try {
    let bytes = buffer;
    if (!bytes) {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      bytes = await response.arrayBuffer();
    }
    const result = replayRecording(bytes, name);
    const { time, index, cents } = result.frames;
    self.postMessage({ id, result }, [time.buffer, index.buffer, cents.buffer, result.level.buffer]);
  } catch (error) {
    self.postMessage({ id, error: String(error?.stack ?? error) });
  }
});
