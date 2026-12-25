'use strict';
const KEY = 'notes.v1';
const COLORS = { default: 'Без цвета', yellow: 'Жёлтый', peach: 'Персиковый', rose: 'Розовый', mint: 'Мятный', sky: 'Голубой', lilac: 'Сиреневый' };
const $ = id => document.getElementById(id);
const state = { notes: load(), q: '', editingId: null };
let removed = null, toastTimer;

/* ---------- Хранилище ---------- */
function load() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(a) ? a.filter(n => n && typeof n.id === 'string').map(n => ({
      id: n.id, title: String(n.title || ''), text: String(n.text || ''),
      color: COLORS[n.color] ? n.color : 'default', pinned: !!n.pinned,
      created: +n.created || Date.now(), updated: +n.updated || Date.now()
    })) : [];
  } catch { return []; }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state.notes)); } catch { /* хранилище недоступно */ } }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* ---------- Вспомогательное ---------- */
function when(ts) {
  const d = new Date(ts), now = new Date();
  const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return 'сегодня, ' + time;
  const opt = { day: 'numeric', month: 'short' };
  if (d.getFullYear() !== now.getFullYear()) opt.year = 'numeric';
  return d.toLocaleDateString('ru-RU', opt);
}
// записывает текст в элемент, подсвечивая найденные совпадения
function highlight(el, text, q) {
  el.textContent = '';
  if (!q) { el.textContent = text; return; }
  const low = text.toLowerCase();
  let pos = 0, i;
  while ((i = low.indexOf(q, pos)) !== -1) {
    if (i > pos) el.append(text.slice(pos, i));
    const m = document.createElement('mark');
    m.textContent = text.slice(i, i + q.length);
    el.append(m);
    pos = i + q.length;
  }
  el.append(text.slice(pos));
}

/* ---------- Отрисовка ---------- */
function render() {
  const q = state.q.trim().toLowerCase();
  const list = state.notes
    .filter(n => !q || (n.title + '\n' + n.text).toLowerCase().includes(q))
    .sort((a, b) => b.pinned - a.pinned || b.updated - a.updated);

  const grid = $('grid');
  grid.textContent = '';
  list.forEach(n => {
    const card = document.createElement('article');
    card.className = 'card' + (n.pinned ? ' pinned' : '');
    card.dataset.c = n.color;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', 'Открыть заметку: ' + (n.title || n.text.slice(0, 40)));

    if (n.title) { const h = document.createElement('h3'); highlight(h, n.title, q); card.appendChild(h); }
    if (n.text) { const b = document.createElement('div'); b.className = 'body'; highlight(b, n.text, q); card.appendChild(b); }

    const foot = document.createElement('div');
    foot.className = 'foot';
    const date = document.createElement('span');
    date.textContent = when(n.updated);
    const acts = document.createElement('div');
    acts.className = 'acts';
    const pin = document.createElement('button');
    pin.textContent = n.pinned ? '★' : '☆';
    pin.title = pin.ariaLabel = n.pinned ? 'Открепить' : 'Закрепить';
    pin.onclick = e => { e.stopPropagation(); n.pinned = !n.pinned; n.updated = Date.now(); save(); render(); };
    const del = document.createElement('button');
    del.textContent = '×';
    del.title = del.ariaLabel = 'Удалить';
    del.onclick = e => { e.stopPropagation(); removeNote(n.id); };
    acts.append(pin, del);
    foot.append(date, acts);
    card.appendChild(foot);

    card.onclick = () => openEditor(n.id);
    card.onkeydown = e => { if (e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openEditor(n.id); } };
    grid.appendChild(card);
  });

  const empty = $('empty');
  empty.hidden = list.length > 0;
  empty.textContent = state.notes.length ? 'Ничего не найдено. Попробуйте другой запрос.' : 'Заметок пока нет. Нажмите «Новая заметка», чтобы создать первую.';
  $('count').textContent = state.notes.length ? `Всего: ${state.notes.length}` : '';
}

/* ---------- Редактор ---------- */
const dlg = $('editor');

function buildSwatches() {
  const box = $('swatches');
  Object.entries(COLORS).forEach(([key, name]) => {
    const l = document.createElement('label');
    l.className = 'sw';
    l.dataset.c = key;
    l.title = name;
    const r = document.createElement('input');
    r.type = 'radio'; r.name = 'color'; r.value = key;
    r.setAttribute('aria-label', name);
    r.onchange = () => { dlg.dataset.c = key; };
    l.append(r, document.createElement('span'));
    box.appendChild(l);
  });
}
const setColor = c => {
  document.querySelector(`#swatches input[value="${c}"]`).checked = true;
  dlg.dataset.c = c;
};

function openEditor(id) {
  const n = state.notes.find(x => x.id === id);
  state.editingId = n ? n.id : null;
  $('title').value = n ? n.title : '';
  $('text').value = n ? n.text : '';
  $('pinned').checked = n ? n.pinned : false;
  setColor(n ? n.color : 'default');
  $('err').textContent = '';
  $('delBtn').hidden = !n;
  dlg.showModal();
  (n ? $('text') : $('title')).focus();
}

function saveNote() {
  const title = $('title').value.trim(), text = $('text').value.trim();
  if (!title && !text) {
    if (!state.editingId) return dlg.close();
    $('err').textContent = 'Заметка пуста. Добавьте текст или удалите её.';
    return;
  }
  const color = document.querySelector('#swatches input:checked').value, pinned = $('pinned').checked;
  const n = state.notes.find(x => x.id === state.editingId);
  if (n) {
    if (n.title !== title || n.text !== text || n.color !== color || n.pinned !== pinned) {
      Object.assign(n, { title, text, color, pinned, updated: Date.now() });
    }
  } else {
    const now = Date.now();
    state.notes.push({ id: uid(), title, text, color, pinned, created: now, updated: now });
  }
  save();
  dlg.close();
  render();
}

function removeNote(id) {
  const i = state.notes.findIndex(n => n.id === id);
  if (i < 0) return;
  removed = { note: state.notes.splice(i, 1)[0], i };
  save();
  render();
  toast('Заметка удалена', 'Отменить', () => {
    if (!removed) return;
    state.notes.splice(Math.min(removed.i, state.notes.length), 0, removed.note);
    removed = null;
    save();
    render();
  });
}

function toast(msg, label, action) {
  const t = $('toast');
  t.textContent = '';
  t.append(msg);
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = () => { action(); t.hidden = true; };
  t.append(b);
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; removed = null; }, 5000);
}

/* ---------- События ---------- */
$('newBtn').onclick = () => openEditor(null);
$('form').addEventListener('submit', e => { e.preventDefault(); saveNote(); });
$('cancelBtn').onclick = () => dlg.close();
$('delBtn').onclick = () => { const id = state.editingId; dlg.close(); removeNote(id); };
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });       // клик по затемнению
dlg.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveNote(); } });
$('search').addEventListener('input', e => { state.q = e.target.value; render(); });

document.addEventListener('keydown', e => {
  if (dlg.open || e.ctrlKey || e.metaKey || e.altKey) return;
  const typing = /^(INPUT|TEXTAREA)$/.test(e.target.tagName);
  if (e.key === '/' && !typing) { e.preventDefault(); $('search').focus(); }
  else if (e.key.toLowerCase() === 'n' && !typing) { e.preventDefault(); openEditor(null); }
  else if (e.key === 'Escape' && e.target === $('search')) { $('search').value = ''; state.q = ''; render(); }
});

window.addEventListener('storage', e => { if (e.key === KEY) { state.notes = load(); render(); } });

buildSwatches();
render();
