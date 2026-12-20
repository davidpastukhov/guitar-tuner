// Вкладка «Строї»: картки інструментів. Завантажується при першому відкритті вкладки.

import { chooseTuning, currentTuning } from './tuning-choice.js';
import { INSTRUMENTS } from './tunings.js';

const STRING_WORDS = { one: 'струна', few: 'струни', many: 'струн', other: 'струни' };
const plural = new Intl.PluralRules('uk');

function createElement(tag, className, ...content) {
  const element = document.createElement(tag);
  element.className = className;
  element.append(...content);
  return element;
}

/** onSelect викликається після дотику до строю, коли settings уже змінено. */
export function createTuningsUi({ settings, onSelect }) {
  const list = document.getElementById('instrument-list');

  function createTuning(instrument, tuning) {
    const isActive = currentTuning(settings).tuning === tuning;
    const isRemembered = settings.tuningIds[instrument.id] === tuning.id;

    const name = createElement('span', 'tuning-name', tuning.name,
      createElement('span', 'option-notes', tuning.notes.join(' ')));
    const button = createElement('button', 'tuning', name);
    if (isRemembered) {
      const check = createElement('span', 'tuning-check', '✓');
      check.setAttribute('aria-hidden', 'true');
      button.append(check);
    }
    button.type = 'button';
    button.dataset.swipe = '';
    button.setAttribute('aria-pressed', String(isActive));
    button.addEventListener('click', () => {
      chooseTuning(settings, instrument.id, tuning.id);
      render();
      onSelect();
    });
    return button;
  }

  function createInstrument(instrument) {
    const { name, strings, tunings } = instrument;
    const count = createElement('span', 'instrument-strings', `${strings} ${STRING_WORDS[plural.select(strings)]}`);
    const card = createElement('section', 'instrument',
      createElement('h2', 'instrument-name', name, count),
      ...tunings.map((tuning) => createTuning(instrument, tuning)));
    card.setAttribute('aria-label', name);
    return card;
  }

  function render() {
    list.replaceChildren(...INSTRUMENTS.map(createInstrument));
  }

  render();
  return {};
}
