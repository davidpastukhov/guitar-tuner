// Яку ноту зіграно: від семплів мікрофона до висоти, яку можна показувати. Чиста логіка без DOM.
//
// Разом зі струною звучать інші відкриті, і YIN знаходить період, спільний для всіх: тиха E4 з
// відгуком A2 — це 110 Гц. Буває й навпаки: мікрофон телефона зрізає низькі частоти, тому майже
// вся енергія E2 — у третьому обертоні, тобто на частоті B3.
// Щоб розрізнити їх, порівнюємо обертони до удару й після нього: від удару гучнішає зіграна струна,
// а ті, що вже звучали, — ні.
// Коли стрій відомий (setStrings), шукаємо серед його струн: так видно й ту, якої YIN не чує.

import { ATTACK, HARMONICS, NOTE_SWITCH, PITCH, SMOOTHING, STRING_MATCH } from '../config.js';
import { createAttackDetector } from './attack.js';
import { applyWindow, harmonicEnergies, multiplesShare } from './harmonics.js';
import { createNoteSwitch } from './note-switch.js';
import { centsBetween, nearestIndex } from './notes.js';
import { createMedianFilter, detectPitch, rms } from './pitch.js';
import { findPeaks, getSpectrum } from './spectrum.js';
import { countOvertones, fitPitch, matchString, totalLevel } from './string-match.js';

const sum = (values) => values.reduce((total, value) => total + value, 0);

/** detect — заміна detectPitch, harmonics — параметрів HARMONICS: лише для тестів. */
export function createPitchTracker({ detect = detectPitch, harmonics = HARMONICS, match = STRING_MATCH } = {}) {
  const attack = createAttackDetector({ ...ATTACK, minLevel: PITCH.minRms });
  const noteSwitch = createNoteSwitch(NOTE_SWITCH);
  const median = createMedianFilter(SMOOTHING.medianSize);
  let strings = null; // частоти струн строю, Гц, або null
  let recent = []; // звук після того, як установився тон: { sound, spectrum, level, time, measured }
  let before = null; // такий самий запис перед останнім ударом
  let lastPitchTime = -Infinity;
  let levels = []; // гучність за останні fadeMs: { level, time }
  let strikePeak = 0; // найгучніше від останнього удару
  let wasSettling = false;
  let hasFaded = false; // перед останнім ударом звук стих до частки tailDeepRatio від найгучнішого
  let isKept = false; // поточну ноту після останнього удару вже показано
  let tailLevels = []; // гучність за останні tailMs: { level, time }
  let shownFrequency = null; // остання висота з медіани
  let inMedian = 0; // скільки вимірів у медіані
  let fresh = []; // ті з них, що після останнього удару, Гц
  let freshFrom = null; // attack.settledAt удару, від якого їх рахуємо

  /** Що додалося до звуку old: енергії обертонів frequency і їхня частка відносно old. */
  function compare(sound, old, sampleRate, frequency) {
    const now = harmonicEnergies(sound, sampleRate, frequency, harmonics.maxHz);
    if (!old) return { gained: now, growth: Infinity };
    const past = harmonicEnergies(old, sampleRate, frequency, harmonics.maxHz);
    const gained = now.map((energy, i) => Math.max(0, energy - past[i]));
    return { gained, growth: sum(gained) / sum(past) };
  }

  /** Висота струни, по якій ударили: measured, у кілька разів вища або нижча. null — не видно. */
  function findStruck(sound, sampleRate, measured) {
    const old = before?.sound;
    const { gained, growth } = compare(sound, old, sampleRate, measured);
    if (growth < harmonics.minGrowth) return null;
    // Нижча: у нових обертонах є й не кратні k, надто серед високих.
    let lowest = { all: harmonics.maxLowerShare, k: 1 };
    for (let k = 2; k <= harmonics.maxLowerRatio && measured / k >= PITCH.minFrequency; k++) {
      const { all, above } = multiplesShare(compare(sound, old, sampleRate, measured / k).gained, k);
      if (all < lowest.all && above < harmonics.aboveShare) lowest = { all, k };
    }
    if (lowest.k > 1) return measured / lowest.k;
    // Вища: майже всі нові обертони кратні k.
    for (let k = harmonics.maxHigherRatio; k > 1; k--) {
      const { all, above } = multiplesShare(gained, k);
      const minShare = k % 2 === 0 ? harmonics.minOctaveShare : harmonics.minHigherShare;
      if (measured * k <= PITCH.maxFrequency && all >= minShare && above >= harmonics.aboveShare) return measured * k;
    }
    return measured;
  }

  /** Висота, у кілька разів вища або нижча за current, — це та сама нота з відгуком. */
  function matchTo(current, measured) {
    if (!current || !measured) return measured;
    const ratio = current > measured ? Math.round(current / measured) : 1 / Math.round(measured / current);
    const matched = measured * ratio;
    return Math.abs(centsBetween(matched, current)) <= NOTE_SWITCH.jumpCents ? matched : measured;
  }

  /** У скільки разів (2…maxOvertone) frequency вища за current, якщо вона — його обертон; інакше 1. */
  function overtoneOf(current, frequency) {
    if (!current || !frequency) return 1;
    const k = Math.round(frequency / current);
    const isMultiple = k > 1 && k <= NOTE_SWITCH.maxOvertone
      && Math.abs(centsBetween(frequency / k, current)) <= NOTE_SWITCH.jumpCents;
    return isMultiple ? k : 1;
  }

  /** Нота, яку видно в самому лише звуці вимірювання: { frequency, isStruck } або null. */
  function chooseMeasured(sound, sampleRate, measured, isConfirmed) {
    if (measured === null) return null;
    const struck = isConfirmed ? null : findStruck(sound, sampleRate, measured);
    return { frequency: struck ?? matchTo(noteSwitch.frequency, measured), isStruck: struck !== null };
  }

  /** Поточна нота, якщо її обертони ще чути, або null. */
  function follow(peaks) {
    const { frequency } = noteSwitch;
    const fit = frequency && fitPitch(peaks, frequency, match);
    // Випадкові вершини шуму теж збігаються з обертонами, надто з густими в низької струни.
    const byChance = 2 * match.toleranceHz / frequency;
    return fit && fit.share >= match.minFollowShare + byChance ? { frequency: fit.frequency, isStruck: false } : null;
  }

  /** Нота, коли стрій відомий: струна, чиї обертони з'явилися від удару. null — не чути. */
  function chooseString(spectrum, sound, sampleRate, measured, isConfirmed, time) {
    const byMeasure = chooseMeasured(sound, sampleRate, measured, isConfirmed);
    const all = findPeaks(spectrum, match);
    const isReviewed = !before || time - before.time >= match.reviewMs;
    if (isConfirmed && isReviewed) return follow(all) ?? byMeasure;
    const gained = before ? findPeaks(spectrum, { ...match, old: before.spectrum }) : all;
    const isNew = totalLevel(gained) >= match.minGain * totalLevel(all);
    if (!isNew) {
      const current = follow(all);
      if (current) return current;
    }
    const best = matchString(isNew ? gained : all, strings, byMeasure?.frequency ?? null, match);
    return best ? { frequency: best.frequency, isStruck: true } : byMeasure;
  }

  /** Чи додалося стільки нового, що це удар, хоч разом і не стало гучніше. */
  function hasNewNote(sound, spectrum, sampleRate, measured) {
    const [old] = recent;
    if (!old) return false;
    if (strings) {
      // Показану ноту тягнуть кілком: обертони з'їхали разом із висотою — це не удар.
      const now = isKept && measured ? matchTo(old.measured, measured) : null;
      const isShifted = now && old.measured && Math.abs(centsBetween(now, old.measured)) <= NOTE_SWITCH.jumpCents;
      const gained = findPeaks(spectrum, { ...match, old: old.spectrum, shift: isShifted ? now / old.measured : 1 });
      return totalLevel(gained) > match.struckGain * totalLevel(findPeaks(old.spectrum, match));
    }
    return measured !== null && compare(sound, old.sound, sampleRate, measured).growth > harmonics.struckGrowth;
  }

  /**
   * Чи схожа нова нота на стук, а не на струну: далеко від усіх струн строю, майже без обертонів і швидко
   * згасає. Так звучить резонанс корпусу. Перевіряємо, доки ноту після удару не підтверджено.
   */
  function isKnock(spectrum, frequency, level, time) {
    if (!strings || noteSwitch.isConfirmed(time)) return false;
    if (strings.some((target) => Math.abs(centsBetween(frequency, target)) <= match.rangeCents)) return false;
    const isFading = level < levels[0].level * match.fadeRatio || level < strikePeak * match.fadedShare;
    return isFading && countOvertones(findPeaks(spectrum, match), frequency, match) < match.minOvertones;
  }

  /**
   * Чи це відгук, а не щойно зіграна струна: «удар» помічено лише за новим у спектрі, а звук відтоді стих — струну
   * заглушили, і чути, як догукує інша (часто на обертоні заглушеної). Та сама струна відгуком не буває.
   */
  function isEcho(frequency, level) {
    if (!strings || attack.hasRisen || level >= SMOOTHING.tailDeepRatio * strikePeak) return false;
    const current = noteSwitch.frequency;
    return !current || nearestIndex(frequency, strings) !== nearestIndex(current, strings);
  }

  /** Новий вимір у медіані. Результат — медіана. */
  function measure(frequency) {
    inMedian = Math.min(SMOOTHING.medianSize, inMedian + 1);
    fresh = [...fresh, frequency].slice(-inMedian);
    return median.push(frequency);
  }

  function reset() {
    noteSwitch.reset();
    median.reset();
    shownFrequency = null;
    inMedian = 0;
    fresh = [];
    isKept = false;
    tailLevels = [];
    lastPitchTime = -Infinity;
  }

  return {
    /** Частоти струн строю, Гц, у будь-якому порядку. null — будь-яка нота: режим «Вручну», калібрування. */
    setStrings(frequencies) {
      strings = frequencies?.length ? frequencies : null;
      recent = [];
      before = null;
    },

    /**
     * Викликати щокадру. Результат: frequency — висота для показу або null, якщо показ не змінюється;
     * measured — висота без перевірок або null; isSettling — тон після удару ще не встановився;
     * isSilent — давно нічого не чути; level — гучність (RMS); growth — наскільки measured гучніша, ніж до
     * останнього удару (частка енергії): близько 0 — струна лише догукує, null — ще не відомо;
     * isNewNote — frequency належить іншій ноті, ніж попередня показана (а не тій самій, що лише змінює висоту).
     * Разом із frequency: isPluck — останній удар був щипком (гучність зросла); fresh — останні виміри після нього, Гц.
     */
    push(samples, sampleRate, time) {
      const measured = detect(samples, sampleRate, PITCH)?.frequency ?? null;
      const tail = samples.subarray(-Math.round(ATTACK.levelSeconds * sampleRate));
      const sound = applyWindow(tail);
      const spectrum = strings && getSpectrum(samples, sampleRate, match.maxHz);
      const level = rms(tail);
      tailLevels = tailLevels.filter((item) => time - item.time <= SMOOTHING.tailMs);
      tailLevels.push({ level, time });
      const isDeepFall = level < SMOOTHING.tailDeepRatio * Math.max(...tailLevels.map((item) => item.level));

      recent = recent.filter((item) => time - item.time <= ATTACK.lookbackMs);
      const isAudible = measured !== null || level >= PITCH.minRms;
      const isStruck = isAudible && hasNewNote(sound, spectrum, sampleRate, measured);
      const isSettling = attack.push(level, time, isStruck);
      levels = levels.filter((item) => time - item.time <= match.fadeMs);
      levels.push({ level, time });
      if (isSettling && !wasSettling) {
        hasFaded = Math.min(...tailLevels.map((item) => item.level)) < SMOOTHING.tailDeepRatio * strikePeak;
      }
      strikePeak = isSettling && !wasSettling ? level : Math.max(strikePeak, level);
      wasSettling = isSettling;
      if (isSettling) {
        // Ще не визначили ноту, а гучність знову стрибнула: це той самий удар, а не новий.
        const isSameStrike = strings && before && !noteSwitch.isConfirmed(time) && time - before.time < match.reviewMs;
        if (recent.length && !isSameStrike) before = recent.reduce((a, b) => (b.level < a.level ? b : a));
        recent = [];
        noteSwitch.strike(hasFaded && attack.hasRisen);
        isKept = false;
        if (attack.settledAt !== freshFrom) fresh = [];
        freshFrom = attack.settledAt;
      } else {
        recent.push({ sound, spectrum, level, time, measured });
      }

      const growth = measured === null || isSettling
        ? null : compare(sound, before?.sound, sampleRate, measured).growth;
      const result = { frequency: null, measured, isSettling, isSilent: false, level, growth, isNewNote: false };
      const isConfirmed = noteSwitch.isConfirmed(time);
      let note = null;
      if (!isSettling) {
        note = strings && isAudible
          ? chooseString(spectrum, sound, sampleRate, measured, isConfirmed, time)
          : chooseMeasured(sound, sampleRate, measured, isConfirmed);
      }
      if (note && isKnock(spectrum, note.frequency, level, time)) note = null;
      if (note === null && (measured === null || !isSettling)) {
        if (time - lastPitchTime <= SMOOTHING.holdMs) return result;
        reset();
        return { ...result, isSilent: true };
      }
      lastPitchTime = time;
      if (isSettling) {
        // Кінець очікування: ту саму ноту вже вимірюємо, щоб потім показати її одразу.
        const same = shownFrequency && matchTo(shownFrequency, measured);
        if (same && attack.settledAt - time <= ATTACK.measureMs
          && Math.abs(centsBetween(same, shownFrequency)) <= NOTE_SWITCH.jumpCents) measure(same);
        return result;
      }
      // Без нового удару (ноту вже показано після нього або гучність не зростала) висота, кратна поточній, — її обертон:
      // згасаючи, струна часом звучить гучніше на другому чи третьому обертоні, ніж на основному тоні.
      // Так вважаємо, лише коли YIN чує основний тон поточної ноти (або нижчий, кратний): у тихому шумі вершини випадкові.
      const current = noteSwitch.frequency;
      const k = overtoneOf(current, note.frequency);
      const isHeard = measured !== null && (Math.abs(centsBetween(measured, current)) <= NOTE_SWITCH.jumpCents || overtoneOf(measured, current) > 1);
      if (k > 1 && isHeard && (isConfirmed || isKept || !attack.hasRisen)) note = { frequency: note.frequency / k, isStruck: false };

      // Точна висота тієї самої ноти (YIN, з будь-якої октави): за нею видно, чи висота вже стійка.
      const exact = matchTo(note.frequency, measured);
      const isExact = exact && Math.abs(centsBetween(exact, note.frequency)) <= NOTE_SWITCH.jumpCents;
      const isStruckNote = note.isStruck && !isEcho(note.frequency, level);
      const state = noteSwitch.push(note.frequency, time, isStruckNote, isExact ? exact : null, shownFrequency);
      if (state === 'wait') return result;
      if (state === 'same') isKept = true;
      if (state === 'new') {
        median.reset(); // виміри попередньої ноти
        shownFrequency = null;
        inMedian = 0;
        fresh = [];
      }
      // Звук обривається (струну глушать): висота «злітає», і такі виміри зіпсували б медіану наступного щипка.
      if (!isDeepFall || shownFrequency === null) {
        const value = measure(note.frequency);
        // Після удару — лише коли нових вимірів більшість: інакше медіана ще каже про попередній щипок.
        if (fresh.length * 2 > inMedian) shownFrequency = value;
        else return result;
      }
      return { ...result, frequency: shownFrequency, isNewNote: state === 'new', isPluck: attack.hasRisen, fresh };
    },

    /** Забути поточну ноту. */
    reset,
  };
}
