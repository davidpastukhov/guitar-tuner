// Обертони: скільки енергії на частотах, кратних заданій. Чисті функції без DOM.

/** Копія семплів, плавно зведена до нуля на краях (вікно Ганна): так сусідні обертони не змішуються. */
export function applyWindow(samples) {
  const step = 2 * Math.PI / samples.length;
  return samples.map((sample, i) => sample * (0.5 - 0.5 * Math.cos(step * (i + 0.5))));
}

/** Енергії обертонів frequency, 2·frequency… до maxHz (алгоритм Герцеля). windowed — результат applyWindow. */
export function harmonicEnergies(windowed, sampleRate, frequency, maxHz) {
  const energies = [];
  for (let hz = frequency; hz <= maxHz; hz += frequency) {
    const turn = 2 * Math.cos(2 * Math.PI * hz / sampleRate);
    let last = 0;
    let previous = 0;
    for (let i = 0; i < windowed.length; i++) {
      const next = windowed[i] + turn * last - previous;
      previous = last;
      last = next;
    }
    energies.push(last * last + previous * previous - turn * last * previous);
  }
  return energies;
}

/**
 * Яку частку енергії мають обертони, кратні k: серед усіх (all) і серед вищих за k-й (above).
 * Якщо насправді звучить нота в k разів вища, обидві частки близькі до 1.
 */
export function multiplesShare(energies, k) {
  const share = (from) => {
    let total = 0;
    let multiples = 0;
    for (let n = from; n <= energies.length; n++) {
      total += energies[n - 1];
      if (n % k === 0) multiples += energies[n - 1];
    }
    return total > 0 ? multiples / total : 0;
  };
  return { all: share(1), above: share(k + 1) };
}
