import test from 'node:test';
import assert from 'node:assert/strict';
import { GridKeyboard, gridKeyboardEnabled, keyboardLayout, keyboardRows, rowKeys, keyboardEdit } from '../computer/mobile-keyboard.js';
import { MobileViewport, visibleMobileRect } from '../src/mobile-viewport.js';
import { Buffer } from '../src/index.js';
import { ComputerUI } from '../computer/text-ui.js';

test('keyboard layout fits portrait and landscape without changing cell geometry', () => {
  for (const cols of [25, 35, 39, 72, 140]) for (const rows of [12, 17, 35, 60]) for (const size of [14, 24, 32]) {
    const r = keyboardLayout(cols, rows, size);
    assert.ok(r.y >= 0); assert.equal(r.y + r.height, rows);
    for (const row of keyboardRows('letters', false)) {
      const keys = rowKeys(row, cols); assert.equal(keys[0].x, 0); assert.equal(keys.at(-1).x + keys.at(-1).width, cols);
      keys.forEach((key, i) => { assert.ok(key.width >= 1); if (i) assert.equal(key.x, keys[i - 1].x + keys[i - 1].width); });
    }
  }
  assert.equal(gridKeyboardEnabled('auto', false), false); assert.equal(gridKeyboardEnabled('auto', true), true);
  assert.equal(gridKeyboardEnabled('system', true), false); assert.equal(gridKeyboardEnabled('grid', false), true);
});
test('keyboard pages expose the complete printable ASCII repertoire', () => {
  const chars = new Set(['letters', 'numbers', 'more'].flatMap(page => [false, true].flatMap(upper => keyboardRows(page, upper).flat().map(k => k.value).filter(k => [...k].length === 1))));
  for (let code = 32; code <= 126; code++) assert.ok(chars.has(String.fromCharCode(code)), 'Missing ' + String.fromCharCode(code));
});
test('editing replaces selection, honors limits and deletes complete graphemes', () => {
  assert.deepEqual(keyboardEdit('abc', 1, 2, 'forward', 'X'), { value: 'aXc', start: 2, end: 2, direction: 'forward' });
  assert.equal(keyboardEdit('a👨‍👩‍👧b', 9, 9, 'forward', 'Backspace').value, 'ab');
  assert.equal(keyboardEdit('ae\u0301', 3, 3, 'forward', 'Backspace').value, 'a');
  assert.equal(keyboardEdit('abc', 3, 3, 'forward', 'x', { maxLength: 3 }).value, 'abc');
  assert.equal(keyboardEdit('abc', 1, 2, 'forward', 'x', { maxLength: 3 }).value, 'axc');
  assert.equal(keyboardEdit('abc', 0, 0, 'forward', 'Backspace').value, 'abc');
  assert.equal(keyboardEdit('abc', 3, 3, 'forward', 'Delete').value, 'abc');
  assert.equal(keyboardEdit('a', 1, 1, 'forward', 'Enter'), null);
  assert.equal(keyboardEdit('a', 1, 1, 'forward', 'Enter', { multiline: true }).value, 'a\n');
});
test('caret navigation and shift selection retain UTF-16 positions and line columns', () => {
  assert.equal(keyboardEdit('a😀b', 3, 3, 'forward', 'ArrowLeft').start, 1);
  assert.equal(keyboardEdit('a😀b', 1, 1, 'forward', 'ArrowRight').start, 3);
  const selected = keyboardEdit('abcd', 2, 2, 'forward', 'ArrowLeft', { shiftKey: true });
  assert.deepEqual([selected.start, selected.end, selected.direction], [1, 2, 'backward']);
  assert.equal(keyboardEdit('abc\nde', 5, 5, 'forward', 'ArrowUp').start, 1);
  assert.equal(keyboardEdit('abc\nde', 2, 2, 'forward', 'ArrowDown').start, 6);
  assert.deepEqual(keyboardEdit('abc', 1, 1, 'forward', 'a', { ctrlKey: true }), { value: 'abc', start: 0, end: 3, direction: 'forward' });
  assert.equal(keyboardEdit('abc', 1, 1, 'forward', 's', { metaKey: true }), null);
});
test('shift, caps, repeat cancellation and disposal do not retain an edited password', () => {
  let now = 0, serial = 0; const timers = new Map(), keys = [];
  const keyboard = new GridKeyboard({ onKey: (...key) => keys.push(key), now: () => now, timers: { setTimeout: fn => { timers.set(++serial, fn); return serial; }, clearTimeout: id => timers.delete(id) } });
  keyboard.update(39, 35, 24, true); keyboard.press('Shift'); keyboard.press('A');
  assert.deepEqual(keys[0], ['A', true]); assert.equal(keyboard.shift, false);
  now = 1000; keyboard.press('Shift'); now = 1100; keyboard.press('Shift'); assert.equal(keyboard.caps, true);
  keyboard.start('Backspace', 1); assert.equal(timers.size, 1); keyboard.release(); assert.equal(timers.size, 0);
  keyboard.metrics = { value: 'temporary password' }; keyboard.update(39, 35, 24, false); assert.equal(keyboard.metrics, null);
  keyboard.update(39, 35, 24, true); keyboard.start('ArrowLeft', 2); keyboard.dispose(); assert.equal(timers.size, 0);
});
test('visual viewport fallback and pinch handling preserve browser zoom', () => {
  const vv = { width: 430, height: 400, offsetTop: 100, offsetLeft: 0, scale: 1 };
  assert.deepEqual(visibleMobileRect({ visualViewport: vv }, true), { left: 0, top: 100, width: 430, height: 400 });
  assert.equal(visibleMobileRect({}, true), null); assert.equal(visibleMobileRect({ visualViewport: vv }, false), null);
  assert.equal(visibleMobileRect({ visualViewport: { ...vv, scale: 2 } }, true), null);
  assert.equal(visibleMobileRect({ visualViewport: { ...vv, height: 0 } }, true), null);
});
test('viewport events coalesce, move the stage and release listeners on disposal', () => {
  const view = new EventTarget(), vv = Object.assign(new EventTarget(), { width: 430, height: 844, offsetTop: 0, offsetLeft: 0, scale: 1 });
  const frames = new Map(); let serial = 0;
  Object.assign(view, { visualViewport: vv, requestAnimationFrame: fn => { frames.set(++serial, fn); return serial; }, cancelAnimationFrame: id => frames.delete(id) });
  const stage = { style: {}, ownerDocument: { defaultView: view } }, controller = new MobileViewport(stage, { enabled: () => true });
  vv.height = 400; vv.offsetTop = 80; vv.dispatchEvent(new Event('resize')); vv.dispatchEvent(new Event('scroll')); assert.equal(frames.size, 1);
  frames.values().next().value(); frames.clear(); assert.equal(stage.style.height, '400px'); assert.equal(stage.style.top, '80px');
  vv.scale = 2; vv.height = 200; controller.update(); assert.equal(stage.style.height, '400px');
  controller.dispose(); assert.equal(stage.style.height, ''); vv.dispatchEvent(new Event('resize')); assert.equal(frames.size, 0);
});
test('keyboard slide reverses continuously, reflows to new geometry and respects instant motion', () => {
  let now = 0; const keyboard = new GridKeyboard({ now: () => now });
  keyboard.update(39, 35, 24, true); assert.equal(keyboard.progress, 0); assert.equal(keyboard.animating, true);
  now = 100; keyboard.update(39, 35, 24, true); assert.ok(keyboard.progress > 0 && keyboard.progress < 1); assert.ok(keyboard.rect.y > 23 && keyboard.rect.y < 35);
  const before = keyboard.progress; keyboard.update(39, 35, 24, false); assert.equal(keyboard.progress, before); assert.equal(keyboard.visible, true);
  now = 140; keyboard.update(39, 35, 24, false); const closing = keyboard.progress; assert.ok(closing < before);
  keyboard.update(39, 35, 24, true); assert.equal(keyboard.progress, closing);
  now = 500; keyboard.update(72, 17, 24, true); assert.equal(keyboard.progress, 1); assert.equal(keyboard.animating, false); assert.equal(keyboard.rect.y + keyboard.rect.height, 17);
  keyboard.update(72, 17, 24, false, { instant: true }); assert.equal(keyboard.visible, false); assert.equal(keyboard.rect, null); keyboard.dispose();
});
test('all keys share keycaps and the exit snapshot immediately removes private preview text', () => {
  const buffer = new Buffer(39, 35), ui = new ComputerUI(buffer);
  ui.begin({ ink: '#10167d', panel: '#bfc3cc', muted: '#969fcf', inputForeground: '#c9cbd0', inputBackground: '#141c47', highlightForeground: '#10167d', highlightBackground: '#a9aec1' });
  const keyboard = new GridKeyboard({ now: () => 0 }); keyboard.update(39, 35, 24, true, { instant: true });
  keyboard.paint(ui, { label: 'Password', password: true, revealed: true }, { value: 'private-preview', selectionStart: 15, selectionEnd: 15 });
  assert.ok(ui.regions.filter(r => r.keyboardKey).every(r => r.keyboardStyle === 'keycap'));
  const hide = ui.regions.find(r => r.keyboardKey === 'Hide'); assert.ok(hide.x > 25); assert.equal(hide.y + hide.height, 35);
  assert.ok(keyboard.surface.text().includes('private-preview'));
  keyboard.update(39, 35, 24, false); assert.equal(keyboard.metrics, null); assert.equal(keyboard.preview, null); assert.equal(keyboard.surface.text().includes('private-preview'), false);
  buffer.resize(72, 17); ui.begin({ ...ui.theme }); keyboard.update(72, 17, 24, false); keyboard.paint(ui, null, null);
  assert.equal(keyboard.surface.width, 72); assert.equal(keyboard.metrics, null); assert.equal(keyboard.surface.text().includes('private-preview'), false);
  assert.equal(ui.regions.some(r => r.keyboardKey), false);
  keyboard.dispose(); buffer.dispose();
});
