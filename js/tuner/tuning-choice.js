// Вибраний інструмент і стрій. Стрій кожного інструмента пам'ятається окремо.

import { INSTRUMENTS } from './tunings.js';

function findOrFirst(items, id) {
  return items.find((item) => item.id === id) ?? items[0];
}

/** Збережені дані → { instrumentId, tuningIds } лише з відомими id. */
export function restoreChoice(saved) {
  // У старих версіях була лише гітара, її стрій зберігався в tuningId.
  const tuningIds = saved?.tuningIds ?? { guitar: saved?.tuningId };
  return {
    instrumentId: findOrFirst(INSTRUMENTS, saved?.instrumentId).id,
    tuningIds: Object.fromEntries(INSTRUMENTS.map(
      ({ id, tunings }) => [id, findOrFirst(tunings, tuningIds[id]).id],
    )),
  };
}

/** Активні { instrument, tuning }. */
export function currentTuning({ instrumentId, tuningIds }) {
  const instrument = findOrFirst(INSTRUMENTS, instrumentId);
  return { instrument, tuning: findOrFirst(instrument.tunings, tuningIds[instrument.id]) };
}

export function chooseTuning(settings, instrumentId, tuningId) {
  settings.instrumentId = instrumentId;
  settings.tuningIds = { ...settings.tuningIds, [instrumentId]: tuningId };
}
