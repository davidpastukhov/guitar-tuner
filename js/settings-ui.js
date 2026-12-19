// Екран налаштувань. Завантажується при першому натисканні шестерні.

import { TUNINGS } from './tuner/tunings.js';

const dialog = document.getElementById('settings');
const list = document.getElementById('tuning-list');

document.getElementById('settings-close').addEventListener('click', () => dialog.close());

export function openSettings({ tuningId, onTuningChange }) {
  list.replaceChildren(...TUNINGS.map((tuning) => {
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'tuning';
    input.checked = tuning.id === tuningId;
    input.addEventListener('change', () => onTuningChange(tuning));

    const name = document.createElement('span');
    name.textContent = tuning.name;
    const notes = document.createElement('span');
    notes.className = 'option-notes';
    notes.textContent = tuning.notes.join(' ');

    const label = document.createElement('label');
    label.className = 'option';
    label.append(input, name, notes);
    return label;
  }));
  if (!dialog.open) dialog.showModal();
}
