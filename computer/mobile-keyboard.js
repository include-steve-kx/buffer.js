import { textMetrics, textCaret } from '../src/text-viewport.js';
import { Buffer } from '../src/index.js';
import { ComputerUI } from './text-ui.js';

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
      key('ArrowLeft', '←'), key('ArrowRight', '→'), key('Enter', 'Enter', 1.9), key('Hide', 'Hide keyboard', 1.6)],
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
    this.progress = 0; this.transition = null;
  }
  get visible() { return this.open || this.progress > 0; }
  get animating() { return !!this.transition; }
  advance(now) {
    const t = this.transition; if (!t) return;
    const elapsed = Math.max(0, Math.min(1, (now - t.start) / t.duration));
    this.progress = t.from + (t.to - t.from) * (1 - (1 - elapsed) ** 3);
    if (elapsed === 1) { this.progress = t.to; this.transition = null; }
  }
  update(cols, rows, cellHeight, open, { instant = false, now = this.now() } = {}) {
    const wasOpen = this.open;
    this.advance(now); this.open = !!open;
    const to = Number(this.open);
    if (instant) { this.progress = to; this.transition = null; }
    else if (this.open !== wasOpen) {
      const distance = Math.abs(to - this.progress);
      this.transition = distance ? { from: this.progress, to, start: now, duration: Math.max(80, (to ? 280 : 220) * distance) } : null;
    }
    this.layout = keyboardLayout(cols, rows, cellHeight);
    this.rect = this.visible ? { ...this.layout, y: Math.round(rows - this.layout.height * this.progress) } : null;
    if (!this.open && wasOpen) {
      this.release(); this.metrics = this.preview = null;
      // An exiting keyboard contains keycaps only, never a retained password
      // or document preview after the owning field has stopped editing.
      if (this.surface) for (let y = 2; y < Math.min(4, this.surface.height); y++) for (let x = 0; x < this.surface.width; x++) {
        const p = this.surface.get(x, y); this.surface.set(x, y, ' ', p.color, p.backgroundColor);
      }
    }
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
    const line = p.metrics.lines[Math.max(0, Math.min(p.metrics.lines.length - 1, point.y - p.y - p.originY + p.first))];
    const column = Math.max(0, Math.min(line.indices.length - 1, point.x - 1 + p.offset));
    return line.indices[column];
  }
  paint(ui, field, editor) {
    const r = this.rect; if (!r) return;
    const rebuild = !this.surface || this.surface.width !== r.width || this.surface.height !== r.height || this.frameTheme !== ui.theme;
    if (this.open && field || rebuild) {
      if (!this.surface) { this.surface = new Buffer(r.width, r.height); this.ui = new ComputerUI(this.surface); }
      else this.surface.resize(r.width, r.height);
      this.ui.begin(ui.theme, ui.pointer ? { x: ui.pointer.x, y: ui.pointer.y - r.y } : null);
      this.paintKeys(this.ui, this.open && field ? field : { label: 'Keyboard' }, this.open && field ? editor : { value: '', selectionStart: 0, selectionEnd: 0 });
      this.frameTheme = ui.theme;
      if (!this.open) this.metrics = this.preview = null;
    }
    const source = this.surface; if (!source) return;
    for (let y = 0; y < source.height && y + r.y < ui.buffer.height; y++) for (let x = 0; x < Math.min(source.width, ui.buffer.width); x++) {
      const p = source.get(x, y); ui.buffer.set(x, y + r.y, p.c, p.color, p.backgroundColor);
    }
    ui.region('keyboard-surface', 'Keyboard', 0, r.y, r.width, r.height, null, { block: true, virtualKeyboard: true, disabled: !this.open });
    if (this.open) for (const region of this.ui.regions) {
      const { id, label, x, y, width, height, action, ...options } = region;
      ui.region(id, label, x, y + r.y, width, height, action, options);
    }
  }
  keycap(ui, value, label, x, y, width, height = 1, active = false) {
    const theme = ui.theme, hot = ui.pointer && ui.pointer.x >= x && ui.pointer.x < x + width && ui.pointer.y >= y && ui.pointer.y < y + height;
    const fg = hot || active ? theme.highlightForeground ?? theme.ink : theme.inputForeground ?? theme.panel;
    const bg = hot || active ? theme.highlightBackground ?? theme.panel : theme.inputBackground ?? theme.ink;
    const capWidth = Math.max(1, width - 1);
    ui.fill(x, y, width, height);
    ui.fill(x, y, capWidth, Math.max(1, height - 1), ' ', fg, bg);
    const name = value === 'Hide' ? 'Hide keyboard' : value === 'Backspace' ? 'Delete previous character' : value === 'Shift' ? 'Shift (double tap for Caps Lock)' : label;
    if (value === 'Hide') {
      const lines = height > 1 ? capWidth >= 4 ? ['┌┬┬┐', ' \\/ '] : ['···', ' v '] : ['v'];
      lines.forEach((line, i) => ui.text(x + Math.max(0, Math.floor((capWidth - line.length) / 2)), y + i, line, i ? theme.ink : fg, i ? theme.panel : bg, capWidth));
    } else {
      if (value === 'Shift' && capWidth < 5 && !this.caps) label = '^';
      if (value === 'Enter' && capWidth < 5) label = '↵';
      if (value === 'Backspace' && capWidth < 3) label = '←';
      const text = [...label].slice(0, capWidth).join('');
      ui.text(x + Math.floor((capWidth - [...text].length) / 2), y, text, fg, bg, capWidth);
    }
    return ui.region('keyboard-' + (value === ' ' ? 'Space' : value), name, x, y, width, height, () => this.press(value),
      { virtualKeyboard: true, keyboardKey: value, keyboardStyle: 'keycap', active, tooltipAnchor: 'button', tooltip: value === 'Hide' ? 'Hide keyboard' : undefined });
  }
  paintKeys(ui, field, editor) {
    const r = this.layout, theme = ui.theme, y = 0, width = r.width;
    ui.fill(0, y, width, r.height); ui.text(0, y, '─'.repeat(width), theme.muted);
    ui.text(1, y + 1, field.label, undefined, undefined, Math.max(0, width - (field.password ? 22 : 16)));
    const button = (...args) => this.keycap(ui, ...args);
    button('ArrowUp', '↑', width - 15, y + 1, 3); button('ArrowDown', '↓', width - 12, y + 1, 3);
    if (field.password) button('Reveal', field.revealed ? 'Hide' : 'Show', width - 21, y + 1, 6);
    button('System', 'System', width - 9, y + 1, 9);
    this.paintPreview(ui, field, editor, y + 2, width, this.rect.y);
    keyboardRows(this.page, this.caps !== this.shift).forEach((row, index) => rowKeys(row, width).forEach(item => {
      button(item.value, this.caps && item.value === 'Shift' ? 'Caps' : item.label, item.x, y + 4 + index * r.keyHeight, item.width, r.keyHeight, this.pressed === item.value || item.value === 'Shift' && (this.shift || this.caps));
    }));
  }
  paintNative(ui, field, editor, cols, rows) {
    const y = Math.max(0, rows - 3);
    ui.fill(0, y, cols, 3); ui.text(1, y, field.label, undefined, undefined, cols - 10);
    ui.region('keyboard-surface', 'Active editor', 0, y, cols, 3, null, { virtualKeyboard: true, block: true });
    if (field.password) this.keycap(ui, 'Reveal', field.revealed ? 'Hide' : 'Show', cols - 14, y, 6);
    this.keycap(ui, 'Grid', 'Grid', cols - 8, y, 8);
    this.paintPreview(ui, field, editor, y + 1, cols);
  }
  paintPreview(ui, field, editor, y, width, originY = 0) {
    const theme = ui.theme;
    if (this.metrics?.value !== editor.value) this.metrics = { ...textMetrics(editor.value), value: editor.value };
    const metrics = this.metrics, active = editor.selectionDirection === 'backward' ? editor.selectionStart : editor.selectionEnd;
    const caret = textCaret(metrics, active), first = Math.max(0, caret.y - 1), offset = Math.max(0, caret.x - width + 4);
    this.preview = { metrics, first, offset, y, originY };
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
  dispose() { this.open = false; this.progress = 0; this.transition = null; this.release(); this.metrics = this.preview = null; this.surface?.dispose(); this.surface = this.ui = null; }
}
