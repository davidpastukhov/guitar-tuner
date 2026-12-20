// Гучність із налаштувань (відсотки) → підсилення для Web Audio.

/** Вухо сприймає гучність нелінійно, тому квадрат. */
export function toGain(percent) {
  return (percent / 100) ** 2;
}
