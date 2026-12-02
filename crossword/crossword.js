const root = document.getElementById('crossword');
const $ = id => root.querySelector('#' + id);
const characterUrl = name => new URL('../assets/characters/' + name, import.meta.url);
const marks = ['①', '②', '③', '④'];
const storageKey = 'ar-quest:crossword:v1';
const rows = [];
let puzzle, keywordInput, result;

function normalize(value) {
  return value.normalize('NFKC').replace(/[ぁ-ゖ]/g, char =>
    String.fromCharCode(char.charCodeAt(0) + 0x60)
  ).replace(/\s/g, '');
}

function isKatakana(value) {
  return /^[ァ-ヺー]+$/u.test(value);
}

function loadSaved() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) ?? {};
  } catch {
    return {};
  }
}

function save() {
  const answers = Object.fromEntries(rows.map(({id, input}) => [id, input.value]));
  try {
    localStorage.setItem(storageKey, JSON.stringify({answers, keyword: keywordInput.value}));
  } catch {
    // The puzzle remains playable if storage is unavailable.
  }
}

function addName(label, teacher) {
  const readings = teacher.reading.split(' ');
  teacher.name.split(' ').forEach((part, index) => {
    if (index) label.append(' ');
    const ruby = document.createElement('ruby');
    const reading = document.createElement('rt');
    ruby.textContent = part;
    reading.textContent = readings[index];
    ruby.append(reading);
    label.append(ruby);
  });
}

function makeRow(clue, teacher, index, saved) {
  const card = document.createElement('div');
  card.className = 'clue';
  card.innerHTML = '<label><span class="number"></span><span class="name-label"></span></label><div class="cells" aria-hidden="true"></div><input type="text" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="next"><p class="clue-hint"></p>';
  const input = card.querySelector('input');
  input.id = 'answer-' + clue.id;
  input.maxLength = 32;
  input.placeholder = 'カタカナで' + clue.length + '文字';
  if (typeof saved === 'string') input.value = saved;
  const label = card.querySelector('label');
  label.htmlFor = input.id;
  card.querySelector('.number').textContent = '問題 ' + (index + 1);
  const name = card.querySelector('.name-label');
  addName(name, teacher);
  const suffix = document.createElement('small');
  suffix.textContent = ' 先生';
  name.append(suffix);
  const mark = marks[clue.order - 1];
  const cells = [];
  const grid = card.querySelector('.cells');
  for (let i = 0; i < clue.length; i++) {
    const cell = document.createElement('span');
    const char = document.createElement('span');
    cell.className = 'cell';
    char.className = 'character';
    if (i + 1 === clue.position) {
      cell.classList.add('marked');
      cell.dataset.mark = mark;
    }
    cell.append(char);
    grid.append(cell);
    cells.push(char);
  }
  grid.addEventListener('click', () => input.focus());
  const hint = card.querySelector('.clue-hint');
  hint.id = input.id + '-hint';
  hint.textContent = clue.length + '文字 · ' + clue.position + '文字目が' + mark;
  input.setAttribute('aria-describedby', hint.id);
  $('clues').append(card);
  const row = {...clue, input, cells, card};
  rows.push(row);
  input.addEventListener('input', event => { if (!event.isComposing) changed(); });
  input.addEventListener('compositionend', changed);
}

function updateRows() {
  let complete = 0;
  for (const row of rows) {
    const word = normalize(row.input.value);
    const letters = Array.from(word);
    row.cells.forEach((cell, i) => { cell.textContent = letters[i] ?? ''; });
    const done = letters.length === row.length && isKatakana(word);
    row.card.classList.toggle('done', done);
    if (done) complete++;
  }
  $('progress').textContent = complete + ' / ' + rows.length + ' 入力';
}

function showResult(message = '', solved = false) {
  result.textContent = message;
  $('keyword-section').classList.toggle('solved', solved);
  $('libel').src = characterUrl(solved ? 'libel-03.png' : 'libel-01.png');
}

function showMissionClear(keyword) {
  const dialog = $('mission-clear');
  const letters = dialog.querySelector('.clear-keyword');
  letters.setAttribute('aria-label', keyword);
  letters.replaceChildren(...Array.from(keyword, (letter, index) => {
    const tile = document.createElement('span');
    tile.className = 'clear-letter';
    tile.textContent = letter;
    tile.setAttribute('aria-hidden', 'true');
    tile.style.setProperty('--delay', (0.16 + index * 0.11) + 's');
    return tile;
  }));

  const confetti = dialog.querySelector('.clear-confetti');
  const colors = ['#ffd76f', '#91e8cc', '#ffac9f', '#c7acff', '#f7fff5'];
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    confetti.replaceChildren(...Array.from({length: 62}, (_, index) => {
      const piece = document.createElement('i');
      piece.style.setProperty('--left', ((index * 37) % 101) + '%');
      piece.style.setProperty('--size', (5 + index % 7) + 'px');
      piece.style.setProperty('--color', colors[index % colors.length]);
      piece.style.setProperty('--corner', index % 3 ? '2px' : '50%');
      piece.style.setProperty('--drift', ((index * 23) % 125 - 62) + 'px');
      piece.style.setProperty('--spin', (index % 2 ? 540 : -540) + 'deg');
      piece.style.setProperty('--delay', ((index * 13) % 20 / 20) + 's');
      piece.style.setProperty('--duration', (1.65 + (index % 11) * 0.12) + 's');
      return piece;
    }));
  }
  if (!dialog.open) dialog.showModal();
}

function changed() {
  updateRows();
  showResult();
  save();
}

function clearWorksheet() {
  if (!keywordInput) {
    try { localStorage.removeItem(storageKey); } catch {}
    return;
  }
  for (const {input} of rows) input.value = '';
  keywordInput.value = '';
  changed();
}

root.addEventListener('questreset', clearWorksheet);

function bindControls(form) {
  form.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
    const row = rows.findIndex(({input}) => input === event.target);
    if (row < 0) return;
    event.preventDefault();
    (rows[row + 1]?.input ?? keywordInput).focus();
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!puzzle) return;
    const incomplete = rows.find(({card}) => !card.classList.contains('done'));
    if (incomplete) {
      showResult('それぞれの答えを、マスの数に合わせて入れてね。');
      incomplete.input.focus();
      return;
    }
    const entered = normalize(keywordInput.value);
    if (entered.length !== rows.length || !isKatakana(entered)) {
      showResult('キーワードをカタカナで4文字入れてね。');
      keywordInput.focus();
      return;
    }
    const extracted = Array(rows.length);
    for (const {input, position, order} of rows) {
      extracted[order - 1] = Array.from(normalize(input.value))[position - 1];
    }
    if (entered === puzzle.keyword && entered === extracted.join('')) {
      showResult('正解！ ミッションクリア！', true);
      showMissionClear(entered);
    } else {
      showResult('あと少し！ 先生たちの答えと、①から④の順番を見直してみよう。');
    }
  });
  form.addEventListener('reset', event => {
    event.preventDefault();
    clearWorksheet();
    rows[0]?.input.focus();
  });
  const clearDialog = $('mission-clear');
  clearDialog.addEventListener('close', () => clearDialog.querySelector('.clear-confetti').replaceChildren());
  keywordInput.maxLength = 16;
  keywordInput.addEventListener('input', event => { if (!event.isComposing) changed(); });
  keywordInput.addEventListener('compositionend', changed);
}

async function readJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not load ' + url);
  return response.json();
}

async function initialize() {
  try {
    const [templateResponse, data, config] = await Promise.all([
      fetch(new URL('worksheet.html?v=mission-clear', import.meta.url)),
      readJson(new URL('puzzle.json', import.meta.url)),
      readJson(new URL('../config/quest.json', import.meta.url))
    ]);
    if (!templateResponse.ok) throw new Error('Could not load the worksheet');
    const template = document.createElement('template');
    template.innerHTML = await templateResponse.text();
    template.content.querySelectorAll('[data-character]').forEach(img => {
      img.src = characterUrl(img.dataset.character);
    });
    if (document.body.classList.contains('crossword')) {
      const sectionTitle = template.content.querySelector('#crossword-title');
      const pageTitle = document.createElement('h1');
      pageTitle.id = sectionTitle.id;
      pageTitle.textContent = sectionTitle.textContent;
      sectionTitle.replaceWith(pageTitle);
    }
    root.replaceChildren(template.content);
    keywordInput = $('keyword');
    result = $('result');
    bindControls($('puzzle-form'));
    const saved = loadSaved();
    for (const [index, clue] of data.clues.entries()) {
      const teacher = config.teachers.find(({id}) => id === clue.id);
      makeRow(clue, teacher, index, saved.answers?.[clue.id]);
    }
    puzzle = data;
    if (typeof saved.keyword === 'string') keywordInput.value = saved.keyword;
    updateRows();
    $('load-status').hidden = true;
    $('progress').hidden = false;
    $('keyword-section').hidden = false;
    $('reset-row').hidden = false;
  } catch {
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.textContent = '問題を読み込めませんでした。ページを再読み込みしてね。';
    root.replaceChildren(status);
  }
}

initialize();
