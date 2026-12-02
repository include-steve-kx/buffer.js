import test from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "../src/index.js";
import { preferencesRevision, defaultPreferences, upgradePreferences } from "../src/preferences.js";
import { wheelPixels, wheelZoomFactor } from "../src/view-gestures.js";
import { viewportPoint, viewportZoom, setViewportZoom, panViewport, centerViewport, restoreCamera } from "../computer/viewports.js";
import { compositeWindow } from "../computer/window-manager.js";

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
  for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) source.set(x, y, "X", "#bfc3cc", "#10167d");
  compositeWindow(output, source, { x: 3, y: 3, width: 6, height: 4 }, { x: 13, y: 12, width: 4, height: 2 }, 1, "genie", clip, "#141c47");
  assert.equal(output.get(9, 7).backgroundColor, "#141c47");
  assert.equal(output.get(3, 3).c, "X");
  for (const visibility of [0, .2, .5, .8]) {
    output.clearAll(); compositeWindow(output, source, { x: 3, y: 3, width: 6, height: 4 }, { x: 13, y: 12, width: 4, height: 2 }, visibility, "genie", clip, "#141c47");
    for (let x = 0; x < 20; x++) for (const y of [0, 1, 12, 13]) assert.equal(output.get(x, y).c, " ");
  }
});
