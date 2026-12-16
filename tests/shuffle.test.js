import test from 'node:test';
import assert from 'node:assert/strict';
import { effectFrame, effects } from '../src/effects.js';
import { shuffleFrame, shuffleTiming } from '../src/shuffle-effect.js';
import { themes } from '../src/themes.js';
const frame = (time, theme = themes.blue) => shuffleFrame({ time, width: 100, height: 44, theme });
const inLabel = (f, x, y) => f.labels.some(label => y === label.y && x >= label.x && x < label.x + label.width);

test('shuffle fills the field with printable mixed characters and theme-only readable highlights', () => {
  assert.ok(effects.some(effect => effect.id === 'text-shuffle'));
  for (const theme of Object.values(themes)) {
    const f = effectFrame('text-shuffle', { time: 1.7, width: 100, height: 44, theme });
    let text = '';
    for (let y = 0; y < 44; y++) for (let x = 0; x < 100; x++) {
      const cell = f(x, y); text += cell.c;
      assert.match(cell.c, /^[\x20-\x7e]$/);
      assert.ok(Object.values(theme).includes(cell.color)); assert.ok(Object.values(theme).includes(cell.backgroundColor));
    }
    assert.match(text, /[a-zA-Z]/); assert.match(text, /\d/); assert.match(text, /[!?@#$%&]/);
    assert.ok(text.replaceAll(' ', '').length > 4350);
    assert.ok(f.labels.length > 0);
    for (const label of f.labels) for (let i = 0; i < label.width; i++) {
      const cell = f(label.x + i + .5, label.y + .5);
      assert.equal(cell.color, theme.ink); assert.equal(cell.backgroundColor, theme.panel);
      assert.equal(cell.c, (' ' + label.text + ' ')[i]);
    }
  }
});

test('shuffle regions have independent schedules and varied rectangular dimensions', () => {
  const f = frame(1.7);
  for (let y = 0; y < 44; y++) for (let x = 0; x < 100; x++) f(x, y);
  const regions = f.shuffleRegions;
  assert.ok(regions.length > 20);
  assert.ok(regions.some(region => region.active)); assert.ok(regions.some(region => !region.active));
  assert.ok(new Set(regions.map(region => region.width + ':' + region.height)).size > 8);
  assert.ok(new Set(regions.map(region => region.start)).size > 20);
  for (const region of regions) {
    assert.ok(region.width >= 6 && region.width <= 26); assert.ok(region.height >= 1 && region.height <= 7);
    assert.ok(region.duration >= shuffleTiming.durationMin && region.duration <= shuffleTiming.durationMax);
  }
});

test('shuffle changes only local active regions while settled cells remain stable', () => {
  const a = frame(1.7), b = frame(1.79); let changed = 0, stable = 0;
  for (let y = 0; y < 44; y++) for (let x = 0; x < 100; x++) {
    if (inLabel(a, x, y) || inLabel(b, x, y)) continue;
    const ra = a.regionAt(x, y), rb = b.regionAt(x, y), ca = a(x, y).c, cb = b(x, y).c;
    if (!ra.active && !rb.active && ra.generation === rb.generation) { assert.equal(ca, cb); stable++; }
    if (ca !== cb) changed++;
  }
  assert.ok(stable > 2000); assert.ok(changed > 20 && changed < 2200);
  const region = a.regionAt(2, 2), after = Math.max(0, region.end + .01);
  assert.equal(frame(after)(2, 2).c, frame(after + .1)(2, 2).c);
});

test('shuffle is seekable, pause-stable and bounded across negative or distant world coordinates', () => {
  for (const time of [0, 67.125, 1e9]) {
    const a = frame(time), b = frame(time);
    for (const [x, y] of [[-1002, -89], [-1, -1], [2, 2], [10000, 2123]]) assert.deepEqual(a(x, y), b(x, y));
  }
  const f = frame(1);
  for (let i = 0; i < 5000; i++) f(i * 32, -i * 8);
  assert.ok(f.shuffleRegions.length <= 2048);
});
