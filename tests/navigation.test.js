import test from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "../src/index.js";
import { preferencesRevision, defaultPreferences, upgradePreferences } from "../src/preferences.js";
import { defaultTypography } from "../src/fonts.js";
import { wheelPixels, wheelZoomFactor } from "../src/view-gestures.js";
import { viewportPoint, viewportZoom, setViewportZoom, panViewport, centerViewport, restoreCamera } from "../computer/viewports.js";
import { compositeWindow } from "../computer/window-manager.js";
import { castWindowShadow, shadowColor, shadowFalloff } from "../src/shadows.js";

test("promoted Computer defaults match the captured local appearance and system preferences", () => {
  const { display, ...settings } = defaultPreferences();
  assert.deepEqual(settings, { theme: "blue", font: "ibm-plex-mono", characterSize: 18, fontWeight: 400,
    motion: true, minimize: "genie", idleEnabled: true, idleSeconds: 15, countdownSeconds: 10 });
  assert.deepEqual({ font: settings.font, size: settings.characterSize, weight: settings.fontWeight }, defaultTypography);
  assert.deepEqual(display, { enabled: true, led: true, ledStrength: .12, ledPitch: 5,
    scanlines: true, scanlineStrength: .08, scanlinePitch: 8, vignette: true, vignetteStrength: .3,
    fisheye: true, fisheyeStrength: .08, bloom: true, bloomStrength: .5, bloomRadius: 6, bloomThreshold: 0, bloomMethod: "svg-glow" });
});

test("preference promotion replaces old settings once without replacing projects or windows", () => {
  const windows = [{ app: "notebook", data: { text: "unsaved" } }], pieces = { sand: { cells: { "2,3": "A" } } };
  const old = { version: 1, preferencesRevision: "playroom-2026-12-01", settings: { theme: "paper", characterSize: 24, display: { enabled: false } }, windows, pieces };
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
test("shadow colors preserve alpha, support short hex and flatten repeated CSS transforms", () => {
  assert.equal(shadowColor("#C86432"), "#8c4623"); assert.equal(shadowColor("#C8643280"), "#8c462380");
  assert.equal(shadowColor("#abc"), "#77838f"); assert.equal(shadowColor("#abc8"), "#77838f88");
  assert.equal(shadowColor("#c86432", 0), "#c86432"); assert.equal(shadowColor("#c8643280", 1), "#00000080");
  assert.equal(shadowColor(shadowColor("rebeccapurple")), "rgb(from rebeccapurple calc(r * 0.49) calc(g * 0.49) calc(b * 0.49) / alpha)");
});

test("all window edges have symmetric, fading shadows that retain glyphs and shade once per object", () => {
  const output = new Buffer(30, 20); output.setClearArgs("R", "#c86432", "#6496c8"); output.clearAll();
  castWindowShadow(output, { x: 8, y: 6, width: 10, height: 5 });
  for (const [a, b] of [[[7, 8], [18, 8]], [[12, 5], [12, 11]], [[6, 4], [19, 12]]]) assert.deepEqual(output.get(...a), output.get(...b));
  const red = (x, y) => parseInt(output.get(x, y).color.slice(1, 3), 16);
  assert.ok(red(7, 8) < red(4, 8)); assert.ok(red(12, 5) < red(12, 4));
  assert.deepEqual(output.get(12, 8), { c: "R", color: "#c86432", backgroundColor: "#6496c8" });
  assert.deepEqual(output.get(1, 1), output.get(12, 8));
  assert.equal(shadowFalloff(0), .3); assert.equal(shadowFalloff(2), 0); assert.equal(shadowFalloff(.5), .253125);
  const before = output.get(7, 8); castWindowShadow(output, { x: 8, y: 6, width: 10, height: 5 });
  assert.equal(output.get(7, 8).c, "R"); assert.ok(red(7, 8) < parseInt(before.color.slice(1, 3), 16));
});

test("animated gradient halos match an independent dense-distance oracle and respect clipping", () => {
  const source = new Buffer(8, 5); source.setClearArgs("X", "#abcdef", "#123456"); source.clearAll();
  const rect = { x: 3.2, y: 3.4, width: 8.7, height: 5.6 }, target = { x: 14.1, y: 12.2, width: 4.2, height: 1.8 };
  const dim = (hex, gain) => "#" + hex.slice(1).match(/../g).map(n => Math.round(parseInt(n, 16) * gain).toString(16).padStart(2, "0")).join("");
  for (const style of ["scale", "genie", "opening"]) for (const visibility of [0, .2, .5, .8, 1]) {
    const output = new Buffer(24, 18), mask = new Buffer(24, 18), clip = { x: 6, y: 5, width: 15, height: 11 };
    output.cellAspect = .5; output.setClearArgs("r", "#c86432", "#6496c8"); output.clearAll();
    compositeWindow(mask, source, rect, target, visibility, style);
    const cells = [], covered = new Set();
    for (let y = 0; y < mask.height; y++) for (let x = 0; x < mask.width; x++) if (mask.get(x, y).c === "X") { cells.push([x, y]); covered.add(x + "," + y); }
    let reads = 0, expectedReads = 0; const get = output.get.bind(output); output.get = (...args) => { reads++; return get(...args); };
    compositeWindow(output, source, rect, target, visibility, style, clip, .3);
    for (let y = 0; y < output.height; y++) for (let x = 0; x < output.width; x++) {
      const inside = x >= clip.x && y >= clip.y && x < clip.x + clip.width && y < clip.y + clip.height;
      let expected = { c: "r", color: "#c86432", backgroundColor: "#6496c8" };
      if (inside && covered.has(x + "," + y)) expected = { c: "X", color: "#abcdef", backgroundColor: "#123456" };
      else if (inside) {
        const distance = Math.min(...cells.map(([sx, sy]) => Math.hypot(Math.max(sx - x - .5, 0, x + .5 - sx - 1) * .5, Math.max(sy - y - .5, 0, y + .5 - sy - 1))));
        if (distance < 2) { const t = 1 - distance / 2, gain = 1 - .3 * t * t * (3 - 2 * t); expected = { c: "r", color: dim("#c86432", gain), backgroundColor: dim("#6496c8", gain) }; expectedReads++; }
      }
      assert.deepEqual(get(x, y), expected, `${style}, ${visibility}, ${x},${y}`);
    }
    assert.equal(reads, expectedReads, "each halo cell is read once");
  }
});
