// Довідка: зміст-плитки й екран кожної теми. Завантажується при першому відкритті.

import { svg } from '../ui/svg.js';
import { DIAGRAMS } from './diagrams.js';
import { createHelpSound } from './help-sound.js';
import { SECTIONS, TOPICS } from './topics.js';

const TITLE = 'Довідка';
const TOUCH_ICON = 'M9 12.5V5a2 2 0 0 1 4 0v6l4.6 1a2.4 2.4 0 0 1 1.9 2.7L18.6 21H10l-4.6-5.6a1.7 1.7 0 0 1 2.4-2.4L9 14 M5.5 7A5.6 5.6 0 0 1 16.5 7';

// Стилі потрібні лише тут, тому при запуску застосунку не вантажаться.
const styles = document.createElement('link');
styles.rel = 'stylesheet';
styles.href = new URL('../../css/help.css', import.meta.url);
const stylesReady = new Promise((resolve) => { styles.onload = styles.onerror = resolve; });
document.head.append(styles);

function create(tag, className, ...children) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children);
  return element;
}

function createButton(className, label, onClick, ...children) {
  const button = create('button', className, ...children);
  button.type = 'button';
  if (label) button.setAttribute('aria-label', label);
  button.addEventListener('click', onClick);
  return button;
}

function createIcon(path) {
  return svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'help-icon' }, svg('path', { d: path }));
}

let help = null; // створене вікно

/** settings — налаштування застосунку: A4 і гучність. onClose викликається, коли вікно закрито. */
export async function openHelp({ settings, onClose }) {
  await stylesReady;
  help ??= createHelp(settings);
  help.open(onClose);
}

function createHelp(settings) {
  const sound = createHelpSound(settings);
  const title = create('h1');
  title.tabIndex = -1;
  const body = create('div', 'help-body');
  const back = createButton('icon-button', 'До змісту', showContents, '←');
  const close = createButton('icon-button', 'Закрити довідку', () => dialog.close(), '✕');
  const header = create('header', 'top-bar');
  const dialog = create('dialog', 'settings help', header, body);
  dialog.setAttribute('aria-label', TITLE);
  document.body.append(dialog);

  let topic = null; // відкрита тема; null — зміст
  let contentsScroll = 0;

  function show(newTopic, text, ...content) {
    sound.stop();
    topic = newTopic;
    title.textContent = text;
    // Праворуч угорі, де зручно великому пальцю, — крок назад: із теми до змісту, зі змісту до налаштувань.
    header.replaceChildren(...(topic ? [close, title, back] : [create('span', 'help-spacer'), title, close]));
    body.replaceChildren(...content);
  }

  function showContents() {
    const previous = topic;
    show(null, TITLE, ...SECTIONS.map(({ id, title: name }) => create('section', '',
      create('h2', 'help-section', name),
      create('div', 'help-tiles', ...TOPICS.filter(({ section }) => section === id).map((item) => {
        const tile = createButton('help-tile', null, () => showTopic(item.id), createIcon(item.icon), item.title);
        tile.dataset.topic = item.id;
        return tile;
      })))));
    dialog.scrollTop = contentsScroll;
    // Повертаємося до тієї плитки, з якої вийшли.
    if (previous) body.querySelector(`[data-topic="${previous.id}"]`).focus({ preventScroll: true });
  }

  function showTopic(id) {
    if (!topic) contentsScroll = dialog.scrollTop;
    const index = TOPICS.findIndex((item) => item.id === id);
    const item = TOPICS[index];
    const context = { sound, a4: settings.a4 };
    show(item, item.title, ...item.blocks.map((block) => createBlock(block, context)), createPager(index));
    dialog.scrollTop = 0;
    title.focus({ preventScroll: true });
  }

  // Текст: **виділене** і [посилання](id теми). Блоки описано в topics.js.
  function createBlock(block, context) {
    if (typeof block === 'string') return create('p', '', ...parse(block));
    if (block.title) return create('h2', '', block.title);
    if (block.hint) return create('p', 'help-hint', createIcon(TOUCH_ICON), block.hint);
    if (block.soon) return createSoon(block.soon);
    if (block.list) return createList('ul', block.list);
    if (block.steps) return createList('ol', block.steps);
    return create('div', 'help-diagram', DIAGRAMS[block.diagram](context));
  }

  // Розділу ще немає: посилання видно, але воно не діє.
  function createSoon(text) {
    const link = create('span', 'help-soon-link', text);
    link.setAttribute('role', 'link');
    link.setAttribute('aria-disabled', 'true');
    return create('p', 'help-soon', link, create('span', 'help-soon-badge', 'скоро'));
  }

  const createList = (tag, items) => create(tag, '', ...items.map((text) => create('li', '', ...parse(text))));

  function parse(text) {
    return text.split(/(\*\*.+?\*\*|\[.+?\]\(.+?\))/).filter(Boolean).map((part) => {
      const [, strong] = /^\*\*(.+)\*\*$/.exec(part) ?? [];
      if (strong) return create('strong', '', strong);
      const [, label, id] = /^\[(.+)\]\((.+)\)$/.exec(part) ?? [];
      return id ? createButton('help-link', null, () => showTopic(id), label) : part;
    });
  }

  function createPager(index) {
    const pager = create('nav', 'help-pager');
    pager.setAttribute('aria-label', 'Сусідні теми');
    for (const [step, caption] of [[-1, '← Попередня тема'], [1, 'Наступна тема →']]) {
      const next = TOPICS[index + step];
      pager.append(next
        ? createButton('', null, () => showTopic(next.id), create('span', 'help-pager-caption', caption), next.title)
        : create('span'));
    }
    return pager;
  }

  // Жест «Назад» і Esc: із теми — до змісту, зі змісту — закрити. Якщо дотиків ще не було,
  // браузер може закрити вікно одразу.
  dialog.addEventListener('cancel', (event) => {
    if (!topic) return;
    event.preventDefault();
    showContents();
  });

  return {
    open(onClose) {
      dialog.onclose = () => {
        sound.stop();
        onClose();
      };
      contentsScroll = 0;
      topic = null;
      dialog.showModal();
      showContents();
      title.focus({ preventScroll: true });
    },
  };
}
