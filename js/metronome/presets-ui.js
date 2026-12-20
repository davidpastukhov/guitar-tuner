// Список пісень. Порядок задає користувач: довге натискання — і рядок можна перетягнути.
// Будь-яку пісню можна змінити, власну — видалити, вбудованій — повернути початкові значення.

import { setUpDragSort } from '../ui/drag-sort.js';
import { createPresetEditor } from './preset-editor.js';
import {
  createPresetId, loadCustomPresets, loadPresetEdits, loadPresetOrder, orderPresets,
  saveCustomPresets, savePresetEdits, savePresetOrder,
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
  let order = loadPresetOrder([...custom, ...PRESETS]); // масив id
  let selected = null; // id вибраної пісні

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

  function setOrder(ids) {
    if (!checkSaved(savePresetOrder(ids))) return false;
    order = ids;
    return true;
  }

  // Змінили вибрану пісню: нові темп і розмір діють відразу.
  function finishChange(preset) {
    if (selected === preset.id) onSelect(preset);
    render();
    return true;
  }

  function deleteCustom({ id, title: name }) {
    if (!confirm(`Видалити «${name}»?`)) return false;
    if (!setCustom(custom.filter((other) => other.id !== id))) return false;
    setOrder(order.filter((other) => other !== id));
    render();
    return true;
  }

  function editCustom(preset) {
    const { id } = preset;
    editor.open(preset, {
      onSave(values) {
        const changed = { ...values, id };
        return setCustom(custom.map((other) => (other.id === id ? changed : other)))
          && finishChange(changed);
      },
      extraAction: { label: 'Видалити', run: () => deleteCustom(preset) },
    });
  }

  function editBuiltIn(original) {
    const { id } = original;
    editor.open({ ...original, ...edits[id] }, {
      onSave: (values) => setEdits({ ...edits, [id]: values }) && finishChange({ ...values, id }),
      extraAction: edits[id] ? {
        label: 'Повернути початкові',
        run() {
          const { [id]: removed, ...rest } = edits;
          return setEdits(rest) && finishChange(original);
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

  function createIconButton(icon, size, label, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'icon-button';
    button.innerHTML = `<svg width="${size}" height="${size}" aria-hidden="true"><use href="#${icon}"/></svg>`;
    button.setAttribute('aria-label', label);
    button.addEventListener('click', onClick);
    return button;
  }

  function createItem(preset, onEdit) {
    const { id } = preset;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'preset';
    button.dataset.swipe = '';
    button.setAttribute('aria-pressed', String(id === selected));
    const name = createText('preset-name', preset.title);
    if (preset.artist) name.append(createText('preset-artist', preset.artist));
    button.append(name, createText('preset-tempo', `${preset.bpm} · ${preset.meterId}`));
    button.addEventListener('click', () => {
      onSelect(preset);
      selected = id;
      render();
    });

    const item = document.createElement('li');
    item.append(button, createIconButton('pencil', 22, `Змінити «${preset.title}»`, onEdit));
    return item;
  }

  // Усі пісні в порядку користувача, вбудовані — з його правками.
  const getPresets = () => orderPresets(order, [
    ...custom, ...PRESETS.map((original) => ({ ...original, ...edits[original.id] })),
  ]);

  function render() {
    list.replaceChildren(...getPresets().map((preset) => {
      const original = PRESETS.find(({ id }) => id === preset.id);
      return createItem(preset, () => (original ? editBuiltIn(original) : editCustom(preset)));
    }));
  }

  setUpDragSort({
    list,
    scroller: document.querySelector('main'),
    handle: '.preset',
    onMove(from, to) {
      const ids = getPresets().map(({ id }) => id);
      ids.splice(to, 0, ...ids.splice(from, 1));
      setOrder(ids);
      render();
    },
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = title.value.trim();
    if (!name) return;
    const preset = { id: createPresetId(), title: name, artist: artist.value.trim(), ...getTempo() };
    // Спершу порядок: він має містити всі пісні, зокрема ті, що стояли в кінці без місця.
    const ids = [...getPresets().map(({ id }) => id), preset.id];
    if (!setCustom([...custom, preset])) return;
    setOrder(ids);
    onSelect(preset);
    selected = preset.id;
    title.value = artist.value = '';
    document.activeElement?.blur(); // ховає клавіатуру
    render();
    list.lastElementChild.scrollIntoView({ block: 'center' }); // нова пісня — у кінці
  });

  render();

  return {
    /** id вибраної пісні або null. */
    getSelection: () => selected,

    /** null — темп або розмір змінили вручну, і вони вже не відповідають вибраній пісні. */
    setSelection(id) {
      if (selected === id) return;
      selected = id;
      render();
    },
  };
}
