// Спільний для сторінок тестів вивід результатів.

let passed = 0;
let count = 0;

export function report(name, ok, detail) {
  count++;
  if (ok) passed++;
  const row = document.getElementById('results').insertRow();
  row.insertCell().textContent = name;
  row.insertCell().textContent = detail;
  const mark = row.insertCell();
  mark.textContent = ok ? 'OK' : 'ПОМИЛКА';
  mark.className = ok ? 'ok' : 'fail';
}

export function showSummary() {
  const summary = document.getElementById('summary');
  summary.textContent = `Пройдено ${passed} з ${count}`;
  summary.className = passed === count ? 'ok' : 'fail';
}
