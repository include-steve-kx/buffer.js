import test from "node:test";
import assert from "node:assert/strict";
import { effectFrame } from "../src/effects.js";
import { themes } from "../src/themes.js";
import { castWindowShadow } from "../src/shadows.js";
import {
  Buffer,
  Pixel,
  Shape,
  Layer,
  LayerStack,
  History,
  Automaton,
  patterns,
  rules,
  parseRLE,
  parseRule,
} from "../src/index.js";
const cells = (a) =>
  [...a.cells.values()].map((c) => `${c.x},${c.y},${c.state}`).sort();
function assertThemeCell(cell, theme, shadowLayers = 0) {
  const palette = new Set(Object.values(theme)), source = cell.shadowSource ?? cell;
  assert.ok(palette.has(source.color));
  assert.ok(source.backgroundColor === undefined || palette.has(source.backgroundColor));
  if (!cell.shadowSource) return;
  assert.ok(shadowLayers > 0, "Only popup shadows may derive darker theme colors");
  assert.equal(cell.c, source.c, "Shadows preserve underlying glyphs");
  const rgb = color => color.slice(1).match(/../g).map(channel => parseInt(channel, 16));
  for (const field of ["color", "backgroundColor"]) {
    const from = rgb(source[field]), to = rgb(cell[field]);
    const gain = to.reduce((sum, n, i) => sum + n * from[i], 0) / from.reduce((sum, n) => sum + n * n, 0);
    for (let i = 0; i < 3; i++) {
      assert.ok(to[i] <= from[i], "Shadows cannot brighten a theme channel");
      assert.ok(Math.abs(to[i] - from[i] * gain) <= 1 + shadowLayers / 2, "Attenuation remains neutral within accumulated rounding");
    }
  }
}
test("10 PRINT writes diagonal cells in sequence and scrolls existing maze lines", () => {
  const width = 40, height = 8, labelExclusions = [{ x: 0, y: 0, width, height }];
  const build = time => effectFrame("ten-print", { time, width, height, theme: themes.blue, labelExclusions });
  const first = build(.1), next = build(.3), scrolled = build(2.1), beforeScroll = build(.8);
  const diagonals = frame => Array.from({ length: width }, (_, x) => frame(x, 0).c).filter(c => c === "/" || c === "\\");
  assert.equal(diagonals(first).length, 20); assert.equal(diagonals(next).length, width);
  assert.ok(new Set(diagonals(next)).size === 2);
  assert.ok(scrolled.maze.scrollY > 0);
  for (let x = 0; x < width; x++) assert.equal(scrolled(x + .5, 0).c, beforeScroll(x + .5, scrolled.maze.scrollY).c);
  assert.equal(diagonals(first).length, 20); // Later frames cannot mutate this snapshot.
  assert.deepEqual(build(2.1).maze, scrolled.maze);
});
test("popup storm keeps spawning after long time jumps with bounded visible windows", () => {
  const build = time => effectFrame("virus", { time, width: 100, height: 44, theme: themes.orchid });
  const early = build(1.7), late = build(1e6), repeated = build(1e6);
  assert.ok(late.totalWindows > early.totalWindows + 1000000);
  assert.equal(late.windows.length, 64); assert.equal(late.windows.at(-1).id, late.totalWindows - 1);
  assert.ok(new Set(late.windows.map(w => w.x + "," + w.y)).size > 20);
  assert.deepEqual(late.windows, repeated.windows);
  for (const w of late.windows) assert.ok(w.x >= 0 && w.y >= 0 && w.x + w.width <= 100 && w.y + w.height <= 44);
  for (let y = 0; y < 44; y++) for (let x = 0; x < 100; x++) assert.deepEqual(late(x + .1, y + .1), repeated(x + .9, y + .9));
});
test("popup windows expand on both axes around an exact fixed center", () => {
  const frames = [0, .03, .08, .16, .3].map(time => effectFrame("virus", { time, width: 120, height: 60, theme: themes.blue }));
  let previous = { width: 0, height: 0 };
  for (const frame of frames) {
    assert.equal(frame.windows.length, 1);
    const w = frame.windows[0];
    assert.equal(w.x + w.width / 2, w.target.x + w.target.width / 2);
    assert.equal(w.y + w.height / 2, w.target.y + w.target.height / 2);
    assert.ok(w.width >= previous.width && w.height >= previous.height);
    assert.deepEqual(w.target, frames[0].windows[0].target);
    previous = w;
  }
  assert.ok(frames[0].windows[0].width < previous.width && frames[0].windows[0].height < previous.height);
  assert.equal(previous.width, previous.target.width); assert.equal(previous.height, previous.target.height);
});
test("popup halos match actual window shadows and preserve text beneath overlapping windows", () => {
  const width = 120, height = 60, theme = themes.blue, aspect = .6;
  const options = { width, height, aspect, theme, labelExclusions: [{ x: 0, y: 0, width, height }] };
  const frame = effectFrame("virus", { ...options, time: .25 }), w = frame.windows[0];
  const reference = new Buffer(width, height); reference.cellAspect = aspect;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) reference.set(x, y, " ", theme.foreground, theme.background);
  castWindowShadow(reference, w);
  let halo = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (x >= w.x && x < w.x + w.width && y >= w.y && y < w.y + w.height) continue;
    const actual = frame(x, y), expected = reference.get(x, y);
    assert.deepEqual([actual.c, actual.color, actual.backgroundColor], [expected.c, expected.color, expected.backgroundColor]);
    if (actual.shadowSource) halo++;
  }
  assert.ok(halo > 0);
  const overlapped = effectFrame("virus", { ...options, time: 4.2 });
  let shadedText = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const cell = overlapped(x, y); assertThemeCell(cell, theme, overlapped.windows.length);
    if (cell.shadowSource && cell.c !== " ") shadedText++;
  }
  assert.ok(shadedText > 0, "Later popup shadows darken earlier window text without erasing it");
});
test("terminal effects remain printable and palette-bound on tiny and fractional grids", () => {
  for (const id of ["ten-print", "virus"]) for (const [width, height] of [[1, 1], [8, 3], [27, 26], [80.4, 25.6]]) {
    const frame = effectFrame(id, { time: 50, width, height, theme: themes.phosphor });
    for (let y = -1; y <= Math.ceil(height); y++) for (let x = -1; x <= Math.ceil(width); x++) {
      const c = frame(x + .5, y + .5); assert.match(c.c, /^[ -~]$/); assertThemeCell(c, themes.phosphor, frame.windows?.length ?? 0);
    }
  }
});
test("popup gibberish animates while equal-time frames stay stable and independent", () => {
  const options = { width: 80, height: 30, theme: themes.blue, labelExclusions: [{ x: 0, y: 0, width: 80, height: 30 }] };
  const first = effectFrame("virus", { ...options, time: 8.08 });
  const snapshot = Array.from({ length: 2400 }, (_, i) => first(i % 80, Math.floor(i / 80)).c).join("");
  const later = effectFrame("virus", { ...options, time: 8.25 });
  assert.notEqual(Array.from({ length: 2400 }, (_, i) => later(i % 80, Math.floor(i / 80)).c).join(""), snapshot);
  assert.equal(Array.from({ length: 2400 }, (_, i) => first(i % 80, Math.floor(i / 80)).c).join(""), snapshot);
});
test("legacy declarative calls, forceDraw, clearing and direct Pixel setters", () => {
  const b = new Buffer(10, 5);
  b.set(1, 2, "A", "red", "blue", true);
  b.set(1, 2, "B");
  assert.equal(b.get(1, 2).c, "A");
  b.clearAll();
  b.set(1, 2, "B");
  assert.equal(b.get(1, 2).c, "B");
  b._dirty.clear();
  b.b[2][1].color = "pink";
  assert.ok(b._dirty.has(2));
  b.writeText(2, 0, "Hi\r\nX");
  assert.equal(b.get(2, 1).c, "X");
  assert.doesNotThrow(() => b.set(-1, -1, "x"));
});
test("ragged shapes pad safely, center correctly, and copy rather than alias pixels", () => {
  const s = new Shape("ABCD\nX");
  assert.equal(s.width, 4);
  assert.equal(s.get(3, 1).c, " ");
  const b = new Buffer(10, 10);
  b.addShape(5, 5, s);
  assert.equal(b.get(3, 4).c, "A");
  s.c[0][0].c = "Z";
  assert.equal(b.get(3, 4).c, "A");
  b.setFromShapePixel(1, 1, s.c[0][0]);
  assert.equal(b.get(1, 1).c, "Z");
});
test("layers compose partial styles, opaque spaces, transparency, visibility and order", () => {
  const stack = new LayerStack(),
    bg = stack.add("bg"),
    top = stack.add("top", { zIndex: 10 });
  bg.set(0, 0, { c: "A", color: "blue", backgroundColor: "white" });
  top.set(0, 0, { color: "red" });
  assert.deepEqual(stack.compose(0, 0), {
    c: "A",
    color: "red",
    backgroundColor: "white",
  });
  top.set(0, 0, " ");
  assert.equal(stack.compose(0, 0).c, " ");
  top.clearCell(0, 0);
  assert.equal(stack.compose(0, 0).c, "A");
  top.set(0, 0, "B");
  top.visible = false;
  assert.equal(stack.compose(0, 0).c, "A");
  top.visible = true;
  top.zIndex = -1;
  assert.equal(stack.compose(0, 0).c, "A");
});
test("sprite spaces preserve lower content and negative world coordinates remain authored", () => {
  const l = new Layer("drawing");
  l.set(-4, -2, "A");
  l.sprite(-4, -2, " B\nCC");
  assert.equal(l.get(-4, -2).c, "A");
  assert.equal(l.get(-3, -2).c, "B");
  l.sprite(0, 0, "AB", { rotation: 1 });
  assert.equal(l.get(0, 1).c, "B");
  const snap = l.snapshot();
  l.clear();
  l.restore(snap);
  assert.equal(l.get(-4, -2).c, "A");
});
test("history groups changes and restores hidden authored cells", () => {
  const l = new Layer("x"),
    h = new History(
      () => l.snapshot(),
      (v) => l.restore(v),
    );
  h.begin();
  l.set(9999, -9999, "A");
  l.set(2, 1, "B");
  h.commit();
  h.undo();
  assert.equal(l.cells.size, 0);
  h.redo();
  assert.equal(l.get(9999, -9999).c, "A");
});
test("Life blinker and pulsar periods; glider translates after four steps", () => {
  for (const [id, period] of [
    ["blinker", 2],
    ["pulsar", 3],
    ["pentadecathlon", 15],
  ]) {
    const a = new Automaton();
    a.stamp(patterns.find((p) => p.id === id).cells, 0, 0);
    const before = cells(a);
    for (let i = 0; i < period; i++) a.step();
    assert.deepEqual(cells(a), before, id);
  }
  const a = new Automaton();
  const p = patterns.find((p) => p.id === "glider").cells;
  a.stamp(p, 1000, -1000);
  for (let i = 0; i < 4; i++) a.step();
  assert.deepEqual(
    cells(a),
    p.map(([x, y]) => `${x + 1001},${y - 999},1`).sort(),
  );
});
test("sparse Life agrees with independent dense oracle across rules and generations", () => {
  for (const id of [
    "life",
    "highlife",
    "seeds",
    "daynight",
    "replicator",
    "lifewithoutdeath",
    "coral",
  ]) {
    const a = new Automaton(id);
    for (let y = -3; y <= 3; y++)
      for (let x = -3; x <= 3; x++)
        if ((((x * 37 + y * 13 + 100) % 7) + 7) % 7 < 3) a.set(x, y, 1);
    let expected = new Set([...a.cells.keys()]);
    const rule = a.rule;
    for (let tick = 0; tick < 4; tick++) {
      const next = new Set();
      for (let y = -8; y <= 8; y++)
        for (let x = -8; x <= 8; x++) {
          let count = 0;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++)
              if ((dx || dy) && expected.has(`${x + dx},${y + dy}`)) count++;
          if (
            (expected.has(`${x},${y}`) ? rule.survival : rule.birth).has(count)
          )
            next.add(`${x},${y}`);
        }
      expected = next;
      a.step();
      assert.deepEqual(
        [...a.cells.keys()].sort(),
        [...expected].sort(),
        `${id}/${tick}`,
      );
    }
  }
});
test("Generations refractory cells cannot fire and expire correctly", () => {
  const a = new Automaton("brian");
  a.set(0, 0, 1);
  a.step();
  assert.equal(a.get(0, 0), 2);
  a.step();
  assert.equal(a.get(0, 0), 0);
  const s = new Automaton("starwars");
  s.set(0, 0, 1);
  s.step();
  assert.equal(s.get(0, 0), 2);
  s.step();
  assert.equal(s.get(0, 0), 3);
  s.step();
  assert.equal(s.get(0, 0), 0);
});
test("Wireworld, elementary rule 90 and Langton ant obey transitions", () => {
  const wire = new Automaton("wireworld");
  for (let x = 0; x < 5; x++) wire.set(x, 0, x === 0 ? 2 : 1);
  wire.step();
  assert.equal(wire.get(0, 0), 3);
  assert.equal(wire.get(1, 0), 2);
  wire.step();
  assert.equal(wire.get(0, 0), 1);
  assert.equal(wire.get(2, 0), 2);
  const row = new Automaton("rule90");
  row.set(0, 0, 1);
  row.step();
  assert.equal(row.get(-1, 1), 1);
  assert.equal(row.get(0, 1), 0);
  assert.equal(row.get(1, 1), 1);
  row.step();
  assert.equal(row.get(-2, 2), 1);
  assert.equal(row.get(2, 2), 1);
  assert.equal(row.get(0, 0), 1);
  const ant = new Automaton("ant");
  for (let i = 0; i < 4; i++) ant.step();
  assert.deepEqual(ant.ant, { x: 0, y: 0, direction: 0 });
  assert.equal(ant.cells.size, 4);
});
test("RLE parses a glider, invalid rules reject before mutation and restore is atomic", () => {
  assert.equal(parseRLE("# comment\nx = 3, y = 3\nbo$2bo$3o!").length, 5);
  assert.throws(() => parseRule("B0/S23"), /B0/);
  assert.throws(() => parseRule("B9/S23"));
  const a = new Automaton();
  a.set(1, 1, 1);
  const snap = a.snapshot();
  assert.throws(() => a.restore({ ...snap, cells: [[null, 2, 1]] }));
  assert.deepEqual(a.snapshot(), snap);
});
test("simulation safety limits fail atomically rather than clipping a generation", () => {
  const a = new Automaton("seeds", { cellLimit: 3 });
  a.set(0, 0);
  a.set(1, 0);
  const before = a.snapshot();
  assert.throws(() => a.step(), /limit/);
  assert.deepEqual(a.snapshot(), before);
});
test("all preset rules parse and the gun has 36 cells and emits a glider", () => {
  for (const r of rules) assert.equal(parseRule(r.id).kind, r.kind);
  const gun = patterns.find((p) => p.id === "gun");
  assert.equal(gun.cells.length, 36);
  const a = new Automaton();
  a.stamp(gun.cells, 0, 0);
  for (let i = 0; i < 30; i++) a.step();
  assert.ok(a.cells.size > 36);
});

test("elementary rules stay sparse across enormous empty gaps", () => {
  const a = new Automaton("rule90");
  a.set(-1_000_000_000, 0);
  a.set(1_000_000_000, 0);
  a.step();
  assert.equal(a.cells.size, 6);
  assert.equal(a.get(-1_000_000_001, 1), 1);
  assert.equal(a.get(1_000_000_001, 1), 1);
  const bounded = new Automaton("rule90", { candidateLimit: 2 });
  bounded.set(0, 0);
  const before = bounded.snapshot();
  assert.throws(() => bounded.step(), /candidate limit/);
  assert.deepEqual(bounded.snapshot(), before);
});

test("continuous camera zoom preserves the pointer anchor without quantization", async () => {
  const { WorldCamera } = await import("../src/camera2d.js");
  const camera = new WorldCamera({ x: -4.37, y: 17.83, zoom: 1.137 });
  camera.setBounds({ x: 0, y: 2, width: 200, height: 57 });
  const before = camera.screenToWorld(63.313, 24.91);
  camera.zoomAt(1.138, 63.313, 24.91);
  const after = camera.screenToWorld(63.313, 24.91);
  assert.ok(Math.abs(before.x - after.x) < 1e-10);
  assert.ok(Math.abs(before.y - after.y) < 1e-10);
  assert.equal(camera.zoom, 1.138);
  for (let i = 0; i < 100; i++) {
    camera.zoomAt(camera.zoom * 1.01, 63.313, 24.91);
    camera.zoomAt(camera.zoom / 1.01, 63.313, 24.91);
  }
  assert.ok(Math.abs(camera.screenToWorld(63.313, 24.91).x - before.x) < 1e-8);
});
test("camera transforms invert at fractional centers and pan by exact screen distance", async () => {
  const { WorldCamera } = await import("../src/camera2d.js");
  for (const zoom of [0.25, 0.7, 1, 1.73, 8]) {
    const c = new WorldCamera({ x: 123.4, y: -89.7, zoom });
    c.setBounds({ x: 0, y: 2, width: 183, height: 57 });
    const w = c.screenToWorld(71.5, 18.25);
    const p = c.worldToScreen(w.x, w.y);
    assert.ok(Math.abs(p.x - 71.5) < 1e-9);
    assert.ok(Math.abs(p.y - 18.25) < 1e-9);
    c.panScreen(13.7, -4.2);
    const next = c.worldToScreen(w.x, w.y);
    assert.ok(Math.abs(next.x - p.x - 13.7) < 1e-9);
    assert.ok(Math.abs(next.y - p.y + 4.2) < 1e-9);
  }
});

test("software 3D presets rasterize animated geometry into finite character frames", async () => {
  const { software3dEffects, software3dFrame } = await import(
    "../src/software3d.js"
  );
  const { themes } = await import("../src/themes.js");
  for (const { id } of software3dEffects) {
    const sample = (t) => {
      const f = software3dFrame(id, {
        time: t,
        width: 100,
        height: 50,
        aspect: 0.6,
        theme: themes.blue,
      });
      let s = "";
      for (let y = 0; y < 50; y++)
        for (let x = 0; x < 100; x++) {
          const p = f(x, y);
          assert.equal(p.c.length, 1);
          assert.ok(p.color);
          s += p.c;
        }
      return s;
    };
    const a = sample(0),
      b = sample(2.3);
    assert.ok(a.replace(/ /g, "").length > 40, id);
    assert.notEqual(a, b, id);
  }
});
test("art import preserves indentation and tab stops, decodes CP437, strips controls and rejects oversized / wide artwork", async () => {
  const { parseAsciiAsset, decodeAsciiFile } = await import(
    "../src/ascii-assets.js"
  );
  const a = parseAsciiAsset("  +\r\n\t|\x1b[31mX\x1b[0m\r\n", {
    name: "Test",
    source: "Artist / archive",
  });
  assert.equal(a.art, "  +\n        |X");
  assert.equal(a.width, 10);
  assert.equal(a.source, "Artist / archive");
  assert.equal(a.ansiStripped, true);
  assert.equal(decodeAsciiFile(new Uint8Array([0xda, 0xc4, 0xbf])), "┌─┐");
  assert.throws(() => parseAsciiAsset("X".repeat(513)), /512/);
  assert.throws(() => parseAsciiAsset("漢"), /single-width/);
  assert.throws(() => parseAsciiAsset("e\u0301"), /single-width/);
});
test("RLE document keeps rule metadata and multi-state runs without reinterpretation", async () => {
  const { parseRLEDocument } = await import("../src/automata.js");
  assert.deepEqual(
    parseRLEDocument("#N Clock\nx = 4, y = 1, rule = Wireworld\nAB2C!"),
    {
      name: "Clock",
      rule: "wireworld",
      comments: "",
      cells: [
        [0, 0, 1],
        [1, 0, 2],
        [2, 0, 3],
        [3, 0, 3],
      ],
    },
  );
  assert.equal(parseRLEDocument("3pA!").cells.length, 3);
  assert.equal(parseRLEDocument("3pA!").cells[2][2], 25);
  assert.throws(
    () => parseRLEDocument("x = 1,y = 1,rule = LifeHistory\no!"),
    /Use B3/,
  );
  assert.throws(() => parseRLEDocument("60001o!"), /60,000/);
  assert.throws(() => parseRLEDocument("12"), /Incomplete/);
});
test("machine clock really cycles and a Wireworld junction sends a pulse down each branch", async () => {
  const { machines } = await import("../src/machines.js");
  const clock = machines.find((m) => m.id === "wire-clock"),
    a = new Automaton(clock.rule);
  a.stamp(clock.cells, 0, 0);
  const sorted = () =>
    JSON.stringify(
      [...a.cells.values()].sort((a, b) => a.y - b.y || a.x - b.x),
    );
  const before = sorted();
  for (let i = 0; i < 68; i++) a.step();
  assert.equal(sorted(), before);
  const fan = machines.find((m) => m.id === "wire-fanout"),
    b = new Automaton(fan.rule);
  b.stamp(fan.cells, 0, 0);
  let horizontal = false,
    vertical = false;
  for (let i = 0; i < 40; i++) {
    b.step();
    for (const p of b.cells.values())
      if (p.state === 2) {
        if (p.x >= 25) horizontal = true;
        if (p.y >= 5) vertical = true;
      }
  }
  assert.equal(horizontal, true);
  assert.equal(vertical, true);
  const collision = machines.find((m) => m.id === "life-collision"),
    c = new Automaton("life");
  c.stamp(collision.cells, 0, 0);
  for (let i = 0; i < 60; i++) c.step();
  assert.equal(c.cells.size, 0);
});

test("programmable text effects retain exact glyphs at fractional world samples", async () => {
  const { effectFrame } = await import("../src/effects.js");
  const { themes } = await import("../src/themes.js");
  for (const id of ["type", "rain"]) {
    const f = effectFrame(id, {
      time: 2,
      width: 150,
      height: 40,
      theme: themes.blue,
      text: "A",
    });
    let count = 0;
    for (let y = 0; y < 40; y++)
      for (let x = 0; x < 150; x++) {
        const p = f(x + 0.5, y + 0.5);
        if (p.backgroundColor === themes.blue.highlightBackground) continue;
        assert.ok(["A", " "].includes(p.c), id);
        if (p.c === "A") count++;
      }
    assert.ok(count > 20);
  }
});

test("every effect has opaque readable callouts using only the selected theme", async () => {
  const { effects, effectFrame } = await import("../src/effects.js");
  const { themes } = await import("../src/themes.js");
  for (const theme of Object.values(themes))
    for (const { id } of effects) {
      const frame = effectFrame(id, { time: 1.7, width: 100, height: 44, aspect: 0.6, theme });
      assert.ok(frame.labels.length > 0, id);
      for (const label of frame.labels) {
        assert.ok(label.text.trim().length > 0, id);
        assert.ok(label.x >= 0 && label.x + label.width <= 100 && label.y >= 0 && label.y < 44, id);
        for (let i = 0; i < label.width; i++) {
          const cell = frame(label.x + i + 0.5, label.y + 0.5);
          assert.equal(cell.color, theme.highlightForeground, id);
          assert.equal(cell.backgroundColor, theme.highlightBackground, id);
          assert.equal(cell.c, (" " + label.text + " ")[i], id);
        }
      }
      for (let y = 0; y < 44; y++)
        for (let x = 0; x < 100; x++) {
          const cell = frame(x + 0.5, y + 0.5);
          assertThemeCell(cell, theme, id === "virus" ? frame.windows.length : 0);
        }
    }
});
test("XYZ axes retain all axis labels and deterministic probes appear and expire", async () => {
  const { effectFrame } = await import("../src/effects.js");
  const { themes } = await import("../src/themes.js");
  const build = (time) => effectFrame("axes3d", { time, width: 150, height: 44, theme: themes.blue });
  const first = build(1.7), repeated = build(1.7), later = build(10.2);
  assert.deepEqual(first.labels, repeated.labels);
  assert.deepEqual(first.labels.filter((l) => l.kind === "axis").map((l) => l.data.axis), ["X", "Y", "Z"]);
  const points = (frame) => frame.labels.filter((l) => l.kind === "point");
  assert.ok(points(first).length > 0);
  assert.ok(points(later).length > 0);
  assert.notDeepEqual(points(first).map((l) => l.data.id), points(later).map((l) => l.data.id));
  for (const point of points(first)) {
    assert.equal(point.data.position.length, 3);
    assert.ok(point.data.position.every(Number.isFinite));
    assert.ok(point.data.age >= 0.6 && point.data.age <= 5.8);
    assert.ok(point.text.includes(point.data.position.join(",")));
  }
});
test("globe cities follow the visible hemisphere and compact labels stay in bounds", async () => {
  const { effects, effectFrame } = await import("../src/effects.js");
  const { themes } = await import("../src/themes.js");
  const cityNames = [];
  for (const time of [0, 3, 8, 15]) {
    const frame = effectFrame("sphere3d", { time, width: 100, height: 44, theme: themes.blue });
    const cities = frame.labels.filter((l) => l.kind === "city");
    assert.ok(cities.length > 0);
    for (const label of cities) {
      assert.equal(label.text, label.data.city);
      assert.ok(label.data.normal[2] < -2.1 / 7 - 0.03);
    }
    cityNames.push(cities.map((l) => l.text).join(","));
  }
  assert.ok(new Set(cityNames).size > 1);
  for (const { id } of effects) {
    const frame = effectFrame(id, { time: 1.7, width: 27, height: 26, theme: themes.blue });
    assert.ok(frame.labels.length > 0, id);
    for (const label of frame.labels) {
      assert.ok(label.x >= 0 && label.x + label.width <= 27 && label.y >= 0 && label.y < 26, id);
      assert.equal(frame(label.x + 0.5, label.y + 0.5).backgroundColor, themes.blue.panel, id);
    }
  }
});
test("axis callouts avoid a compact toolbar without hiding axis names or truncating coordinates", async () => {
  const { effectFrame } = await import("../src/effects.js");
  const { themes } = await import("../src/themes.js");
  const obstacle = { x: 1, y: 4, width: 7, height: 15 };
  const frame = effectFrame("axes3d", { time: 0, width: 27, height: 26, aspect: 0.46, theme: themes.blue, labelExclusions: [obstacle] });
  assert.deepEqual(frame.labels.filter((l) => l.kind === "axis").map((l) => l.text), ["X", "Y", "Z"]);
  assert.equal(frame.labels.filter((l) => l.kind === "point").length, 3);
  for (const label of frame.labels) {
    assert.ok(!label.text.includes("..."));
    for (let i = 0; i < label.width; i++) {
      const x = label.x + i, y = label.y;
      assert.ok(x < obstacle.x || x >= obstacle.x + obstacle.width || y < obstacle.y || y >= obstacle.y + obstacle.height);
      assert.equal(frame(x + 0.5, y + 0.5).c, (" " + label.text + " ")[i]);
    }
  }
});
