// Вікно редагування пісні: назва, темп, розмір.

import { METRONOME } from '../config.js';
import { METERS } from './meters.js';

export function createPresetEditor() {
  const dialog = document.getElementById('preset-editor');
  const form = document.getElementById('preset-editor-form');
  const title = document.getElementById('preset-edit-title');
  const bpm = document.getElementById('preset-edit-bpm');
  const meter = document.getElementById('preset-edit-meter');
  const half = document.getElementById('preset-edit-half');
  const double = document.getElementById('preset-edit-double');
  const extra = document.getElementById('preset-edit-extra');
  const { min, max } = METRONOME.bpm;

  bpm.min = min;
  bpm.max = max;
  meter.replaceChildren(...METERS.map(({ id }) => new Option(id, id)));

  function updateButtons() {
    half.disabled = Math.round(bpm.value / 2) < min;
    double.disabled = bpm.value * 2 > max;
  }

  function scale(factor) {
    bpm.value = Math.round(bpm.value * factor);
    updateButtons();
  }

  bpm.addEventListener('input', updateButtons);
  half.addEventListener('click', () => scale(0.5));
  double.addEventListener('click', () => scale(2));
  document.getElementById('preset-edit-cancel').addEventListener('click', () => dialog.close());

  return {
    /**
     * extraAction — { label, run } для додаткової кнопки або null.
     * onSave({ title, bpm, meterId }) та run() повертають true, якщо вікно можна закрити.
     */
    open(preset, { onSave, extraAction }) {
      title.value = preset.title;
      bpm.value = preset.bpm;
      meter.value = preset.meterId;
      updateButtons();

      extra.hidden = !extraAction;
      extra.textContent = extraAction?.label ?? '';
      // Властивості, а не addEventListener: вікно відкривають багато разів.
      extra.onclick = () => {
        if (extraAction.run()) dialog.close();
      };
      form.onsubmit = (event) => {
        event.preventDefault();
        title.value = title.value.trim();
        if (!form.reportValidity()) return;
        if (onSave({ title: title.value, bpm: Number(bpm.value), meterId: meter.value })) dialog.close();
      };
      dialog.showModal();
    },
  };
}
