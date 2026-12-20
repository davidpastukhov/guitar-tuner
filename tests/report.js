// Спільний для сторінок тестів вивід результатів.
// Якщо сторінку відкрито з ?report (так її відкриває tools/run-tests.ps1), наприкінці результати
// надсилаються на локальний сервер: POST ../__report.

const rows = [];
const isReported = new URLSearchParams(location.search).has('report');
let isSent = false;

export function report(name, ok, detail) {
  rows.push({ name, ok: Boolean(ok), detail: String(detail ?? '') });
  const row = document.getElementById('results').insertRow();
  row.insertCell().textContent = name;
  row.insertCell().textContent = detail;
  const mark = row.insertCell();
  mark.textContent = ok ? 'OK' : 'ПОМИЛКА';
  mark.className = ok ? 'ok' : 'fail';
}

/** extra — що ще передати в командний рядок: { markdown, data }. */
export function showSummary(extra = {}) {
  const passed = rows.filter(({ ok }) => ok).length;
  const summary = document.getElementById('summary');
  summary.textContent = `Пройдено ${passed} з ${rows.length}`;
  summary.className = passed === rows.length ? 'ok' : 'fail';
  return send({ passed, count: rows.length, ...extra });
}

const escape = (text) => text.replaceAll('|', '\\|').replaceAll('\n', ' ');

function toMarkdown({ passed, count, markdown, error }) {
  const lines = [`# ${document.title}`, '', `Пройдено ${passed} з ${count}`, ''];
  if (error) lines.push(`**Помилка сторінки:** ${escape(error)}`, '');
  const failed = rows.filter(({ ok }) => !ok);
  if (failed.length) {
    lines.push('| Не пройдено | Результат |', '|---|---|', ...failed.map((row) => `| ${escape(row.name)} | ${escape(row.detail)} |`), '');
  }
  if (markdown) lines.push(markdown, '');
  lines.push('<details><summary>Усі тести</summary>', '', '| Тест | Результат | |', '|---|---|---|',
    ...rows.map((row) => `| ${escape(row.name)} | ${escape(row.detail)} | ${row.ok ? 'OK' : 'ПОМИЛКА'} |`), '', '</details>');
  return lines.join('\n');
}

async function send(result) {
  if (!isReported || isSent) return;
  isSent = true;
  const body = { page: location.pathname.split('/').pop(), ...result, rows };
  body.markdown = toMarkdown(body);
  await fetch(new URL('../__report', import.meta.url), { method: 'POST', body: JSON.stringify(body) }).catch(() => {});
}

// Сторінка впала: командний рядок має дізнатися про це одразу, а не чекати до кінця часу.
if (isReported) {
  const fail = (error) => send({ passed: rows.filter(({ ok }) => ok).length, count: rows.length + 1, error: String(error?.stack ?? error) });
  addEventListener('error', (event) => fail(event.error ?? event.message));
  addEventListener('unhandledrejection', (event) => fail(event.reason));
}
