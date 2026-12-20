// Список пісень: спершу улюблені, далі решта. Будь-яку можна позначити зірочкою
// і змінити, власну — видалити, вбудованій — повернути початкові значення.

import { createPresetEditor } from './preset-editor.js';
import {
  createPresetId, loadCustomPresets, loadFavoritePresets, loadPresetEdits,
  saveCustomPresets, saveFavoritePresets, savePresetEdits,
} from './preset-storage.js';
import { PRESETS } from './presets.js';

/** getTempo() — поточні { bpm, meterId }; onSelect(preset) — вибрано пісню. */
export function createPresetsUi({ getTempo, onSelect, onError }) {
  const favoriteGroup = document.getElementById('preset-favorites');
  const favoriteList = document.getElementById('preset-favorite-list');
  const othersTitle = document.getElementById('preset-others-title');
  const list = document.getElementById('preset-list');
  const form = document.getElementById('preset-form');
  const title = document.getElementById('preset-title');
  const artist = document.getElementById('preset-artist');
  const editor = createPresetEditor();

  let custom = loadCustomPresets();
  let edits = loadPresetEdits();
  let favorites = loadFavoritePresets(); // масив id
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

  function setFavorites(ids) {
    if (!checkSaved(saveFavoritePresets(ids))) return false;
    favorites = ids;
    return true;
  }

  function toggleFavorite(id) {
    const ids = favorites.includes(id) ? favorites.filter((other) => other !== id) : [...favorites, id];
    if (!setFavorites(ids)) return;
    render();
    // Пісня перейшла в іншу групу: фокус іде за нею, а екран не гортається.
    document.getElementById(`star-${id}`).focus({ preventScroll: true });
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
    if (favorites.includes(id)) setFavorites(favorites.filter((other) => other !== id));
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

    const star = createIconButton('star', 24, `Улюблена: «${preset.title}»`, () => toggleFavorite(id));
    star.id = `star-${id}`;
    star.classList.add('star');
    star.setAttribute('aria-pressed', String(favorites.includes(id)));

    const item = document.createElement('li');
    item.append(button, star, createIconButton('pencil', 22, `Змінити «${preset.title}»`, onEdit));
    return item;
  }

  function render() {
    const favoriteItems = [];
    const otherItems = [];
    function add(preset, onEdit) {
      const items = favorites.includes(preset.id) ? favoriteItems : otherItems;
      items.push(createItem(preset, onEdit));
    }
    for (const preset of custom) add(preset, () => editCustom(preset));
    for (const original of PRESETS) {
      add({ ...original, ...edits[original.id] }, () => editBuiltIn(original));
    }
    favoriteList.replaceChildren(...favoriteItems);
    list.replaceChildren(...otherItems);
    favoriteGroup.hidden = favoriteItems.length === 0;
    othersTitle.hidden = favoriteItems.length === 0 || otherItems.length === 0;
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = title.value.trim();
    if (!name) return;
    const preset = { id: createPresetId(), title: name, artist: artist.value.trim(), ...getTempo() };
    if (!setCustom([preset, ...custom])) return;
    onSelect(preset);
    selected = preset.id;
    title.value = artist.value = '';
    document.activeElement?.blur(); // ховає клавіатуру
    render();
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
