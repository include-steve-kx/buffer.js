import test from "node:test";
import assert from "node:assert/strict";
import { scrollLayout, scrollbarGeometry, scrollbarPart, scrollbarKey, thumbDragValue, trackJumpValue, scrollClamp } from "../src/scrollbar.js";
import { textMetrics, textCaret, textIndexAt, editorPointIndex } from "../src/text-viewport.js";
import { Buffer } from "../src/index.js";
import { TextUI } from "../playground/text-ui.js";
import { themes } from "../src/themes.js";
import { Shell } from "../computer/terminal/shell.js";

test("scrollbar thumb position, proportional size, endpoints and tiny tracks are finite", () => {
  for (const axis of ["x", "y"]) for (const length of [0, 1, 2, 3, 6, 17, 40]) for (const viewport of [1, 10, 50]) for (const content of [0, 10, 100, 10000]) {
    const g = scrollbarGeometry(length, viewport, content, 0, axis);
    assert.ok(Object.values(g).filter(v => typeof v === "number").every(Number.isFinite));
    assert.ok(g.start >= 0 && g.start + g.thumb <= length); assert.equal(g.start, g.arrow);
    const end = scrollbarGeometry(length, viewport, content, Infinity, axis);
    assert.equal(end.start + end.thumb, length - g.arrow);
    assert.ok(g.thumb >= 0 && g.thumb <= g.track);
    if (g.max && g.track >= 4) assert.ok(Math.abs(g.thumb - g.track * viewport / content) <= (axis === "x" ? 3 : 2));
  }
  assert.equal(scrollClamp(NaN, 10), 0); assert.equal(scrollClamp(Infinity, 10), 10);
});
test("cross-axis gutters resolve without clipping content or overlapping the corner", () => {
  const r = scrollLayout({ x: 3, y: 4, width: 20, height: 10 }, () => ({ width: 20, height: 11 }));
  assert.deepEqual(r.rect, { x: 3, y: 4, width: 18, height: 9 });
  assert.equal(r.maxX, 2); assert.equal(r.maxY, 2);
  assert.deepEqual(r.yBar, { x: 21, y: 4, width: 2, height: 9 });
  assert.deepEqual(r.xBar, { x: 3, y: 13, width: 18, height: 1 });
  const fits = scrollLayout({ x: 0, y: 0, width: 20, height: 10 }, () => ({ width: 20, height: 10 }));
  assert.equal(fits.xBar, null); assert.equal(fits.yBar, null);
});
test("reflowed content is measured at the actual width after the vertical gutter", () => {
  const r = scrollLayout({ x: 0, y: 0, width: 20, height: 5 }, width => ({ width, height: Math.ceil(200 / Math.max(1, width)) }), { horizontal: false });
  assert.equal(r.rect.width, 18); assert.equal(r.content.height, 12); assert.equal(r.maxY, 7); assert.equal(r.xBar, null);
});
test("line, page, Home/End, Space and horizontal keys operate the same range", () => {
  const g = scrollbarGeometry(20, 10, 100, 35);
  assert.equal(scrollbarKey("ArrowDown", g), 36); assert.equal(scrollbarKey("ArrowUp", g), 34);
  assert.equal(scrollbarKey("PageDown", g), 44); assert.equal(scrollbarKey(" ", g, true), 26);
  assert.equal(scrollbarKey("Home", g), 0); assert.equal(scrollbarKey("End", g), 90);
  assert.equal(scrollbarKey("ArrowRight", g), 36); assert.equal(scrollbarKey("ArrowLeft", g), 34);
  assert.equal(scrollbarKey("a", g), null);
  const x = scrollbarGeometry(20, 10, 100, 35, "x"); assert.equal(scrollbarKey("ArrowRight", x), 36);
});
test("thumb dragging has no initial jump, clamps outside the track and supports centered jumps", () => {
  const g = scrollbarGeometry(20, 20, 200, 37);
  assert.equal(thumbDragValue(g, 37, 0), 37);
  assert.equal(thumbDragValue(g, 37, 100), 180); assert.equal(thumbDragValue(g, 37, -100), 0);
  assert.equal(trackJumpValue(g, 0), 0); assert.equal(trackJumpValue(g, 100), 180);
  assert.equal(scrollbarPart(g, -.1), null); assert.equal(scrollbarPart(g, g.length), null);
  assert.equal(scrollbarPart(g, .5), "decrease"); assert.equal(scrollbarPart(g, g.start + .5), "thumb");
});
test("native selection indices map to displayed tabs, code points and scrolled coordinates", () => {
  const value = "\tA\nB😀C", m = textMetrics(value);
  assert.equal(m.width, 4); assert.equal(m.height, 2); assert.equal(m.lines[0].text, "  A");
  assert.equal(textIndexAt(m, 1, 0), 0); assert.equal(textIndexAt(m, 1, 1), 4);
  assert.deepEqual(textCaret(m, 6), { x: 2, y: 1 }); assert.equal(textIndexAt(m, 100, 100), value.length);
  const region = { x: 10, y: 20, editorViewport: { x: 1, y: 0, state: { x: 1, y: 1, metrics: { ...m, value } } } };
  assert.equal(editorPointIndex(value, region, { fx: 11.5, fy: 20.5 }), 4);
});
test("multiline fields retain manual scrolling and reveal the caret only on editing/navigation", () => {
  const ui = new TextUI(new Buffer(40, 20)), value = Array.from({ length: 50 }, (_, i) => `line${i} ` + "x".repeat(80)).join("\n");
  const render = () => { ui.begin(themes.blue, null); return ui.input("source", "Source", value, 1, 1, 24, () => {}, { multiline: true, height: 8 }); };
  let region = render(); assert.equal(ui.regions.filter(r => r.scrollbar).length, 2);
  region.editorViewport.models.y.set(20); region.editorViewport.models.x.set(10); region = render();
  assert.equal(region.editorViewport.state.y, 20); assert.equal(region.editorViewport.state.x, 10);
  ui.focus = "source"; ui.edit = { id: "source", start: value.length, end: value.length, active: value.length }; region = render();
  assert.equal(region.editorViewport.state.y, region.editorViewport.models.y.max);
  region.editorViewport.models.y.set(0); region = render(); assert.equal(region.editorViewport.state.y, 0);
  ui.edit = { id: "source", start: value.length - 1, end: value.length - 1 }; region = render();
  assert.equal(region.editorViewport.state.y, region.editorViewport.models.y.max);
});
test("Shell scrollback entries retain stable absolute positions through history trimming and reset", () => {
  const shell = new Shell({ stat: () => ({ type: "dir" }) });
  const epoch = shell.outputEpoch; for (let i = 0; i < 610; i++) shell.print("line " + i);
  assert.equal(shell.output.length, 600); assert.equal(shell.outputBase, 10); assert.equal(shell.output[0], "line 10"); assert.equal(shell.outputEpoch, epoch);
  shell.output = []; assert.equal(shell.outputBase, 0); assert.equal(shell.outputEpoch, epoch + 1);
});
