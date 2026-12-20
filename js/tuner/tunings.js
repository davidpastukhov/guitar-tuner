// Інструменти та їхні строї — лише дані.
// Ноти — від верхньої на грифі струни до нижньої (у гітари від 6-ї до 1-ї).
// timbre — звучання еталонного тону: ключ PLUCK.timbres у js/config.js.
// Перший інструмент і перший стрій кожного інструмента вибрані за замовчуванням.

export const INSTRUMENTS = [
  {
    id: 'guitar',
    name: 'Гітара',
    timbre: 'steel',
    strings: 6,
    tunings: [
      { id: 'standard', name: 'Стандартний', notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
      { id: 'drop-d', name: 'Drop D', notes: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
      { id: 'half-step-down', name: 'На півтону нижче (E♭)', notes: ['E♭2', 'A♭2', 'D♭3', 'G♭3', 'B♭3', 'E♭4'] },
      { id: 'open-g', name: 'Open G', notes: ['D2', 'G2', 'D3', 'G3', 'B3', 'D4'] },
    ],
  },
  {
    id: 'ukulele',
    name: 'Укулеле',
    timbre: 'nylon',
    strings: 4,
    tunings: [
      { id: 'standard', name: 'Стандартний', notes: ['G4', 'C4', 'E4', 'A4'] },
      { id: 'low-g', name: 'Low G', notes: ['G3', 'C4', 'E4', 'A4'] },
      { id: 'baritone', name: 'Баритон', notes: ['D3', 'G3', 'B3', 'E4'] },
      { id: 'd-tuning', name: 'D-стрій', notes: ['A4', 'D4', 'F♯4', 'B4'] },
    ],
  },
];
