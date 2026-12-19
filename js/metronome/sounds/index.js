// Перелік звуків. Перший — за замовчуванням. Код вантажиться лише для вибраного.
//
// Кожен модуль має однаковий інтерфейс:
//   play(context, destination, time, { accent }) — один удар на час time.

export const SOUNDS = [
  { id: 'standard', name: 'Стандартний', load: () => import('./standard.js') },
  { id: 'glass', name: 'Скляний', load: () => import('./glass.js') },
  { id: 'minimal', name: 'Мінімалістичний', load: () => import('./minimal.js') },
];
