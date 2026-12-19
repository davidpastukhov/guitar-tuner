// Строї — лише дані. Ноти від 6-ї (найтовщої) струни до 1-ї.
// Перший стрій — стандартний, він вибраний за замовчуванням.

export const TUNINGS = [
  { id: 'standard', name: 'Стандартний', notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  { id: 'drop-d', name: 'Drop D', notes: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  { id: 'half-step-down', name: 'На півтону нижче (E♭)', notes: ['E♭2', 'A♭2', 'D♭3', 'G♭3', 'B♭3', 'E♭4'] },
  { id: 'open-g', name: 'Open G', notes: ['D2', 'G2', 'D3', 'G3', 'B3', 'D4'] },
];
