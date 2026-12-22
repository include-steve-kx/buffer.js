import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fonts, fontById, defaultTypography, resolveTypography, restoredTypography, terminalGlyphs } from "../src/fonts.js";
import { TypographyController } from "../src/typography.js";
import { WindowManager } from "../computer/window-manager.js";

const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
test("all bundled font stacks cover the actual terminal repertoire at one advance per cell", () => {
  const base = new URL("../public/fonts/", import.meta.url), manifest = JSON.parse(readFileSync(new URL("manifest.json", base)));
  for (const asset of manifest) {
    const data = readFileSync(new URL(asset.file, base));
    assert.equal(createHash("sha256").update(data).digest("hex"), asset.sha256, asset.file);
    assert.equal(data.length, asset.bytes); assert.ok(data.length < 80000, "Fonts remain small, individually loaded assets");
  }
  for (const font of fonts) for (const weight of font.weights) {
    const files = [font.files[weight], font.supplement?.files[weight]].filter(Boolean);
    const assets = files.map(file => { const asset = manifest.find(a => a.file === file); assert.ok(asset, file); return asset; });
    const expected = assets[0].glyphs[77] / assets[0].unitsPerEm;
    for (const glyph of terminalGlyphs) {
      const asset = assets.find(a => a.glyphs[glyph.codePointAt(0)] !== undefined); assert.ok(asset, font.name + ": " + glyph);
      assert.ok(Math.abs(asset.glyphs[glyph.codePointAt(0)] / asset.unitsPerEm - expected) < 1e-9, font.name + ": " + glyph);
    }
  }
});
test("font settings validate strictly while old or unknown saved settings restore safely", () => {
  assert.deepEqual(defaultTypography, { font: "ibm-plex-mono", size: 18, weight: 400 });
  assert.deepEqual(restoredTypography({}), defaultTypography);
  assert.deepEqual(restoredTypography({ font: "ibm-vga", fontWeight: 400 }), { font: "turret-road", size: 18, weight: 300 });
  assert.deepEqual(restoredTypography({ font: "turret-road", fontWeight: 600, characterSize: 20 }), { font: "turret-road", size: 20, weight: 300 });
  assert.equal(restoredTypography({ font: "future-font", fontWeight: 700 }).font, "ibm-plex-mono");
  assert.equal(resolveTypography({ font: "turret-road" }, { font: "ibm-plex-mono", size: 16, weight: 600 }).weight, 300);
  for (const patch of [{ font: "__proto__" }, { font: "unknown" }, { font: "turret-road", weight: 600 }, { size: NaN }, { size: 9 }, { size: 25 }, { weight: "300" }]) assert.throws(() => resolveTypography(patch));
  assert.equal(fontById("constructor"), undefined);
});
test("article terminal families expose genuine weights and safe family defaults", () => {
  for (const id of ["vt323", "source-code-pro", "dejavu-sans-mono", "liberation-mono", "hack", "victor-mono", "victor-mono-italic", "fantasque-sans-mono", "jetbrains-mono", "inconsolata"]) {
    const font = fontById(id);
    assert.ok(font, id); assert.ok(Object.isFrozen(font.weights));
    assert.deepEqual(Object.keys(font.files).map(Number), font.weights);
    assert.equal(restoredTypography({ font: id }).font, id);
    assert.equal(resolveTypography({ font: id }).weight, 400);
  }
  assert.equal(resolveTypography({ font: "source-code-pro", weight: 900 }).weight, 900);
  assert.equal(resolveTypography({ font: "hack" }, { font: "source-code-pro", size: 18, weight: 900 }).weight, 400);
  assert.equal(resolveTypography({ font: "vt323" }, { font: "hack", size: 18, weight: 700 }).weight, 400);
  assert.throws(() => resolveTypography({ font: "vt323", weight: 300 }));
  assert.equal(fontById("ibm-vga"), undefined);
});
test("rapid typography requests merge desired fields and only the latest result commits", async () => {
  const pending = [], committed = [];
  const controller = new TypographyController({ prepare: value => { const d = deferred(); pending.push({ value, ...d }); return d.promise; }, commit: value => committed.push(value) });
  const a = controller.set({ font: "iosevka-fixed" }), b = controller.set({ size: 20 }), c = controller.set({ weight: 700 });
  pending[2].resolve({ width: 10, height: 25 }); await c;
  pending[0].resolve({}); pending[1].reject(Error("Old failed request"));
  assert.equal(await a, null); assert.equal(await b, null);
  assert.deepEqual(committed, [{ font: "iosevka-fixed", size: 20, weight: 700 }]);
  assert.equal(controller.error, ""); assert.equal(controller.pending, false);
});
test("failed font requests preserve committed settings, reset desired state and allow retries", async () => {
  let failed = true, commits = 0;
  const controller = new TypographyController({ prepare: async value => { if (value.font === "iosevka-fixed" && failed) throw Error("Network failed"); return { width: 9.6, height: 21 }; }, commit: () => commits++ });
  await controller.set({}); const before = controller.current;
  await assert.rejects(controller.set({ font: "iosevka-fixed", size: 24 }), /Choose it again to retry/);
  assert.deepEqual(controller.current, before); assert.deepEqual(controller.requested, before); assert.equal(commits, 1);
  failed = false; await controller.set({ font: "iosevka-fixed" }); assert.equal(controller.current.size, 18); assert.equal(commits, 2);
});
test("unchanged selections do no extra work and cancel an older pending selection", async () => {
  const d = deferred(); let prepares = 0, commits = 0;
  const controller = new TypographyController({ prepare: value => { prepares++; return value.font === "iosevka-fixed" ? d.promise : Promise.resolve({ width: 9.6, height: 21 }); }, commit: () => commits++ });
  await controller.set({}); const old = controller.set({ font: "iosevka-fixed" }); await controller.set({ font: "ibm-plex-mono" });
  d.resolve({}); assert.equal(await old, null); await controller.set({});
  assert.equal(prepares, 2); assert.equal(commits, 1); assert.equal(controller.pending, false);
});
test("composition gates and disposal cannot commit a completed obsolete request", async () => {
  const gate = deferred(); let commits = 0;
  const controller = new TypographyController({ prepare: async () => ({}), beforeCommit: () => gate.promise, commit: () => commits++ });
  const pending = controller.set({ font: "iosevka-fixed" }); await Promise.resolve(); controller.dispose(); gate.resolve();
  assert.equal(await pending, null); assert.equal(commits, 0); assert.equal(await controller.set({}), null);
});
test("invalid requests leave a valid pending font selection intact", async () => {
  const d = deferred(), controller = new TypographyController({ prepare: () => d.promise });
  const pending = controller.set({ font: "iosevka-fixed" }); await assert.rejects(controller.set({ size: -1 }));
  d.resolve({}); await pending; assert.equal(controller.current.font, "iosevka-fixed");
});
test("window preferences survive smaller grids, maximize, minimize and deliberate manual resizing", () => {
  const large = { x: 0, y: 2, width: 150, height: 42 }, small = { ...large, width: 45, height: 20 };
  const manager = new WindowManager(large, { reducedMotion: true }), data = { text: "unsaved" };
  const win = manager.create("notebook", data, { animate: false, bounds: { x: 60, y: 8, width: 80, height: 30 } });
  const original = { ...win.bounds }; manager.setArea(small); manager.minimize(win); manager.setArea(large);
  assert.deepEqual(win.bounds, original); assert.equal(win.minimized, true); assert.equal(win.data, data);
  manager.restore(win); manager.setArea(small); manager.maximize(win); manager.setArea(large); manager.maximize(win);
  assert.deepEqual(win.bounds, original);
  manager.setArea(small); win.bounds = { x: 2, y: 3, width: 30, height: 12 }; manager.setArea(large);
  assert.deepEqual(win.bounds, { x: 2, y: 3, width: 30, height: 12 });
});
