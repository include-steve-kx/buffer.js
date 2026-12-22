import test from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "../src/index.js";
import { VirtualFileSystem, MemoryFiles, normalizePath } from "../computer/filesystem.js";
import { Shell, tokenize } from "../computer/terminal/shell.js";
import { IdleController } from "../computer/idle.js";
import { LoginScreen, loginLayout, paintWakeHint } from "../computer/login.js";
import { ComputerUI } from "../computer/text-ui.js";
import { themes } from "../src/themes.js";
import { WindowManager, compositeWindow } from "../computer/window-manager.js";
import { createDrawing, drawingSnapshot, restoreDrawing } from "../computer/drawing.js";
import { calculate, compileExpression, monthCells, dateKey, shiftMonth } from "../computer/utility-models.js";
import { dockGeometry, appIcons } from "../computer/icons.js";
import { DockMotion } from "../computer/dock-motion.js";
import { rasterIcon, iconText, iconColor } from "../computer/icon-raster.js";
import { audioUrl } from "../computer/media.js";
import { sprites } from "../src/sprites.js";
import { desktopSearch, isSearchShortcut, menuDateTime, menuRightLayout } from "../computer/desktop-search.js";
import { drawingLayout } from "../computer/drawing-ui.js";
const disk = async () => { const fs = new VirtualFileSystem({ adapter: new MemoryFiles() }); await fs.ready; return fs; };

test("sign-in expands, validates transient fields, collapses and relocks without losing the username", async () => {
  let now = 364;
  const login = new LoginScreen(undefined, { now: () => now }); login.open(100);
  assert.equal(login.username, "admin"); assert.equal(login.password, "");
  assert.equal(login.visibility(100), 0); assert.equal(login.visibility(230), .5);
  assert.equal(await login.submit(), false);
  login.tick(360); assert.equal(login.state, "ready");
  login.username = "   "; assert.equal(await login.submit(), false); assert.match(login.error, /username/);
  login.username = "a\nb"; assert.equal(await login.submit(), false);
  login.username = "nobody"; assert.equal(await login.submit(), false); assert.match(login.error, /Incorrect/);
  login.username = " admin "; assert.equal(await login.submit(), true);
  assert.equal(login.state, "closing"); assert.equal(login.visibility(464), .5);
  assert.equal(await login.submit(), false);
  login.tick(564); assert.equal(login.active, false);
  login.open(1000); assert.equal(login.active, true); assert.equal(login.username, "admin");
  login.tick(1000, true); assert.equal(login.state, "ready");
  now = 1001; await login.submit(); login.tick(1001, true); assert.equal(login.active, false);
  login.dispose();
});

test("login and wake hint stay centered, clipped and use opaque existing palette roles", () => {
  for (const cols of [1, 12, 22, 27, 40, 151]) for (const rows of [1, 8, 14, 43]) {
    const buffer = new Buffer(cols, rows), ui = new ComputerUI(buffer), theme = themes["blue-white"] ?? Object.values(themes)[0];
    ui.begin(theme, null); paintWakeHint(ui);
    const cells = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (buffer.get(x, y)?.backgroundColor === theme.panel) cells.push({ x, y });
    assert.ok(cells.length > 0);
    const left = Math.min(...cells.map(c => c.x)), right = Math.max(...cells.map(c => c.x));
    assert.ok(Math.abs(left - (cols - 1 - right)) <= 1);
    const rect = loginLayout(cols, rows);
    if (rect) { assert.ok(Math.abs(rect.x - (cols - rect.x - rect.width)) <= 1); assert.equal(rect.y, Math.floor((rows - rect.height) / 2)); }
    buffer.dispose();
  }
});

test("passwords are masked in composed cells and login controls exist only at full expansion", async () => {
  const login = new LoginScreen({ username: "admin", hasPassword: true }), buffer = new Buffer(80, 40), ui = new ComputerUI(buffer);
  ui.begin(Object.values(themes)[0], null); login.open(0); login.password = "private-password";
  login.paint(ui, 130, () => {}); assert.equal(ui.controls().length, 0);
  ui.begin(Object.values(themes)[0], null); login.tick(260); login.paint(ui, 260, () => {});
  assert.deepEqual(ui.controls().map(r => r.id), ["login-user", "login-back", "login-submit"]);
  await login.submit(); login.tick(260, true);
  ui.begin(Object.values(themes)[0], null); login.paint(ui, 260, () => {});
  assert.deepEqual(ui.controls().map(r => r.id), ["login-user", "login-password", "login-password-visibility", "login-back", "login-submit"]);
  assert.ok(buffer.text().includes("****************")); assert.ok(!buffer.text().includes("private-password"));
  ui.controls().find(r => r.id === "login-password-visibility").action();
  ui.begin(Object.values(themes)[0], null); login.paint(ui, 260, () => {});
  assert.ok(buffer.text().includes("private-password"));
  const field = ui.controls().find(r => r.id === "login-password"), enter = ui.controls().find(r => r.id === "login-submit");
  assert.equal(enter.y - field.y - 1, 1);
  login.dispose(); buffer.dispose();
});

test("reopening login discards an in-flight verification result", async () => {
  const login = new LoginScreen(); login.open(0); login.tick(260);
  const pending = login.submit(); login.open(300);
  assert.equal(await pending, false); assert.equal(login.state, "opening"); login.dispose();
});

test("focused login text uses a readable existing palette role in the paper theme", async () => {
  const login = new LoginScreen({username: "admin", hasPassword: true}), buffer = new Buffer(80, 40), ui = new ComputerUI(buffer);
  ui.begin(themes.paper, null); ui.focus = "login-password";
  login.open(0); login.tick(260); await login.submit(); login.tick(260, true); login.paint(ui, 260, () => {});
  const field = ui.controls().find(r => r.id === "login-password"), cell = buffer.get(field.x + 1, field.y);
  assert.equal(cell.color, themes.paper.inputForeground); assert.equal(cell.backgroundColor, themes.paper.inputBackground);
  login.dispose(); buffer.dispose();
});

test("desktop search ranks exact apps/files, matches multiple words and bounds results without mutating files", () => {
  const apps = [{ id: "draw", name: "Draw", description: "Paint characters" }, { id: "notebook", name: "Notebook", description: "Write notes" }];
  const entries = new Map([["/Home", { type: "dir" }], ["/Home/Draft note.txt", { type: "file", content: "private document" }]]);
  const before = structuredClone([...entries]);
  assert.equal(desktopSearch("draw", apps, entries)[0].app, "draw");
  assert.equal(desktopSearch("draft note", apps, entries)[0].path, "/Home/Draft note.txt");
  assert.equal(desktopSearch("paint", apps, entries)[0].app, "draw");
  assert.deepEqual(desktopSearch("private document", apps, entries), []); // Names/paths, not document contents.
  assert.deepEqual(desktopSearch("no match", apps, entries), []);
  assert.equal(desktopSearch("fullscreen", apps, entries, [{ id: "fullscreen", name: "Toggle fullscreen" }])[0].action, "fullscreen");
  assert.equal(desktopSearch("", Array.from({ length: 150 }, (_, i) => ({ id: "app" + i, name: "App " + i })), []).length, 100);
  assert.deepEqual([...entries], before);
});
test("search shortcut keeps common commands, repeat, IME and AltGraph combinations separate", () => {
  const event = { ctrlKey: true, altKey: true, shiftKey: true, code: "KeyK", key: "K" };
  assert.equal(isSearchShortcut(event), true);
  assert.equal(isSearchShortcut({ ...event, key: "" }), true); // Physical key survives Option text.
  for (const change of [{ ctrlKey: false }, { altKey: false }, { shiftKey: false }, { metaKey: true }, { repeat: true }, { isComposing: true }, { getModifierState: () => true }]) assert.equal(isSearchShortcut({ ...event, ...change }), false);
  assert.equal(isSearchShortcut({ ctrlKey: true, key: "k" }), false);
  assert.equal(isSearchShortcut({ metaKey: true, code: "Space", key: " " }), false);
});
test("menu date includes weekday, month/day/time and reserves separate search/overflow targets", () => {
  const date = new Date(2026, 11, 2, 9, 5);
  assert.deepEqual(menuDateTime(date), { full: "Wed Dec 2 09:05", compact: "Wed 12/2 09:05", time: "09:05" });
  for (const cols of [25, 27, 40, 59, 150]) {
    const layout = menuRightLayout(cols, new Date(2026, 11, 31, 23, 59));
    assert.ok(layout.menuEnd >= 3); assert.ok(layout.clock.x >= layout.menuEnd);
    assert.ok(layout.clock.x + layout.clock.width <= layout.search.x); assert.equal(layout.search.x + layout.search.width, cols);
    assert.match(layout.clock.text, /^Thu Dec 31 23:59$/);
  }
});
test("Draw overlays retain a full canvas, bounded left tools and compact top commands at small sizes", () => {
  for (const width of [23, 27, 50, 100]) for (const height of [7, 10, 15, 22, 40]) {
    const r = { x: 1, y: 2, width, height }, layout = drawingLayout(r);
    assert.deepEqual(layout.canvas, r); assert.equal(layout.help, undefined);
    assert.ok(layout.dock.x + layout.dock.width < r.x + width); assert.ok(layout.dock.y + layout.dock.height <= r.y + height);
    for (const command of layout.commands) { assert.equal(command.y, r.y); assert.ok(command.x + command.width <= r.x + width); }
    if (layout.more) assert.ok(layout.more.x + layout.more.width <= r.x + width);
    if (layout.completeTools) assert.equal(layout.toolCount, 5);
  }
});

test("calculator precedence, scientific functions and graph values follow independent numeric fixtures", () => {
  for (const [expression, result] of [["2+3*4", "14"], ["2^3^2", "512"], ["-2^2", "-4"], ["2^-2", "0.25"], ["sqrt(9)+sin(pi/2)", "4"], ["min(2,max(3,4))", "2"], ["1e-3 + .999", "1"]]) assert.equal(calculate(expression), result);
  const f = compileExpression("x^2-2*x+1"); for (const x of [-3, 0, 1, 4]) assert.equal(f(x), (x - 1) ** 2);
  assert.ok(Math.abs(compileExpression("cos(x)")(Math.PI) + 1) < 1e-12);
});
test("arithmetic rejects host syntax, invalid domains and excessive expressions", () => {
  for (const source of ["window.alert(1)", "constructor()", "sqrt(-1)", "1/0", "sin(", "2 3", "min(2)", "1e309", "x+1", "(".repeat(40) + "1" + ")".repeat(40)]) assert.throws(() => calculate(source));
  assert.throws(() => compileExpression("1+".repeat(300)), /512/);
});
test("calendar handles leap years, Monday alignment and month rollover without losing selection", () => {
  const leap = monthCells(2024, 1); assert.equal(leap.filter(Boolean).length, 29); assert.equal(leap[3], 1); assert.equal(leap[31], 29);
  assert.equal(monthCells(2100, 1).filter(Boolean).length, 28);
  const d = { year: 2024, month: 0, day: 31 }; shiftMonth(d, 1); assert.deepEqual(d, { year: 2024, month: 1, day: 29 });
  shiftMonth(d, -2); assert.deepEqual(d, { year: 2023, month: 11, day: 29 }); assert.equal(dateKey(d.year, d.month, d.day), "2023-12-29");
});
test("all 47 sprites have deliberately compact silhouettes and Dock hover stays inside the viewport", () => {
  assert.equal(sprites.length, 47);
  for (const s of sprites) {
    const old = s.originalArt.split("\n"), tiny = s.art.split("\n");
    assert.ok(tiny.length <= Math.ceil(old.length / 2), s.id + " height");
    assert.ok(Math.max(...tiny.map(l => l.length)) <= Math.ceil(Math.max(...old.map(l => l.length)) / 2), s.id + " width");
    assert.match(s.art, /[^\s]/);
  }
  const apps = Object.keys(appIcons).map(id => ({ id }));
  for (const cols of [25, 27, 40, 59, 150]) for (const hover of [null, ...Object.keys(appIcons)]) {
    const d = dockGeometry(apps, cols, 40, 0, hover);
    assert.ok(d.x >= 0 && d.x + d.width <= cols); assert.equal(d.height, d.slots.some(s => s.expanded) ? 7 : 5);
    for (const slot of d.slots) assert.ok(slot.x >= d.x && slot.x + slot.width <= d.x + d.width);
  }
});
test("all app icons have one large source and survive computed half-size sampling", () => {
  assert.equal(Object.keys(appIcons).length, 42);
  for (const [id, art] of Object.entries(appIcons)) {
    assert.equal(typeof art, "string", id);
    assert.equal(art.split("\n").length, 4, id);
    // At 1:1 the original characters and their positions must be unchanged.
    assert.equal(iconText(art, 1), art.split("\n").map(l => l.trimEnd()).join("\n"), id);
    const small = iconText(art, .5).split("\n");
    assert.equal(small.length, 2); assert.match(small.join(""), /\S/, id);
    assert.ok(Math.max(...small.map(l => l.length)) <= Math.ceil(Math.max(...art.split("\n").map(l => l.length)) / 2), id);
  }
});
test("fractional icon sampling blends edge coverage and retains ragged whitespace and glyphs", () => {
  const r = rasterIcon("A ", 1, .25, .5);
  assert.equal(r.width, 2); assert.equal(r.height, 1);
  const a = r.cells.filter(s => s.c === "A");
  assert.equal(a.length, 4);
  assert.deepEqual(a.map(s => s.coverage), [.375, .125, .375, .125]);
  assert.equal(a.reduce((sum, s) => sum + s.coverage, 0), 1);
  assert.ok(r.cells.every(s => s.backgroundCoverage >= 0 && s.backgroundCoverage <= 1));
  assert.equal(iconText("A\n B", 1), "A\n B");
  assert.equal(iconText("    \n    "), "");
  assert.equal(iconColor("#000000", "#ffffff", .5), "#808080");
  for (const scale of [0, -1, NaN, Infinity, 1.1]) assert.throws(() => rasterIcon("X", scale));
});
test("Dock motion is time-based, reversible and settles without continuing work", () => {
  const m = new DockMotion(), ids = ["files", "code"];
  m.tick("files", ids, 0); assert.equal(m.get("files"), 0); assert.equal(m.active, true);
  m.tick("files", ids, 55); assert.equal(m.get("files"), 1 - .75 ** 3);
  const at55 = m.get("files"); m.tick("code", ids, 55); assert.equal(m.get("files"), at55);
  m.tick("code", ids, 100); assert.ok(m.get("files") < at55); assert.ok(m.get("code") > 0);
  const at100 = m.get("files"); m.tick("files", ids, 100); assert.equal(m.get("files"), at100);
  m.tick("files", ids, 500); assert.equal(m.get("files"), 1); assert.equal(m.get("code"), 0); assert.equal(m.active, false);
  m.tick(null, ids, 500); m.tick(null, ids, 580); assert.equal(m.get("files"), .125);
  m.tick(null, ids, 660); assert.equal(m.get("files"), 0); assert.equal(m.active, false);
  const other = new DockMotion(); other.tick("files", ids, 0); other.tick("files", ids, 55);
  assert.equal(other.get("files"), at55); // no dependence on number of frames
  m.tick("code", ids, 700, true); assert.equal(m.get("code"), 1); assert.equal(m.active, false);
  m.tick("code", ["files"], 800); assert.equal(m.get("code"), 0);
  m.reset(); assert.equal(m.entries.size, 0); assert.equal(m.active, false);
});
test("Dock caption centers and horizontal click targets stay fixed throughout magnification and paging", () => {
  const apps = Object.keys(appIcons).map(id => ({ id }));
  assert.equal(dockGeometry(apps, 150, 40, 0, null, new Map([["code", .5]])).slots.find(s => s.app.id === "files").progress, 0);
  for (const cols of [25, 27, 40, 59, 150]) {
    const initial = dockGeometry(apps, cols, 40);
    for (let page = 0; page < initial.pages; page++) for (const progress of [0, .1, .5, .9, 1]) {
      const rest = dockGeometry(apps, cols, 40, page), values = new Map(rest.items.map(a => [a.id, progress]));
      const moving = dockGeometry(apps, cols, 40, page, null, values);
      assert.equal(moving.x, rest.x); assert.equal(moving.width, rest.width);
      moving.slots.forEach((s, i) => {
        assert.equal(s.x, rest.slots[i].x); assert.equal(s.width, rest.slots[i].width); assert.equal(s.captionY, rest.slots[i].captionY);
        assert.ok(s.y >= moving.y && s.y + s.height <= 40);
        assert.ok(s.x >= moving.x && s.x + s.width <= moving.x + moving.width);
      });
    }
  }
});
test("online audio accepts direct HTTPS addresses and rejects active or unencrypted schemes", () => {
  assert.equal(audioUrl("https://example.org/radio.mp3"), "https://example.org/radio.mp3");
  for (const url of ["javascript:alert(1)", "data:audio/wav,abc", "file:///etc/passwd", "http://example.org/radio", "not a url"]) assert.throws(() => audioUrl(url));
});

test("virtual paths, folders and persisted files share one atomic store", async () => {
  const adapter = new MemoryFiles(), fs = new VirtualFileSystem({ adapter }); await fs.ready;
  assert.equal(normalizePath("../Projects/a.js", "/Home"), "/Projects/a.js");
  assert.throws(() => normalizePath("../../host", "/Home"), /virtual root/);
  await fs.mkdir("/Projects/sub"); await fs.write("/Projects/sub/a.txt", "hello"); await fs.write("/Projects/sub/a.txt", "!", { append: true });
  assert.equal(fs.read("/Projects/sub/a.txt"), "hello!");
  await fs.copy("/Projects/sub", "/Home/copied"); await fs.copy("/Home/copied", "/Home/moved", true);
  assert.equal(fs.read("/Home/moved/a.txt"), "hello!"); assert.equal(fs.stat("/Home/copied"), undefined);
  await assert.rejects(fs.remove("/Home/moved"), /not empty/);
  const next = new VirtualFileSystem({ adapter }); await next.ready; assert.equal(next.read("/Home/moved/a.txt"), "hello!");
});
test("storage failures, invalid imports and concurrent writes preserve committed state", async () => {
  const fs = await disk(), before = fs.snapshot();
  assert.throws(() => fs.restore([["/oops/file", { type: "file", content: "bad" }]])); assert.deepEqual(fs.snapshot(), before);
  const save = fs.adapter.save; fs.adapter.save = async () => { throw new Error("disk full"); };
  await assert.rejects(fs.write("/Projects/failure.txt", "lost"), /disk full/); assert.equal(fs.stat("/Projects/failure.txt"), undefined);
  fs.adapter.save = save;
  await Promise.all([fs.write("/Projects/order.txt", "A"), fs.write("/Projects/order.txt", "B", { append: true }), fs.write("/Projects/order.txt", "C", { append: true })]);
  assert.equal(fs.read("/Projects/order.txt"), "ABC");
  await assert.rejects(fs.copy("/Projects", "/Projects/nested"), /different destination/);
  await assert.rejects(fs.remove("/", true), /virtual root/);
});
test("shell quoting, redirection, errors and filesystem commands are real operations", async () => {
  const fs = await disk(), sh = new Shell(fs);
  await sh.execute('echo "hello world" > "/Projects/my file.txt"');
  await sh.execute('echo again >> /Projects/my\\ file.txt');
  assert.equal(fs.read("/Projects/my file.txt"), "hello world\nagain\n");
  await sh.execute('cat "/Projects/my file.txt"'); assert.ok(sh.output.join("\n").includes("hello world"));
  await sh.execute("cd /Projects"); await sh.execute("mkdir nested"); await sh.execute('cp "my file.txt" nested');
  assert.equal(fs.read("/Projects/nested/my file.txt"), "hello world\nagain\n");
  await sh.execute("rm -r nested"); assert.equal(fs.stat("/Projects/nested"), undefined);
  assert.deepEqual(tokenize("echo 'a>b' > x"), [{ value: "echo" }, { value: "a>b" }, { redirect: ">" }, { value: "x" }]);
  await sh.execute("echo a | cat"); assert.match(sh.output.at(-1), /not supported/);
  await sh.execute("unknown"); assert.match(sh.output.at(-1), /Unknown command/);
  await sh.execute("cat missing"); assert.match(sh.output.at(-1), /File not found/);
  assert.throws(() => tokenize('echo "bad'), /Unclosed quote/);
});
test("shell dispatches program and app services and completes virtual paths", async () => {
  const fs = await disk(), calls = [];
  const sh = new Shell(fs, { run: p => { calls.push(["run", p]); return { id: "7" }; }, open: (p, cwd) => calls.push(["open", p, cwd]), kill: id => { calls.push(["kill", id]); return true; }, jobs: () => [{ id: "7", status: "running", path: "/Projects/hello.js" }] });
  await sh.execute("run ../Projects/hello.js"); await sh.execute("open code"); await sh.execute("kill 7"); await sh.execute("ps");
  assert.deepEqual(calls, [["run", "/Projects/hello.js"], ["open", "code", "/Home"], ["kill", "7"]]);
  assert.equal(sh.complete("ru"), "run "); assert.equal(sh.complete("run /Projects/he"), "run /Projects/hello.js ");
  await sh.execute("cd /Projects"); assert.equal(sh.complete("cat "), "cat hello.js ");
});
test("idle follows exact 60 + 10 deadlines, consumes wake and respects configuration", () => {
  let now = 0; const idle = new IdleController({ now: () => now });
  now = 59999; assert.equal(idle.tick(), "active"); now = 60000; assert.equal(idle.tick(), "warning"); assert.equal(idle.remaining(), 10);
  now = 69999; assert.equal(idle.tick(), "warning"); now = 70000; assert.equal(idle.tick(), "saver");
  assert.equal(idle.activity(), true); assert.equal(idle.state, "active"); assert.equal(idle.activity(), false);
  now += 20000; assert.equal(idle.tick(now, true), "active"); now += 59999; assert.equal(idle.tick(), "active");
  assert.throws(() => idle.configure({ idleSeconds: 0 }), /Idle delay/); assert.equal(idle.idleSeconds, 60);
  idle.configure({ idleSeconds: 2, countdownSeconds: 3 }); now += 5000; assert.equal(idle.tick(), "saver");
  idle.configure({ enabled: false }); now += 100000; assert.equal(idle.tick(), "active");
});
test("minimize reverses from current visibility and preserves data and restored bounds", () => {
  let now = 0; const area = { x: 0, y: 2, width: 120, height: 35 }, manager = new WindowManager(area, { now: () => now });
  const win = manager.create("code", { text: "saved" }, { animate: false, bounds: { x: 20, y: 4, width: 60, height: 20 } });
  const bounds = { ...win.bounds }, dock = { x: 50, y: 38, width: 9, height: 4 };
  manager.minimize(win, dock); now = 220; const value = manager.value(win); assert.ok(value > 0 && value < 1);
  manager.restore(win, dock); assert.equal(manager.value(win), value); now = 1000; manager.tick(); assert.equal(win.visibility, 1); assert.equal(win.data.text, "saved");
  manager.maximize(win); now = 1300; manager.tick(); assert.deepEqual(win.bounds, area); manager.maximize(win); now = 1600; manager.tick(); assert.deepEqual(win.bounds, bounds);
  manager.minimize(win, dock); now = 2200; manager.tick(); assert.equal(win.minimized, true); assert.equal(manager.focused, null);
  manager.restore(win, dock); now = 3000; manager.tick(); assert.equal(manager.active, win);
  manager.setArea({ x: 0, y: 2, width: 28, height: 17 }); assert.ok(win.bounds.x >= 0 && win.bounds.x + win.bounds.width <= 28);
});
test("character transition is an identity when open, clips to work area and uses no DOM", () => {
  const source = new Buffer(10, 5), output = new Buffer(20, 15);
  for (let y = 0; y < 5; y++) for (let x = 0; x < 10; x++) source.set(x, y, String(y), "white", "blue");
  const rect = { x: 2, y: 3, width: 10, height: 5 }, target = { x: 8, y: 12, width: 3, height: 2 };
  compositeWindow(output, source, rect, target, 1, "genie");
  for (let y = 0; y < 5; y++) for (let x = 0; x < 10; x++) assert.equal(output.get(x + 2, y + 3).c, String(y));
  for (const v of [0, 0.2, 0.5, 0.8, 1]) { output.clearAll(); compositeWindow(output, source, rect, target, v, "genie", { x: 0, y: 2, width: 20, height: 9 }); for (let x = 0; x < 20; x++) assert.equal(output.get(x, 12).c, " "); }
});

test("closing snapshots leave the session immediately and collapse symmetrically into the center", () => {
  let now = 0, released = 0;
  const manager = new WindowManager({ x: 0, y: 0, width: 80, height: 40 }, { now: () => now });
  const lower = manager.create("notebook", {}, { animate: false });
  const win = manager.create("calculator", {}, { animate: false, bounds: { x: 20, y: 10, width: 40, height: 20 } });
  const source = win.surface = new Buffer(40, 20), output = new Buffer(80, 40);
  const dispose = source.dispose.bind(source); source.dispose = () => { released++; dispose(); };
  for (let y = 0; y < 20; y++) for (let x = 0; x < 40; x++) source.set(x, y, "#", "white", "blue");
  manager.close(win, { animate: true }); manager.close(win, { animate: true });
  assert.deepEqual(manager.ordered(), [lower]); assert.equal(manager.active, lower);
  assert.equal(manager.closing.length, 1); assert.equal(win.surface, null); assert.equal(released, 0);
  const snapshot = manager.closing[0]; assert.ok(!("data" in snapshot));
  assert.deepEqual(manager.ordered({ includeClosing: true }), [lower, snapshot]);
  let previousWidth = 41;
  for (now of [0, 40, 80, 120, 160]) {
    output.clearAll(); const scale = manager.value(snapshot);
    compositeWindow(output, snapshot.surface, snapshot.bounds, snapshot.source, snapshot.snapshotVisibility, snapshot.snapshotStyle, null, null, scale);
    const cells = [];
    for (let y = 0; y < 40; y++) for (let x = 0; x < 80; x++) if (output.get(x, y).c === "#") cells.push({ x, y });
    assert.ok(cells.length > 0);
    const left = Math.min(...cells.map(p => p.x)), right = Math.max(...cells.map(p => p.x));
    const top = Math.min(...cells.map(p => p.y)), bottom = Math.max(...cells.map(p => p.y));
    assert.ok(Math.abs((left + right + 1) / 2 - 40) <= .5);
    assert.ok(Math.abs((top + bottom + 1) / 2 - 20) <= .5);
    assert.ok(right - left + 1 < previousWidth); previousWidth = right - left + 1;
    manager.tick(); assert.equal(manager.animating, true);
  }
  now = 200; manager.tick(); assert.equal(manager.animating, false); assert.equal(released, 1);
  manager.finishClosing(); manager.tick(); assert.equal(released, 1);
  output.dispose();
});

test("closing freezes interrupted geometry and releases snapshots on bypass, limits and teardown", () => {
  let now = 0, released = 0;
  const manager = new WindowManager({ x: 0, y: 0, width: 80, height: 40 }, { now: () => now });
  const surface = () => ({ dispose: () => released++ });
  const win = manager.create("code", {}, { animate: false }); win.surface = surface();
  manager.maximize(win); now = 80; const current = manager.rect(win);
  manager.close(win, { animate: true }); const snapshot = manager.closing[0];
  assert.deepEqual(snapshot.bounds, current);
  manager.setArea({ x: 0, y: 0, width: 30, height: 15 }); assert.deepEqual(snapshot.bounds, current);
  manager.finishClosing(); assert.equal(released, 1);
  manager.reducedMotion = true;
  const immediate = manager.create("code"); immediate.surface = surface();
  manager.close(immediate, { animate: true }); assert.equal(released, 2); assert.equal(manager.animating, false);
  manager.reducedMotion = false;
  const opening = manager.create("code", {}, { source: { x: 3, y: 35, width: 5, height: 3 } }); opening.surface = surface();
  now += 280; const value = manager.value(opening);
  manager.close(opening, { animate: true });
  assert.equal(manager.closing[0].snapshotVisibility, value); assert.equal(manager.closing[0].snapshotStyle, "opening");
  assert.deepEqual(manager.closing[0].source, opening.source);
  manager.finishClosing();
  for (let i = 0; i < 20; i++) { const w = manager.create("code", {}, { animate: false }); w.surface = surface(); manager.close(w, { animate: true }); }
  assert.equal(manager.closing.length, 18); assert.equal(released, 5);
  manager.finishClosing(); manager.finishClosing(); assert.equal(released, 23); assert.equal(manager.animating, false);
});

test("drawing layers retain independent styles, visibility and snapshots without aliases", () => {
  const d = createDrawing(); d.cells.set("-2,1", { c: "@", color: "#123456" });
  d.layers.push({ name: "Foreground", visible: true, cells: new Map([["-2,1", { c: "#", backgroundColor: "#ffffff" }]]) });
  d.activeLayer = "Foreground"; const snapshot = drawingSnapshot(d);
  d.cells.set("-2,1", { c: "X" }); d.layers[0].visible = false;
  restoreDrawing(d, snapshot); assert.equal(d.activeLayer, "Foreground"); assert.equal(d.cells.get("-2,1").c, "#"); assert.equal(d.layers[0].visible, true);
  d.cells.clear(); assert.equal(snapshot.layers[1].cells.length, 1);
  assert.throws(() => createDrawing({ cells: [["0,0", { c: "界" }]] }), /printable ASCII/);
});
test("program file batches commit together and reject invalid destinations atomically", async () => {
  const fs = await disk();
  await assert.rejects(fs.writeBatch([{ path: "/Projects/a.txt", text: "A" }, { path: "/missing/b.txt", text: "B" }]), /Invalid destination/);
  assert.equal(fs.stat("/Projects/a.txt"), undefined);
  await fs.writeBatch([{ path: "/Projects/a.txt", text: "A" }, { path: "/Projects/b.txt", text: "B" }]);
  assert.equal(fs.read("/Projects/a.txt") + fs.read("/Projects/b.txt"), "AB");
});
