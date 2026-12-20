// Схеми довідки. Кожна функція отримує { sound, a4 } і повертає елемент.
// Строї, розміри такту й межі кольорів беруться з даних застосунку, тож схеми з ним не розходяться.

import { CHORDS, parseFrets } from '../chords/chords.js';
import { DEVIATION, HELP, TUNING, VISUAL } from '../config.js';
import { METERS } from '../metronome/meters.js';
import { noteFrequency } from '../tuner/notes.js';
import { INSTRUMENTS } from '../tuner/tunings.js';
import { createFretboard } from '../ui/fretboard.js';
import { createStringBoard } from '../ui/string-board.js';
import { svg } from '../ui/svg.js';

const EXAMPLE_CHORDS = ['C', 'Am']; // мажорний і мінорний; решта — для вкладки «Акорди»
const EXAMPLE_CENTS = 12; // відхилення на мініатюрах візуалізацій

// Жовтий переходить у червоний посередині між двома останніми точками DEVIATION.
const NEAR_CENTS = (DEVIATION.at(-2).cents + DEVIATION.at(-1).cents) / 2;

function create(tag, className, ...children) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children);
  return element;
}

function text(x, y, content, className = '') {
  return svg('text', { x, y, class: `d-text ${className}` }, content);
}

function drawing(width, height, label, ...children) {
  return svg('svg', { viewBox: `0 0 ${width} ${height}`, class: 'drawing', role: 'img', 'aria-label': label,
    style: `max-width: ${Math.round(width * 1.3)}px` }, ...children);
}

const path = (d, className) => svg('path', { d, class: className });
const circle = (cx, cy, r, className) => svg('circle', { cx, cy, r, class: className });
const rect = (x, y, width, height, rx, className) => svg('rect', { x, y, width, height, rx, class: className });

/** Малюнки з підписами поруч: [[малюнок, підпис], …]. */
function createGallery(items, className = '') {
  return create('div', `help-gallery ${className}`, ...items.map(([picture, caption]) => (
    create('figure', '', picture, create('figcaption', '', caption))
  )));
}

// ——— Гриф ———

const findInstrument = (id) => INSTRUMENTS.find((item) => item.id === id);

// Що нижча нота, то товща струна: E2 — 6 px, A4 — близько 2. Найнижчі мають обмотку.
const toThickness = (note) => Math.max(2, 6 - 1.7 * Math.log2(noteFrequency(note, 440) / 82));
const isWound = (note) => noteFrequency(note, 440) < 180;

function createStrings(instrument, notes, { sound, a4 }, options) {
  const standard = instrument.tunings[0].notes;
  return createStringBoard({
    strings: notes.map((note, i) => ({
      note, name: `Струна ${notes.length - i}, ${note}`, isAccent: note !== standard[i],
      thickness: toThickness(note), isWound: isWound(note),
    })),
    onStringTap: (index) => sound.playNotes([noteFrequency(notes[index], a4)], instrument.timbre),
    ...options,
  });
}

function openStrings(id) {
  return (context) => {
    const instrument = findInstrument(id);
    return createStrings(instrument, instrument.tunings[0].notes, context,
      { rowHeight: 44, label: `Струни: ${instrument.name}` });
  };
}

function tunings(context) {
  return create('div', 'help-tunings', ...INSTRUMENTS.flatMap((instrument) => [
    create('h2', '', instrument.name),
    ...instrument.tunings.map(({ name, notes }) => create('figure', '',
      create('figcaption', '', name),
      createStrings(instrument, notes, context, { rowHeight: 34, label: name }))),
  ]));
}

function chords(id) {
  return ({ sound, a4 }) => {
    const { timbre, tunings: [{ notes }] } = findInstrument(id);
    const examples = CHORDS[id].filter(({ name }) => EXAMPLE_CHORDS.includes(name));
    return create('div', 'help-chords', ...examples.map(({ name, frets, fingers }) => {
      const positions = parseFrets(frets);
      const board = createFretboard({
        strings: positions.map((fret, i) => ({ fret, finger: parseFrets(fingers)[i] })),
        label: `Аплікатура ${frets}`,
      });
      const played = positions.flatMap((fret, i) => (fret === 'x' ? [] : [i]));
      const button = create('button', 'help-chord', create('strong', '', name), board.element);
      button.type = 'button';
      button.setAttribute('aria-label', `Акорд ${name}, аплікатура ${[...frets].join(' ')}. Послухати`);
      button.addEventListener('click', () => sound.playNotes(
        played.map((i) => noteFrequency(notes[i], a4) * 2 ** (positions[i] / 12)),
        timbre, (order) => board.vibrate(played[order]),
      ));
      return button;
    }));
  };
}

// ——— Ноти й центи ———

function octaves() {
  const names = ['C2', 'C3', 'C4', 'C5'];
  const step = 86;
  const toX = (semitones) => 34 + semitones * step / 12;
  const arcs = names.slice(1).flatMap((name, i) => {
    const left = toX(i * 12);
    return [
      path(`M${left} 78C${left + 12} 46 ${left + step - 12} 46 ${left + step} 78`, 'd-line d-accent'),
      text(left + step / 2, 44, '×2', 'd-strong'),
    ];
  });
  const a4 = toX(33); // A4 на 33 півтони вища за C2
  return drawing(328, 168, 'Октави: від C2 до C5 частота щоразу подвоюється. A4 — 440 герців.',
    ...arcs,
    path(`M14 84H314`, 'd-line'),
    ...names.flatMap((name, i) => [
      circle(toX(i * 12), 84, 6, 'd-dot'),
      text(toX(i * 12), 108, name, 'd-strong'),
      // Підпис C5 трохи праворуч, щоб не торкався лінії A4.
      text(toX(i * 12) + (i === 3 ? 10 : 0), 128, `${Math.round(noteFrequency(name, 440))} Гц`, 'd-dim'),
    ]),
    circle(a4, 84, 7, 'd-dot d-accent'),
    path(`M${a4} 92V136`, 'd-line d-accent'),
    text(a4, 152, 'A4 = 440 Гц', 'd-strong d-accent'));
}

function semitone() {
  const toX = (cents) => 34 + cents * 2.6;
  return drawing(328, 84, 'Півтон від A до A♯ — 100 центів',
    ...Array.from({ length: 11 }, (_, i) => path(`M${toX(i * 10)} ${i % 10 ? 36 : 28}V52`, 'd-line')),
    path(`M${toX(0)} 44H${toX(100)}`, 'd-line'),
    text(toX(50), 16, 'півтон = 100 центів', 'd-strong'),
    text(toX(0), 72, 'A', 'd-strong'), text(toX(100), 72, 'A♯', 'd-strong'));
}

function cents() {
  const { rangeCents } = VISUAL;
  const near = NEAR_CENTS;
  const inTune = TUNING.inTuneCents;
  const toX = (value) => 164 + value * 2.8;
  const zone = (from, to, className) => rect(toX(from), 36, toX(to) - toX(from), 26, 0, className);
  const sign = (value) => (value > 0 ? `+${value}` : String(value).replace('-', '−'));
  return drawing(328, 92, `Шкала: до ${inTune} центів — зелена зона, до ${near} — жовта, далі — червона`,
    zone(-rangeCents, -near, 'd-off'), zone(-near, -inTune, 'd-near'), zone(-inTune, inTune, 'd-in-tune'),
    zone(inTune, near, 'd-near'), zone(near, rangeCents, 'd-off'),
    path('M164 30V68', 'd-line d-text-color'),
    text(164, 16, '0', 'd-strong'),
    text(70, 16, 'занизько', 'd-dim'), text(258, 16, 'зависоко', 'd-dim'),
    ...[-rangeCents, -near, -inTune, inTune, near, rangeCents].map((value) => text(toX(value), 80, sign(value))));
}

// ——— Візуалізації ———

// Мініатюри 100 × 100. Колір — за тими самими межами, що й у тюнері.
function colorOf(value) {
  if (Math.abs(value) <= TUNING.inTuneCents) return 'd-in-tune';
  return Math.abs(value) <= NEAR_CENTS ? 'd-near' : 'd-off';
}

const VIEWS = {
  wave(value) {
    const x = 50 + value * 0.8;
    return [
      rect(44, 8, 12, 84, 2, 'd-zone'),
      path('M18 8V92 M34 8V92 M66 8V92 M82 8V92', 'd-line d-faint'),
      path('M50 8V92', 'd-line d-dashed'),
      path(`M28 8C34 24 ${x + 14} 34 ${x + 8} 50S${x} 66 ${x} 76`, `d-curve ${colorOf(value)}`),
      circle(x, 76, 4, colorOf(value)),
    ];
  },
  needle(value) {
    const angle = (degrees) => [50 + 46 * Math.sin(degrees * Math.PI / 180), 76 - 46 * Math.cos(degrees * Math.PI / 180)];
    const at = (degrees) => angle(degrees).map((number) => number.toFixed(1)).join(' ');
    return [
      path(`M50 76L${at(-6)}A46 46 0 0 1 ${at(6)}Z`, 'd-zone'),
      path(`M${at(-55)}A46 46 0 0 1 ${at(55)}`, 'd-line'),
      path(`M50 76L${at(value * 1.1)}`, `d-curve ${colorOf(value)}`),
      circle(50, 76, 4, colorOf(value)),
    ];
  },
  bar(value) {
    const x = 50 + value * 0.8;
    return [
      rect(46, 24, 8, 52, 2, 'd-zone'),
      path('M10 50H90 M10 40V60 M26 44V56 M42 44V56 M58 44V56 M74 44V56 M90 40V60', 'd-line'),
      rect(x - 1.5, 30, 3, 40, 1.5, 'd-fill'),
      circle(x, 30, 5, 'd-fill'),
    ];
  },
  minimal(value) {
    return [
      rect(0, 0, 100, 100, 12, `d-tint ${colorOf(value)}`),
      text(50, 46, 'A', 'd-huge'),
      text(50, 80, `+${value}`, 'd-strong'),
    ];
  },
};

const view = (id, name, value = EXAMPLE_CENTS) => drawing(100, 100, `${name}: +${value} центів`,
  rect(0, 0, 100, 100, 12, 'd-card'), ...VIEWS[id](value));

const centViews = () => createGallery([
  [view('wave', 'Хвиля'), 'Хвиля'], [view('needle', 'Стрілка'), 'Стрілка'], [view('bar', 'Шкала'), 'Шкала'],
]);

const views = () => createGallery([
  [view('wave', 'Хвиля'), 'Хвиля — видно, як нота наближалася до потрібної'],
  [view('needle', 'Стрілка'), 'Стрілка — як у класичного тюнера'],
  [view('bar', 'Шкала'), 'Шкала — повзунок на лінійці'],
  [view('minimal', 'Мінімал'), 'Мінімал — велика нота й колір, видно здалеку'],
], 'is-wide');

const howto = () => createGallery([
  [drawing(100, 100, 'Занизько', rect(0, 0, 100, 100, 12, 'd-card'), ...VIEWS.needle(-30)), 'Занизько — підтягни'],
  [drawing(100, 100, 'Точно', rect(0, 0, 100, 100, 12, 'd-card'), ...VIEWS.needle(0)), 'Точно — тримай до «Готово»'],
  [drawing(100, 100, 'Зависоко', rect(0, 0, 100, 100, 12, 'd-card'), ...VIEWS.needle(30)), 'Зависоко — послаб'],
]);

// ——— Екрани застосунку ———

// Мініатюра телефона 100 × 180. activeTab — 0…2; content — малюнок на екрані.
function phone(label, activeTab, ...content) {
  const toX = (index) => 20 + index * 30;
  return drawing(100, 180, label,
    rect(1, 1, 98, 178, 14, 'd-card d-outline'),
    ...content,
    path('M2 152H98V166A13 13 0 0 1 85 178H15A13 13 0 0 1 2 166Z', 'd-bar'),
    rect(toX(activeTab) - 11, 158, 22, 13, 6.5, 'd-pill'),
    ...[0, 1, 2].map((index) => circle(toX(index), 164.5, 3.5, index === activeTab ? 'd-accent-fill' : 'd-dim-fill')));
}

const pickShape = (x, y, className) => path(
  `M${x} ${y + 15}c-4 0-13-15-13-21 0-4 6-6 13-6s13 2 13 6c0 6-9 21-13 21z`, className);

// Кнопки струн унизу екрана; active — номер підсвіченої.
const stringButtons = (active) => [0, 1, 2, 3, 4, 5].map((index) => (
  rect(8 + index * 14.3, 122, 12, 20, 4, index === active ? 'd-fill' : 'd-button')));

const touch = (x, y) => [circle(x, y, 11, 'd-touch'), circle(x, y, 5, 'd-accent-fill')];

const tabs = () => createGallery([
  [phone('Вкладка «Строї»', 0,
    ...[24, 42, 60, 92, 110].map((y, i) => rect(10, y, 80, 14, 5, i === 0 ? 'd-selected' : 'd-button'))), 'Строї'],
  [phone('Вкладка «Тюнер»', 1, pickShape(50, 48, 'd-line d-accent'),
    path('M50 72V114', 'd-line d-dashed'), ...stringButtons(-1)), 'Тюнер'],
  [phone('Вкладка «Метроном»', 2,
    ...[0, 1, 2, 3].map((index) => circle(29 + index * 14, 24, 4, index ? 'd-dim-fill' : 'd-first')),
    text(50, 56, '100', 'd-huge'), path('M14 84H86', 'd-line'), circle(40, 84, 5, 'd-accent-fill'),
    rect(10, 104, 80, 26, 8, 'd-accent-fill')), 'Метроном'],
]);

const modes = () => createGallery([
  [phone('Режим «Авто»', 1, rect(10, 12, 26, 13, 6.5, 'd-fill'), rect(38, 12, 34, 13, 6.5, 'd-button'),
    text(50, 62, 'D', 'd-huge d-in-tune'), path('M18 98q8-10 16 0t16 0 16 0 16 0', 'd-line d-accent'),
    ...stringButtons(2)), 'Авто: граєш — струна підсвічується сама'],
  [phone('Режим «Вручну»', 1, rect(10, 12, 26, 13, 6.5, 'd-button'), rect(38, 12, 34, 13, 6.5, 'd-fill'),
    text(50, 62, 'D', 'd-huge d-in-tune'), ...stringButtons(2), ...touch(42.6, 132)), 'Вручну: струну вибираєш дотиком'],
], 'is-pair');

const tone = () => drawing(220, 110, 'Дотик до кнопки струни грає її ноту',
  rect(30, 25, 56, 64, 12, 'd-fill'), text(58, 52, 'A2', 'd-strong d-inverse'), text(58, 74, '5', 'd-inverse'),
  ...touch(74, 78),
  path('M106 41a22 22 0 0 1 0 32 M122 31a36 36 0 0 1 0 52 M138 21a50 50 0 0 1 0 72', 'd-line d-accent'),
  text(186, 57, '110 Гц', 'd-strong'));

const calibration = () => drawing(300, 92, 'П\'ять зіграних нот дають нове значення A4',
  ...[0, 1, 2, 3, 4].map((index) => circle(26 + index * 24, 32, 8, 'd-accent-fill')),
  text(74, 64, '5 нот піаніно', 'd-dim'),
  path('M146 32H178 M170 24l8 8-8 8', 'd-line d-accent'),
  text(238, 32, 'A4 = 437 Гц', 'd-strong d-accent'), text(238, 64, 'замість 440', 'd-dim'));

const tap = () => drawing(328, 96, 'Рівні дотики дають 100 ударів за хвилину; ÷2 — 50, ×2 — 200',
  path('M16 30H196', 'd-line d-faint'),
  ...[0, 1, 2, 3, 4].map((index) => circle(24 + index * 40, 30, 9, 'd-accent-fill')),
  text(104, 66, 'тук · тук · тук · тук', 'd-dim'),
  path('M206 30H230 M223 23l7 7-7 7', 'd-line d-accent'),
  text(276, 30, '100 BPM', 'd-strong d-accent'), text(276, 66, '÷2 = 50', 'd-dim'), text(276, 86, '×2 = 200', 'd-dim'));

// ——— Ритм ———

function rhythm({ sound }) {
  return create('div', 'help-rhythm', ...METERS.map(({ id, beats }) => {
    const dots = Array.from({ length: beats }, () => create('span', 'beat'));
    const button = create('button', 'help-listen', 'Послухати');
    button.type = 'button';
    button.setAttribute('aria-label', `Послухати розмір ${id}`);
    let isPlaying = false;
    const light = (active) => dots.forEach((dot, i) => dot.classList.toggle('is-active', i === active));
    button.addEventListener('click', () => {
      if (isPlaying) {
        sound.stop();
        return;
      }
      sound.playRhythm({
        bpm: HELP.bpm,
        beats,
        onBeat: light,
        onEnd() {
          isPlaying = false;
          button.textContent = 'Послухати';
          light(-1);
        },
      });
      isPlaying = true;
      button.textContent = 'Зупинити';
    });
    return create('div', 'help-meter', create('strong', '', id), create('span', 'beats', ...dots), button);
  }));
}

export const DIAGRAMS = {
  guitar: openStrings('guitar'),
  ukulele: openStrings('ukulele'),
  octaves,
  semitone,
  cents,
  centViews,
  tunings,
  howto,
  guitarChords: chords('guitar'),
  ukuleleChords: chords('ukulele'),
  rhythm,
  tabs,
  modes,
  views,
  tone,
  calibration,
  tap,
};
