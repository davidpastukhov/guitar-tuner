// Гучність із налаштувань (відсотки) → підсилення для Web Audio.

/** Вухо сприймає гучність нелінійно, тому квадрат. */
export function toGain(percent) {
  return (percent / 100) ** 2;
}

/** Крива для WaveShaperNode: м'яке насичення, що робить звук гучнішим, не виходячи за межі ±1.
 *  percent — сила підсилення; maxDrive — у скільки разів гучнішають тихі частини на 100 %. */
export function boostCurve(percent, { maxDrive, curvePoints }) {
  const drive = maxDrive ** (percent / 100);
  const scale = Math.tanh(drive);
  const curve = new Float32Array(curvePoints);
  for (let i = 0; i < curvePoints; i++) {
    const x = (i / (curvePoints - 1)) * 2 - 1;
    curve[i] = Math.tanh(drive * x) / scale;
  }
  return curve;
}
