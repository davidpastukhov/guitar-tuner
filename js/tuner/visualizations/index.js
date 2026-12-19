// Перелік візуалізацій. Перша — за замовчуванням. Код вантажиться лише для вибраної.
//
// Кожен модуль має однаковий інтерфейс:
//   init(canvas), update({ note, cents, color }), destroy();
//   showsCents — true, якщо модуль сам показує число центів.
// update викликається щокадру; cents = null означає тишу.

export const VISUALIZATIONS = [
  { id: 'wave', name: 'Хвиля', load: () => import('./wave.js') },
  { id: 'needle', name: 'Стрілка', load: () => import('./needle.js') },
  { id: 'bar', name: 'Шкала', load: () => import('./bar.js') },
  { id: 'minimal', name: 'Мінімал', load: () => import('./minimal.js') },
];
