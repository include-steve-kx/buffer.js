import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from '../src/index.js';

test('renderer adapters retain declarative drawing and direct Pixel invalidation', () => {
  const b = new Buffer(4, 3), frames = [];
  const adapter = { invalidate() { this.invalidated = true; }, present(buffer, dirty) {
    frames.push({ text: buffer.text(), dirty: [...dirty] }); dirty.clear();
  } };
  b.setRenderer(adapter); assert.equal(adapter.invalidated, true);
  b.writeText(0, 0, 'AB\nCD'); b.draw();
  assert.equal(frames[0].text, 'AB  \nCD  \n    ');
  b.b[2][1].c = 'X'; b.draw();
  assert.deepEqual(frames[1].dirty, [2]);
  b.draw(); assert.deepEqual(frames[2].dirty, []);
  b.setRenderer(null); assert.equal(b.renderer, null);
  assert.throws(() => b.setRenderer({}), /present/);
});
