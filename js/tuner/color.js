// Відхилення в центах → колір. Чиста функція без DOM.

/**
 * stops — [{ cents, color: [r, g, b] }] за зростанням cents.
 * Між сусідніми точками колір змінюється плавно, за краями — сталий.
 */
export function centsToColor(cents, stops) {
  const deviation = Math.abs(cents);
  const next = stops.findIndex((stop) => deviation <= stop.cents);
  if (next === 0) return toCss(stops[0].color);
  if (next === -1) return toCss(stops[stops.length - 1].color);

  const from = stops[next - 1];
  const to = stops[next];
  const ratio = (deviation - from.cents) / (to.cents - from.cents);
  return toCss(from.color.map((value, i) => value + (to.color[i] - value) * ratio));
}

function toCss(color) {
  return `rgb(${color.map(Math.round).join(', ')})`;
}

/** '#rrggbb' → [r, g, b]. */
export function parseHex(hex) {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
}
