// Список пісень: власні та вбудовані. Будь-яку можна змінити, власну — видалити,
// вбудованій — повернути початкові значення.

import { createPresetEditor } from './preset-editor.js';
import {
  loadCustomPresets, loadPresetEdits, saveCustomPresets, savePresetEdits,
} from './preset-storage.js';
import { PRESETS } from './presets.js';

/** getTempo() — поточні { bpm, meterId }; onSelect(preset) — вибрано пісню. */
export function createPresetsUi({ getTempo, onSelect, onError }) {
  const list = document.getElementById('preset-list');
  const form = document.getElementById('preset-form');
  const title = document.getElementById('preset-title');
  const artist = document.getElementById('preset-artist');
  const editor = createPresetEditor();

  let custom = loadCustomPresets();
  let edits = loadPresetEdits();
  let selected = null; // id вбудованої пісні або сам об'єкт власної

  function checkSaved(isSaved) {
    if (!isSaved) onError('Не вдалося зберегти пісні');
    return isSaved;
  }

  function setCustom(presets) {
    if (!checkSaved(saveCustomPresets(presets))) return false;
    custom = presets;
    return true;
  }

  function setEdits(newEdits) {
    if (!checkSaved(savePresetEdits(newEdits))) return false;
    edits = newEdits;
    return true;
  }

  // Змінили вибрану пісню: нові темп і розмір діють відразу.
  function finishChange(wasSelected, key, preset) {
    if (wasSelected) {
      onSelect(preset);
      selected = key;
    }
    render();
    return true;
  }

  function editCustom(preset) {
    const replace = (changed) => custom.map((other) => (other === preset ? changed : other));
    editor.open(preset, {
      onSave: (changed) => setCustom(replace(changed))
        && finishChange(selected === preset, changed, changed),
      extraAction: {
        label: 'Видалити',
        run() {
          if (!confirm(`Видалити «${preset.title}»?`)) return false;
          return setCustom(custom.filter((other) => other !== preset)) && finishChange(false);
        },
      },
    });
  }

  function editBuiltIn(original) {
    const { id } = original;
    editor.open({ ...original, ...edits[id] }, {
      onSave: (changed) => setEdits({ ...edits, [id]: changed })
        && finishChange(selected === id, id, changed),
      extraAction: edits[id] ? {
        label: 'Повернути початкові',
        run() {
          const { [id]: removed, ...rest } = edits;
          return setEdits(rest) && finishChange(selected === id, id, original);
        },
      } : null,
    });
  }

  function createText(className, text) {
    const element = document.createElement('span');
    element.className = className;
    element.textContent = text;
    return element;
  }

  // key — те, що запам'ятовує selected.
  function createItem(preset, key, onEdit) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'preset';
    button.setAttribute('aria-pressed', String(key === selected));
    const name = createText('preset-name', preset.title);
    if (preset.artist) name.append(createText('preset-artist', preset.artist));
    button.append(name, createText('preset-tempo', `${preset.bpm} · ${preset.meterId}`));
    button.addEventListener('click', () => {
      onSelect(preset);
      selected = key;
      render();
    });

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'icon-button';
    edit.innerHTML = '<svg width="22" height="22" aria-hidden="true"><use href="#pencil"/></svg>';
    edit.setAttribute('aria-label', `Змінити «${preset.title}»`);
    edit.addEventListener('click', onEdit);

    const item = document.createElement('li');
    item.append(button, edit);
    return item;
  }

  function render() {
    list.replaceChildren(
      ...custom.map((preset) => createItem(preset, preset, () => editCustom(preset))),
      ...PRESETS.map((original) => createItem(
        { ...original, ...edits[original.id] }, original.id, () => editBuiltIn(original),
      )),
    );
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = title.value.trim();
    if (!name) return;
    const preset = { title: name, artist: artist.value.trim(), ...getTempo() };
    if (!setCustom([preset, ...custom])) return;
    selected = preset;
    title.value = artist.value = '';
    document.activeElement?.blur(); // ховає клавіатуру
    render();
  });

  render();

  return {
    /** Темп або розмір змінили вручну: він уже не відповідає вибраній пісні. */
    clearSelection() {
      if (selected === null) return;
      selected = null;
      render();
    },
  };
}
