import { textMetrics, textCaret } from '../src/text-viewport.js';

export const keyboardModes = ['auto', 'grid', 'system'];
export const gridKeyboardEnabled = (mode, coarse) => mode === 'grid' || mode === 'auto' && coarse;

// Keep the text grid's geometry; only the keyboard's row allocation changes.
export function keyboardLayout(cols, rows, cellHeight) {
  const keyHeight = Math.max(1, Math.min(Math.ceil(42 / cellHeight), Math.floor((rows * .55 - 4) / 4)));
  const height = Math.min(rows, 4 + keyHeight * 4);
  return { x: 0, y: rows - height, width: cols, height, keyHeight };
}
const key = (value, label = value, weight = 1) => ({ value, label, weight });
export function keyboardRows(page, upper) {
  const letters = text => [...text].map(c => key(upper ? c.toUpperCase() : c));
  return [
    letters(page === 'letters' ? 'qwertyuiop' : page === 'numbers' ? '1234567890' : '[]{}#%^*+='),
    letters(page === 'letters' ? 'asdfghjkl' : page === 'numbers' ? '-/:;()$&@"' : '_\\|~<>`:"'),
    [key(page === 'letters' ? 'Shift' : 'More', page === 'letters' ? 'Shift' : page === 'numbers' ? '#+=' : '123', 1.6),
      ...letters(page === 'letters' ? 'zxcvbnm' : '.,?!\''), key('Backspace', 'Del', 1.7)],
    [key('Page', page === 'letters' ? '123' : 'ABC', 1.5), key('Tab', 'Tab', 1.3), key(' ', 'Space', 3),
      key('ArrowLeft', '←'), key('ArrowRight', '→'), key('Enter', 'Enter', 1.9)],
  ];
}
export function rowKeys(row, width) {
  const total = row.reduce((sum, item) => sum + item.weight, 0); let at = 0, used = 0;
  return row.map((item, index) => {
    used += item.weight; const right = index === row.length - 1 ? width : Math.round(used / total * width);
    const result = { ...item, x: at, width: right - at }; at = right; return result;
  });
}
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
function boundaries(value) {
  if (segmenter) return [...segmenter.segment(value)].map(part => part.index).concat(value.length);
  let at = 0; return [...value].map(c => { const start = at; at += c.length; return start; }).concat(value.length);
}
// Return an edit for browser-default actions that synthetic keys cannot perform.
// Application shortcuts and submit/navigation ownership run before this helper.
export function keyboardEdit(value, start, end, direction, pressed, { shiftKey = false, ctrlKey = false, metaKey = false, altKey = false, multiline = false, maxLength = -1 } = {}) {
  const mod = ctrlKey || metaKey;
  if (mod && pressed.toLowerCase() === 'a') return { value, start: 0, end: value.length, direction: 'forward' };
  if (mod || altKey) return null;
  const active = direction === 'backward' ? start : end, anchor = direction === 'backward' ? end : start;
  if (pressed.startsWith('Arrow') || ['Home', 'End'].includes(pressed)) {
    let to = active;
    if (pressed === 'ArrowLeft') to = !shiftKey && start !== end ? start : boundaries(value).filter(n => n < active).at(-1) ?? 0;
    if (pressed === 'ArrowRight') to = !shiftKey && start !== end ? end : boundaries(value).find(n => n > active) ?? value.length;
    const line = active > 0 ? value.lastIndexOf('\n', active - 1) + 1 : 0, column = active - line;
    if (pressed === 'Home') to = line;
    if (pressed === 'End') { const next = value.indexOf('\n', active); to = next < 0 ? value.length : next; }
    if (pressed === 'ArrowUp') { const previous = value.lastIndexOf('\n', line - 2) + 1; to = line ? Math.min(line - 1, previous + column) : 0; }
    if (pressed === 'ArrowDown') { const next = value.indexOf('\n', active); const last = value.indexOf('\n', next + 1); to = next < 0 ? value.length : Math.min(last < 0 ? value.length : last, next + 1 + column); }
    return { value, start: shiftKey ? Math.min(anchor, to) : to, end: shiftKey ? Math.max(anchor, to) : to, direction: shiftKey && to < anchor ? 'backward' : 'forward' };
  }
  let insert = '';
  if (pressed === 'Backspace') { if (start === end) start = boundaries(value).filter(n => n < start).at(-1) ?? 0; }
  else if (pressed === 'Delete') { if (start === end) end = boundaries(value).find(n => n > end) ?? value.length; }
  else if (pressed === 'Enter' && multiline) insert = '\n';
  else if ([...pressed].length === 1) insert = pressed;
  else return null;
  const next = value.slice(0, start) + insert + value.slice(end);
  if (maxLength >= 0 && next.length > maxLength && next.length > value.length) return { value, start, end, direction };
  return { value: next, start: start + insert.length, end: start + insert.length, direction: 'forward' };
}

export class GridKeyboard {
  constructor({ onKey, onSystem, onGrid, onHide, onReveal, changed = () => {}, timers = globalThis, now = () => performance.now() }) {
    Object.assign(this, { onKey, onSystem, onGrid, onHide, onReveal, changed, timers, now });
    this.open = false; this.page = 'letters'; this.shift = false; this.caps = false; this.lastShift = -Infinity;
  }
  update(cols, rows, cellHeight, open) {
    const wasOpen = this.open;
    this.open = !!open; this.rect = this.open ? keyboardLayout(cols, rows, cellHeight) : null;
    if (!this.open && wasOpen) { this.release(); this.metrics = this.preview = null; }
  }
  press(value) {
    const command = { Hide: this.onHide, System: this.onSystem, Grid: this.onGrid, Reveal: this.onReveal }[value];
    if (command) { const result = command(); this.changed(); return result; }
    if (value === 'Page') this.page = this.page === 'letters' ? 'numbers' : 'letters';
    else if (value === 'More') this.page = this.page === 'numbers' ? 'more' : 'numbers';
    else if (value === 'Shift') {
      if (this.now() - this.lastShift < 350) { this.caps = !this.caps; this.shift = false; this.lastShift = -Infinity; }
      else { this.shift = !this.shift; if (this.caps) { this.caps = false; this.shift = false; } this.lastShift = this.now(); }
    } else { this.onKey(value, this.shift); if (this.shift) this.shift = false; }
    this.changed();
  }
  start(value, pointerId) {
    this.release(); this.pointerId = pointerId; this.pressed = value; this.press(value);
    if (this.open && ['Backspace', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(value)) {
      const repeat = () => { if (this.pressed !== value || !this.open) return; this.press(value); this.repeatTimer = this.timers.setTimeout(repeat, 70); };
      this.repeatTimer = this.timers.setTimeout(repeat, 420);
    }
  }
  release() { this.timers.clearTimeout(this.repeatTimer); this.repeatTimer = null; if (this.pressed) { this.pressed = null; this.changed(); } this.pointerId = null; }
  previewIndex(point) {
    const p = this.preview; if (!p) return null;
    const line = p.metrics.lines[Math.max(0, Math.min(p.metrics.lines.length - 1, point.y - p.y + p.first))];
    const column = Math.max(0, Math.min(line.indices.length - 1, point.x - 1 + p.offset));
    return line.indices[column];
  }
  paint(ui, field, editor) {
    const r = this.rect; if (!r || !field) return;
    const theme = ui.theme, y = r.y, width = r.width;
    ui.fill(0, y, width, r.height); ui.text(0, y, '─'.repeat(width), theme.muted);
    ui.region('keyboard-surface', 'Keyboard', 0, y, width, r.height, null, { block: true, virtualKeyboard: true });
    ui.text(1, y + 1, field.label, undefined, undefined, Math.max(0, width - (field.password ? 27 : 21)));
    const button = (value, label, x, yy, w, height = 1, active = false) => {
      if (value === 'Shift' && w < 7 && !this.caps) label = '^';
      if (value === 'Enter' && w < 7) label = '↵';
      if (value === 'Backspace' && w < 5) label = '←';
      const bare = w < 4, text = bare ? label.slice(0, w).padStart(Math.floor((w + Math.min(w, label.length)) / 2)).padEnd(w) : label;
      const region = ui.button('keyboard-' + (value === ' ' ? 'Space' : value), text, x, yy, w, () => this.press(value),
        { bare, height, active, virtualKeyboard: true, keyboardKey: value, description: value === 'System' ? 'Use system keyboard for language input or dictation' : value === 'Hide' ? 'Hide keyboard' : value === 'Backspace' ? 'Delete previous character' : value === 'Shift' ? 'Shift (double tap for Caps Lock)' : value === 'Enter' ? 'Enter' : undefined });
      if (height > 1) ui.text(x, yy + height - 1, '─'.repeat(Math.max(1, w - 1)), theme.muted);
      return region;
    };
    button('ArrowUp', '↑', width - 20, y + 1, 3); button('ArrowDown', '↓', width - 17, y + 1, 3);
    if (field.password) button('Reveal', field.revealed ? 'Hide' : 'Show', width - 26, y + 1, 6);
    button('System', 'System', width - 14, y + 1, 8); button('Hide', 'Hide', width - 6, y + 1, 6);
    this.paintPreview(ui, field, editor, y + 2, width);
    keyboardRows(this.page, this.caps !== this.shift).forEach((row, index) => rowKeys(row, width).forEach(item => {
      button(item.value, this.caps && item.value === 'Shift' ? 'Caps' : item.label, item.x, y + 4 + index * r.keyHeight, item.width, r.keyHeight, this.pressed === item.value || item.value === 'Shift' && (this.shift || this.caps));
    }));
  }
  paintNative(ui, field, editor, cols, rows) {
    const y = Math.max(0, rows - 3);
    ui.fill(0, y, cols, 3); ui.text(1, y, field.label, undefined, undefined, cols - 10);
    ui.region('keyboard-surface', 'Active editor', 0, y, cols, 3, null, { virtualKeyboard: true, block: true });
    if (field.password) ui.button('keyboard-Reveal', field.revealed ? 'Hide' : 'Show', cols - 14, y, 6, () => this.onReveal(), { virtualKeyboard: true, keyboardKey: 'Reveal' });
    ui.button('keyboard-Grid', 'Grid', cols - 8, y, 8, () => this.onGrid(), { virtualKeyboard: true, keyboardKey: 'Grid' });
    this.paintPreview(ui, field, editor, y + 1, cols);
  }
  paintPreview(ui, field, editor, y, width) {
    const theme = ui.theme;
    if (this.metrics?.value !== editor.value) this.metrics = { ...textMetrics(editor.value), value: editor.value };
    const metrics = this.metrics, active = editor.selectionDirection === 'backward' ? editor.selectionStart : editor.selectionEnd;
    const caret = textCaret(metrics, active), first = Math.max(0, caret.y - 1), offset = Math.max(0, caret.x - width + 4);
    this.preview = { metrics, first, offset, y };
    const fg = theme.inputForeground, bg = theme.inputBackground;
    ui.fill(0, y, width, 2, ' ', fg, bg);
    for (let j = 0; j < 2; j++) {
      const line = metrics.lines[first + j]; if (!line) continue;
      for (let x = 0; x < width - 2; x++) {
        const i = x + offset, at = line.indices[Math.min(i, line.indices.length - 1)];
        const c = field.password && !field.revealed && i < line.cells.length ? '*' : line.cells[i] ?? ' ';
        const selected = at >= editor.selectionStart && at < editor.selectionEnd && i < line.cells.length;
        const isCaret = editor.selectionStart === editor.selectionEnd && i === caret.x && first + j === caret.y;
        ui.text(x + 1, y + j, c, isCaret ? bg : selected ? theme.highlightForeground : fg, isCaret ? fg : selected ? theme.highlightBackground : bg);
      }
    }
    ui.region('keyboard-preview', 'Edit ' + field.label, 0, y, width, 2, null, { virtualKeyboard: true, keyboardPreview: true, block: true });
  }
  dispose() { this.open = false; this.release(); this.metrics = this.preview = null; }
}
