import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from '../src/index.js';
import { PointerHighlight, passivePointerChange } from '../computer/pointer-highlight.js';

test('pointer patches preserve original glyphs/colors and restore both cells exactly', () => {
  const buffer = new Buffer(5, 3), target = new PointerHighlight();
  buffer.set(1, 1, '@', '#f00', '#123'); buffer.set(3, 2, 'B', '#0f0', '#456');
  target.capture(buffer, { x: 1, y: 1 }, '#111', '#ddd');
  assert.deepEqual([buffer.get(1, 1).c, buffer.get(1, 1).backgroundColor], ['@', '#ddd']);
  target.move(buffer, { x: 3, y: 2 }, '#111', '#ddd');
  assert.deepEqual([buffer.get(1, 1).c, buffer.get(1, 1).color, buffer.get(1, 1).backgroundColor], ['@', '#f00', '#123']);
  assert.equal(buffer.get(3, 2).c, 'B');
  target.move(buffer, null, '#111', '#ddd');
  assert.deepEqual([buffer.get(3, 2).color, buffer.get(3, 2).backgroundColor], ['#0f0', '#456']);
});

test('pointer reset after a full repaint cannot restore stale scene content', () => {
  const buffer = new Buffer(3, 2), target = new PointerHighlight();
  buffer.set(0, 0, 'old', 'red', 'black'); target.capture(buffer, { x: 0, y: 0 }, 'blue', 'white');
  target.reset(); buffer.set(0, 0, 'N', 'green', 'navy');
  target.move(buffer, { x: 2, y: 1 }, 'blue', 'white');
  assert.equal(buffer.get(0, 0).c, 'N'); assert.equal(buffer.get(0, 0).color, 'green');
});

test('pointer boundary exits and repeated coordinates never leave a stale highlight', () => {
  const buffer = new Buffer(3, 2), target = new PointerHighlight();
  buffer.set(1, 1, 'X', 'cyan', 'navy');
  target.move(buffer, { x: 1, y: 1 }, 'blue', 'white'); target.move(buffer, { x: 1, y: 1 }, 'blue', 'white');
  target.move(buffer, { x: -1, y: 3 }, 'blue', 'white');
  assert.equal(target.saved, null); assert.equal(buffer.get(1, 1).backgroundColor, 'navy');
});

test('pointer patches are limited to passive surfaces or one unchanged discrete control', () => {
  assert.equal(passivePointerChange(null, null), true);
  assert.equal(passivePointerChange({ id: 'body', block: true }, null), true);
  assert.equal(passivePointerChange({ id: 'button' }, { id: 'button' }), true);
  assert.equal(passivePointerChange({ id: 'button' }, { id: 'other-button' }), false);
  assert.equal(passivePointerChange({ id: 'body', block: true }, { id: 'button' }), false);
  assert.equal(passivePointerChange({ id: 'a', block: true, cursor: 'text' }, { id: 'b', block: true }), false);
  for (const key of ['creative', 'program', 'drawing', 'graph', 'viewport', 'dragWindow', 'resizeWindow', 'scrollbar', 'input', 'appId']) {
    const region = { id: 'same', block: true, [key]: true };
    assert.equal(passivePointerChange(region, region), false, key);
  }
});
