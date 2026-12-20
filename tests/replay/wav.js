// WAV: моно, PCM 16 біт. Метадані запису — JSON у стандартному чанку LIST/INFO/ICMT (коментар):
// програми, що їх не знають, просто пропускають. Чисті функції без DOM.

const text = (view, at, value) => [...value].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
const readText = (view, at, length) => String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + at, length));

/** samples — Float32Array −1…1. meta — будь-який об'єкт, що переводиться в JSON. Результат — ArrayBuffer. */
export function encodeWav(samples, sampleRate, meta = null) {
  const comment = meta ? new TextEncoder().encode(JSON.stringify(meta)) : new Uint8Array(0);
  // Рядок у INFO закінчується нулем; розмір чанка — парний.
  const commentSize = comment.length + 1;
  const infoSize = meta ? 4 + 8 + commentSize + (commentSize % 2) : 0;
  const listSize = meta ? 8 + infoSize : 0;
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(12 + 24 + listSize + 8 + dataSize);
  const view = new DataView(buffer);
  text(view, 0, 'RIFF');
  view.setUint32(4, buffer.byteLength - 8, true);
  text(view, 8, 'WAVE');
  text(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // моно
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  let at = 36;
  if (meta) {
    text(view, at, 'LIST');
    view.setUint32(at + 4, infoSize, true);
    text(view, at + 8, 'INFO');
    text(view, at + 12, 'ICMT');
    view.setUint32(at + 16, commentSize, true);
    new Uint8Array(buffer, at + 20, comment.length).set(comment);
    at += listSize;
  }
  text(view, at, 'data');
  view.setUint32(at + 4, dataSize, true);
  const pcm = new Int16Array(buffer, at + 8, samples.length);
  for (let i = 0; i < samples.length; i++) {
    pcm[i] = Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767);
  }
  return buffer;
}

/**
 * Будь-який нестиснений WAV: PCM 8/16/24/32 біт або float 32/64; з кількох каналів береться перший.
 * Результат: { samples (Float32Array), sampleRate, meta (з ICMT або null), bits }.
 */
export function decodeWav(buffer) {
  const view = new DataView(buffer);
  if (readText(view, 0, 4) !== 'RIFF' || readText(view, 8, 4) !== 'WAVE') throw new Error('Це не WAV');
  let format = null;
  let meta = null;
  let data = null;
  for (let at = 12; at + 8 <= view.byteLength;) {
    const id = readText(view, at, 4);
    const size = view.getUint32(at + 4, true);
    const body = at + 8;
    if (id === 'fmt ') {
      let code = view.getUint16(body, true);
      if (code === 0xfffe) code = view.getUint16(body + 24, true); // WAVE_FORMAT_EXTENSIBLE
      format = {
        code, channels: view.getUint16(body + 2, true), sampleRate: view.getUint32(body + 4, true),
        bits: view.getUint16(body + 14, true),
      };
    } else if (id === 'data') {
      data = { at: body, size: Math.min(size, view.byteLength - body) };
    } else if (id === 'LIST' && readText(view, body, 4) === 'INFO') {
      for (let item = body + 4; item + 8 <= body + size;) {
        const itemSize = view.getUint32(item + 4, true);
        if (readText(view, item, 4) === 'ICMT') {
          const bytes = new Uint8Array(buffer, item + 8, itemSize);
          const end = bytes.indexOf(0);
          try {
            meta = JSON.parse(new TextDecoder().decode(end >= 0 ? bytes.subarray(0, end) : bytes));
          } catch {
            meta = null; // звичайний коментар, не наш
          }
        }
        item += 8 + itemSize + (itemSize % 2);
      }
    }
    at = body + size + (size % 2);
  }
  if (!format || !data) throw new Error('У WAV немає fmt або data');
  const { code, channels, sampleRate, bits } = format;
  const bytes = bits / 8;
  const frame = bytes * channels;
  const length = Math.floor(data.size / frame);
  const samples = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const at = data.at + i * frame;
    if (code === 3) samples[i] = bits === 64 ? view.getFloat64(at, true) : view.getFloat32(at, true);
    else if (bits === 8) samples[i] = (view.getUint8(at) - 128) / 128;
    else if (bits === 16) samples[i] = view.getInt16(at, true) / 32768;
    else if (bits === 24) samples[i] = ((view.getInt8(at + 2) << 16) | (view.getUint8(at + 1) << 8) | view.getUint8(at)) / 8388608;
    else if (bits === 32) samples[i] = view.getInt32(at, true) / 2147483648;
    else throw new Error(`Непідтримуваний WAV: ${bits} біт`);
  }
  return { samples, sampleRate, meta, bits };
}
