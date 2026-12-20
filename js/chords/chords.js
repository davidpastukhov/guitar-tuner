// Аплікатури акордів — лише дані. Ключ — id інструмента з js/tuner/tunings.js, стрій стандартний.
// frets — лад кожної струни, fingers — палець (1 вказівний, 2 середній, 3 безіменний, 4 мізинець);
// символи йдуть від верхньої на грифі струни до нижньої: у гітари від 6-ї до 1-ї, в укулеле від 4-ї.
// x — струну не грають, 0 — вона відкрита. Аплікатури перевіряє tests/pitch.html.

export const CHORDS = {
  guitar: [
    { name: 'C', frets: 'x32010', fingers: 'x32010' },
    { name: 'G', frets: '320003', fingers: '210003' },
    { name: 'D', frets: 'xx0232', fingers: 'xx0132' },
    { name: 'Am', frets: 'x02210', fingers: 'x02310' },
    { name: 'Em', frets: '022000', fingers: '023000' },
    { name: 'E', frets: '022100', fingers: '023100' },
    { name: 'A', frets: 'x02220', fingers: 'x01230' },
    { name: 'Dm', frets: 'xx0231', fingers: 'xx0231' },
  ],
  ukulele: [
    { name: 'C', frets: '0003', fingers: '0003' },
    { name: 'G', frets: '0232', fingers: '0132' },
    { name: 'Am', frets: '2000', fingers: '2000' },
    { name: 'F', frets: '2010', fingers: '2010' },
  ],
};

/** 'x32010' → ['x', 3, 2, 0, 1, 0] */
export function parseFrets(frets) {
  return [...frets].map((fret) => (fret === 'x' ? fret : Number(fret)));
}
