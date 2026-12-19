// Список пісень: вбудовані пресети та власні, які можна додавати й видаляти.

import { loadCustomPresets, saveCustomPresets } from './custom-presets.js';
import { PRESETS } from './presets.js';

/** getTempo() — поточні { bpm, meterId }; onSelect(preset) — вибрано пісню. */
export function createPresetsUi({ getTempo, onSelect, onError }) {
  const list = document.getElementById('preset-list');
  const form = document.getElementById('preset-form');
  const title = document.getElementById('preset-title');

  let custom = loadCustomPresets();
  let selected = null;

  function save(presets) {
    if (!saveCustomPresets(presets)) {
      onError('Не вдалося зберегти пісні');
      return false;
    }
    custom = presets;
    return true;
  }

  function createText(className, text) {
    const element = document.createElement('span');
    element.className = className;
    element.textContent = text;
    return element;
  }

  function createItem(preset, isCustom) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'preset';
    button.setAttribute('aria-pressed', String(preset === selected));
    const name = createText('preset-name', preset.title);
    if (preset.artist) name.append(createText('preset-artist', preset.artist));
    button.append(name, createText('preset-tempo', `${preset.bpm} · ${preset.meterId}`));
    button.addEventListener('click', () => {
      onSelect(preset);
      selected = preset;
      render();
    });

    const item = document.createElement('li');
    item.append(button);
    if (isCustom) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'icon-button';
      remove.textContent = '✕';
      remove.setAttribute('aria-label', `Видалити «${preset.title}»`);
      remove.addEventListener('click', () => {
        if (!confirm(`Видалити «${preset.title}»?`)) return;
        if (save(custom.filter((other) => other !== preset))) render();
      });
      item.append(remove);
    }
    return item;
  }

  function render() {
    list.replaceChildren(
      ...custom.map((preset) => createItem(preset, true)),
      ...PRESETS.map((preset) => createItem(preset, false)),
    );
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = title.value.trim();
    if (!name) return;
    const preset = { title: name, ...getTempo() };
    if (!save([preset, ...custom])) return;
    selected = preset;
    title.value = '';
    title.blur(); // ховає клавіатуру
    render();
  });

  render();

  return {
    /** Темп або розмір змінили вручну: він уже не відповідає вибраній пісні. */
    clearSelection() {
      if (!selected) return;
      selected = null;
      render();
    },
  };
}
