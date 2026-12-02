import test from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "../src/index.js";
import { preferencesRevision, defaultPreferences, upgradePreferences } from "../src/preferences.js";
import { wheelPixels, wheelZoomFactor } from "../src/view-gestures.js";
import { viewportPoint, viewportZoom, setViewportZoom, panViewport, centerViewport, restoreCamera } from "../computer/viewports.js";
import { compositeWindow } from "../computer/window-manager.js";
import { castWindowShadow, shadowColor } from "../src/shadows.js";

test("preference promotion replaces old settings once without replacing projects or windows", () => {
  const windows = [{ app: "notebook", data: { text: "unsaved" } }], pieces = { sand: { cells: { "2,3": "A" } } };
  const old = { version: 1, settings: { theme: "paper", characterSize: 24, display: { enabled: false } }, windows, pieces };
  const result = upgradePreferences(old, "computer");
  assert.equal(result.preferencesRevision, preferencesRevision);
  assert.deepEqual(result.settings, defaultPreferences());
  assert.equal(result.windows, windows); assert.equal(result.pieces, pieces);
  assert.equal(old.settings.theme, "paper");
  result.settings.theme = "orchid";
  assert.equal(upgradePreferences(result, "computer"), result);
  const project = { state: { theme: "amber", tool: "stamp", paused: true }, layers: { drawing: ["data"] }, view: { x: 9, y: -7, zoom: 2 } };
  const migrated = upgradePreferences(project, "playground");
  assert.equal(migrated.state.theme, "blue"); assert.equal(migrated.state.tool, "stamp"); assert.equal(migrated.state.paused, true);
  assert.equal(migrated.layers, project.layers); assert.equal(migrated.view, project.view);
  const a = defaultPreferences(), b = defaultPreferences(); a.display.led = false; assert.equal(b.display.led, true);
});
test("wheel input normalizes pixel, line and page deltas before zoom clamping", () => {
  for (const [deltaMode, unit] of [[0, 1], [1, 16], [2, 777]]) assert.deepEqual(wheelPixels({ deltaMode, deltaX: 2, deltaY: -3 }, 777), { x: 2 * unit, y: -3 * unit });
  assert.equal(wheelZoomFactor(-1e6), wheelZoomFactor(-250));
  assert.equal(wheelZoomFactor(0), 1);
});
for (const app of ["draw", "effects", "graph"]) test(`${app} zoom anchors, bounded zoom and panning retain the same world point`, () => {
  const win = { app, data: { canvas: { width: 81, height: 31 }, camera: { x: 6, y: -4, zoom: 1 }, cx: 6, cy: -4, range: 10 } };
  const anchor = { x: 17.2, y: 22.8 }, before = viewportPoint(win, anchor.x, anchor.y);
  for (const zoom of [2, .25, 8, 1e8, 1e-8]) {
    setViewportZoom(win, zoom, anchor);
    const after = viewportPoint(win, anchor.x, anchor.y);
    assert.ok(Math.abs(before.x - after.x) < 1e-6); assert.ok(Math.abs(before.y - after.y) < 1e-6);
    if (app !== "graph") assert.ok(viewportZoom(win) >= .25 && viewportZoom(win) <= 8);
  }
  setViewportZoom(win, 1); centerViewport(win); const original = viewportPoint(win, 14, 18);
  panViewport(win, 5, -3); const shifted = viewportPoint(win, 19, 15);
  assert.deepEqual(shifted, original);
  const invalid = structuredClone(win.data); setViewportZoom(win, NaN, anchor); assert.deepEqual(win.data, invalid);
});
test("restored effect cameras reject nonfinite values and clamp extreme zoom", () => {
  assert.deepEqual(restoreCamera({ x: Infinity, y: NaN, zoom: 900 }), { x: 0, y: 0, zoom: 8 });
});
test("animated window shadows follow their strips and stay within the desktop clip", () => {
  const source = new Buffer(6, 4), output = new Buffer(20, 14), clip = { x: 0, y: 2, width: 20, height: 10 };
  output.setClearArgs("r", "#c86432", "#6496c8"); output.clearAll();
  for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) source.set(x, y, "X", "#bfc3cc", "#10167d");
  compositeWindow(output, source, { x: 3, y: 3, width: 6, height: 4 }, { x: 13, y: 12, width: 4, height: 2 }, 1, "genie", clip, "#141c47");
  assert.deepEqual(output.get(9, 7), { c: "r", color: "#8c4623", backgroundColor: "#46698c" });
  assert.equal(output.get(3, 3).c, "X");
  for (const visibility of [0, .2, .5, .8]) {
    output.clearAll(); compositeWindow(output, source, { x: 3, y: 3, width: 6, height: 4 }, { x: 13, y: 12, width: 4, height: 2 }, visibility, "genie", clip, "#141c47");
    for (let x = 0; x < 20; x++) for (const y of [0, 1, 12, 13]) assert.deepEqual(output.get(x, y), { c: "r", color: "#c86432", backgroundColor: "#6496c8" });
  }
});

test("neutral shadows preserve glyphs and alpha, stack, and shade their corner only once", () => {
  assert.equal(shadowColor("#C86432"), "#8c4623");
  assert.equal(shadowColor("#C8643280"), "#8c462380");
  assert.equal(shadowColor("#abc"), "#77838f");
  assert.equal(shadowColor("#abc8"), "#77838f88");
  assert.equal(shadowColor("#c86432", 0), "#c86432");
  assert.equal(shadowColor("#c8643280", 1), "#00000080");
  assert.equal(shadowColor(shadowColor("rebeccapurple")), "rgb(from rebeccapurple calc(r * 0.49) calc(g * 0.49) calc(b * 0.49) / alpha)");
  const output = new Buffer(14, 10); output.setClearArgs("R", "#c86432", "#6496c8"); output.clearAll();
  const rect = { x: 3, y: 2, width: 6, height: 4 };
  castWindowShadow(output, rect);
  for (const [x, y] of [[9, 3], [4, 6], [9, 6]]) assert.deepEqual(output.get(x, y), { c: "R", color: "#8c4623", backgroundColor: "#46698c" });
  assert.deepEqual(output.get(4, 3), { c: "R", color: "#c86432", backgroundColor: "#6496c8" });
  castWindowShadow(output, rect);
  for (const [x, y] of [[9, 3], [4, 6], [9, 6]]) assert.deepEqual(output.get(x, y), { c: "R", color: "#623119", backgroundColor: "#314a62" });
});

test("animated exposed-shadow blending agrees with a shifted silhouette oracle without reading covered cells", () => {
  const source = new Buffer(8, 5); source.setClearArgs("X", "#abcdef", "#123456"); source.clearAll();
  const rect = { x: 3.2, y: 3.4, width: 8.7, height: 5.6 }, target = { x: 14.1, y: 12.2, width: 4.2, height: 1.8 };
  for (const style of ["scale", "genie", "opening"]) for (const visibility of [0, .2, .5, .8, 1]) {
    const output = new Buffer(24, 18), mask = new Buffer(24, 18), clip = { x: 2, y: 2, width: 19, height: 14 };
    output.setClearArgs("r", "#c86432", "#6496c8"); output.clearAll();
    compositeWindow(mask, source, rect, target, visibility, style, clip);
    const covered = new Set(), shaded = new Set();
    for (let y = 0; y < mask.height; y++) for (let x = 0; x < mask.width; x++) if (mask.get(x, y).c === "X") covered.add(x + "," + y);
    for (const point of covered) { const [x, y] = point.split(",").map(Number); if (!covered.has((x + 1) + "," + (y + 1)) && x + 1 < clip.x + clip.width && y + 1 < clip.y + clip.height) shaded.add((x + 1) + "," + (y + 1)); }
    let reads = 0; const get = output.get.bind(output); output.get = (...args) => { reads++; return get(...args); };
    compositeWindow(output, source, rect, target, visibility, style, clip, .3);
    assert.equal(reads, shaded.size, style + ": " + visibility);
    for (let y = 0; y < output.height; y++) for (let x = 0; x < output.width; x++) {
      const key = x + "," + y, expected = covered.has(key) ? { c: "X", color: "#abcdef", backgroundColor: "#123456" } : shaded.has(key) ? { c: "r", color: "#8c4623", backgroundColor: "#46698c" } : { c: "r", color: "#c86432", backgroundColor: "#6496c8" };
      assert.deepEqual(get(x, y), expected, `${style}, ${visibility}, ${key}`);
    }
  }
});
