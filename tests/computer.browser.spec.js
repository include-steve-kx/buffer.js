import { signIn } from "./computer-session.js";
import { test, expect } from "@playwright/test";
import { revealScrollControl } from "./scrollbar-helpers.js";
import { computerSessionKey } from "../computer/session.js";
const ready = async (page, { motion = false, idle = false } = {}) => {
  await page.goto("/computer.html");
  await page.waitForFunction(() => !!window.bufferComputer); await signIn(page);
  await page.evaluate(async ({ motion, idle }) => { const c = bufferComputer; await c.setSetting("motion", motion); await c.setSetting("idleEnabled", idle); }, { motion, idle });
};
const region = (page, id) => page.evaluate(id => {
  const c = bufferComputer; c.render(); const r = c.ui.regions.find(r => r.id === id);
  if (!r) throw new Error("Missing computer control: " + id);
  return c.screen.client(r.x + (r.drawing ? r.width * .6 : Math.min(1.5, r.width / 2)), r.y + (r.drawing ? r.height * .6 : .5));
}, id);
const click = async (page, id) => { const p = await region(page, id); await page.mouse.click(p.x, p.y); await page.waitForTimeout(45); };
const open = (page, app, data = {}) => page.evaluate(({ app, data }) => { const w = bufferComputer.openApp(app, data, { animate: false }); bufferComputer.render(); return w.id; }, { app, data });
const menuItem = async (page, label) => {
  const id = await page.evaluate(label => { const c = bufferComputer; c.render(); return [...c.ui.regions].reverse().find(r => r.id.startsWith("menu-") && r.label.trim().replace(/^\*\s*/, "") === label)?.id; }, label);
  expect(id, "Menu item " + label).toBeTruthy(); await click(page, id);
};
const terminalCommand = async (page, id, command) => { await click(page, id + "-command"); await page.locator("textarea").fill(command); await page.keyboard.press("Enter"); };
test.beforeEach(({ page }) => { page.errors = []; page.on("pageerror", e => page.errors.push(String(e))); });
test.afterEach(({ page }) => expect(page.errors).toEqual([]));

test("window close collapses a noninteractive snapshot, restores focus and releases it after settling", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); await page.clock.install(); await ready(page, { motion: true });
  await page.evaluate(async () => {
    const c = bufferComputer; await c.setSetting("motion", false); await c.setSetting("display", { enabled: false });
    for (const w of [...c.manager.windows]) c.closeWindow(w, true);
    await c.setSetting("motion", true);
    c.openApp("calculator", {}, { animate: false, bounds: { x: 3, y: 4, width: 50, height: 25 } });
    const w = c.openApp("notebook", { text: "Frozen document", dirty: false }, { animate: false, bounds: { x: 15, y: 6, width: 60, height: 25 } });
    c.render(); window.closedFixture = { win: w, disposed: 0, text: w.surface.text() };
    const dispose = w.surface.dispose.bind(w.surface); w.surface.dispose = () => { closedFixture.disposed++; dispose(); };
  });
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 10));
  const id = await page.evaluate(() => closedFixture.win.id); await click(page, id + "-close"); await page.clock.runFor(32);
  const beginning = await page.evaluate(({ id, key }) => {
    const c = bufferComputer, snapshot = c.manager.closing.find(w => w.id === id); c.saveSession();
    return { removed: !c.manager.windows.some(w => w.id === id), active: c.manager.active.app, progress: c.manager.value(snapshot),
      frozen: snapshot.surface.text() === closedFixture.text, noControls: !c.ui.controls().some(r => r.win?.id === id),
      block: c.ui.regions.find(r => r.id === id + "-transition")?.block, disposed: closedFixture.disposed,
      saved: JSON.parse(localStorage.getItem(key)).windows.map(w => w.app) };
  }, { id, key: computerSessionKey });
  expect(beginning).toMatchObject({ removed: true, active: "calculator", frozen: true, noControls: true, block: true, disposed: 0, saved: ["calculator"] });
  expect(beginning.progress).toBeGreaterThan(0); expect(beginning.progress).toBeLessThan(1);
  await page.clock.runFor(64);
  expect(await page.evaluate(() => bufferComputer.manager.value(bufferComputer.manager.closing[0]))).toBeLessThan(beginning.progress);
  await page.clock.runFor(160);
  expect(await page.evaluate(() => ({ snapshots: bufferComputer.manager.closing.length, disposed: closedFixture.disposed, animating: bufferComputer.manager.animating }))).toEqual({ snapshots: 0, disposed: 1, animating: false });
  const frames = await page.evaluate(() => bufferComputer.renderStats.fullFrames); await page.clock.runFor(80);
  expect(await page.evaluate(n => bufferComputer.renderStats.fullFrames - n, frames)).toBeLessThanOrEqual(1);
  const reopened = await open(page, "notebook"); expect(reopened).not.toBe(id);
  await page.evaluate(id => { const c = bufferComputer; c.closeWindow(c.manager.windows.find(w => w.id === id), true); c.render(); }, reopened);
  expect(await page.evaluate(() => bufferComputer.manager.closing.length)).toBe(1);
  await page.evaluate(() => bufferComputer.setSetting("motion", false));
  expect(await page.evaluate(() => ({ snapshots: bufferComputer.manager.closing.length, animating: bufferComputer.manager.animating }))).toEqual({ snapshots: 0, animating: false });
});

test("system Reduce Motion does not bypass login, launch or window transitions", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); await page.clock.install(); await ready(page, { motion: true });
  await page.evaluate(() => bufferComputer.setSetting("display", { enabled: false }));
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 10));
  await page.evaluate(() => { const c = bufferComputer; c.login.open(performance.now()); c.render(); });
  await page.clock.runFor(80);
  expect(await page.evaluate(() => ({ state: bufferComputer.login.state, bypassed: bufferComputer.manager.reducedMotion }))).toEqual({ state: "opening", bypassed: false });
  await page.emulateMedia({ reducedMotion: "no-preference" }); await page.clock.runFor(32);
  expect(await page.evaluate(() => bufferComputer.login.state)).toBe("opening");
  await page.emulateMedia({ reducedMotion: "reduce" }); await page.clock.runFor(200);
  await page.locator("#stage").focus(); await page.keyboard.press("Enter"); await page.clock.runFor(80);
  expect(await page.evaluate(() => bufferComputer.login.state)).toBe("closing");
  await page.clock.runFor(350);
  const id = await page.evaluate(() => bufferComputer.openApp("calculator").id); await page.clock.runFor(240);
  expect(await page.evaluate(id => { const c = bufferComputer, w = c.manager.windows.find(w => w.id === id); return w.transition?.style === "opening" && c.manager.value(w) > 0 && c.manager.value(w) < 1; }, id)).toBe(true);
  await page.clock.runFor(400); await click(page, id + "-minimize"); await page.clock.runFor(80);
  expect(await page.evaluate(id => { const c = bufferComputer, w = c.manager.windows.find(w => w.id === id); return w.transition?.to === 0 && c.manager.value(w) > 0 && c.manager.value(w) < 1; }, id)).toBe(true);
  await page.evaluate(id => { const c = bufferComputer; c.activateApp(c.manager.windows.find(w => w.id === id).app); }, id); await page.clock.runFor(550);
  await click(page, id + "-maximize"); await page.clock.runFor(80);
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).transition?.kind, id)).toBe("rect");
  await page.evaluate(() => bufferComputer.setSetting("motion", false));
  expect(await page.evaluate(() => ({ bypassed: bufferComputer.manager.reducedMotion, animating: bufferComputer.manager.animating }))).toEqual({ bypassed: true, animating: false });
});

test("computer desktop, windows, menus and Dock are one HTML character framebuffer", async ({ page }) => {
  await ready(page);
  await page.evaluate(async () => { await bufferComputer.screen.setRenderer("html"); bufferComputer.render(); });
  const result = await page.evaluate(() => {
    const c = bufferComputer, stage = document.getElementById("stage");
    return { text: c.buffer.text(), lines: [...stage.querySelectorAll(":scope .terminal-ink > span[data-buffer-y]")].map(e => e.textContent).join("\n"), apps: c.ui.regions.filter(r => r.id.startsWith("dock-")).map(r => r.label), helpers: [...stage.querySelectorAll("textarea,input")].every(e => getComputedStyle(e).opacity === "0") };
  });
  expect(result.text).toBe(result.lines); expect(result.text).toContain("Projects"); expect(result.apps).toContain("Code"); expect(result.helpers).toBe(true);
  expect(await page.locator("canvas,svg:not(.terminal-filter-definitions),button,select,iframe").count()).toBe(0);
  await click(page, "bar-Computer"); await menuItem(page, "Applications"); await menuItem(page, "Settings");
  expect(await page.evaluate(() => bufferComputer.manager.active.app)).toBe("settings");
});
test("edit Save Run and Terminal cat share persistent files and actual JavaScript output", async ({ page }) => {
  await ready(page); await click(page, "dock-code");
  const id = await page.evaluate(() => bufferComputer.manager.active.id), savedPath = await page.evaluate(() => bufferComputer.manager.active.data.path);
  await click(page, id + "-source");
  await page.locator("textarea").fill('fs.writeFile("/Projects/check.txt", "shared disk");\nconsole.log("Result", 6 * 7);\n');
  await click(page, id + "-save"); await click(page,"dialog-accept");
  await expect.poll(() => page.evaluate(path => bufferComputer.fs.stat(path)?.content,savedPath)).toContain("6 * 7");
  await click(page, id + "-run");
  await expect.poll(() => page.evaluate(() => bufferComputer.jobs.jobs[0]?.status)).toBe("completed");
  expect(await page.evaluate(() => bufferComputer.jobs.jobs[0].output)).toContain("Result 42");
  await click(page, "dock-terminal"); const terminal = await page.evaluate(() => bufferComputer.manager.active.id);
  await terminalCommand(page, terminal, "cat /Projects/check.txt");
  await expect.poll(() => page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.shell.output.join("\n"), terminal)).toContain("shared disk");
  await page.evaluate(() => bufferComputer.saveSession()); await page.reload(); await page.waitForFunction(() => window.bufferComputer); await signIn(page);
  expect(await page.evaluate(() => bufferComputer.fs.read("/Projects/check.txt"))).toBe("shared disk");
});
test("Files creates folders through a grid dialog, opens entries, imports and exports", async ({ page }) => {
  await ready(page); const id = await open(page, "files", { path: "/Projects" });
  await click(page, id + "-new"); await menuItem(page, "Folder"); await click(page, "dialog-value");
  await page.locator("textarea").fill("My folder"); await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => bufferComputer.fs.stat("/Projects/My folder")?.type)).toBe("dir");
  await page.locator('input[aria-label="Import files"]').setInputFiles({ name: "sample.txt", mimeType: "text/plain", buffer: Buffer.from("imported text") });
  await expect.poll(() => page.evaluate(() => bufferComputer.fs.stat("/Home/sample.txt")?.type)).toBe("file");
  await page.evaluate(id => { const w = bufferComputer.manager.windows.find(w => w.id === id); bufferComputer.files.navigate(w,"/Home");bufferComputer.files.select(w,bufferComputer.fs.list("/Home").find(e=>e.name==="sample.txt")); bufferComputer.render(); }, id);
  const pending = page.waitForEvent("download"); await click(page,id+"-actions");await menuItem(page,"Export file"); const download = await pending;
  expect(download.suggestedFilename()).toBe("sample.txt");
  await click(page,id+"-actions");await menuItem(page,"Rename"); await click(page, "dialog-value"); await page.locator("textarea").fill("renamed.txt"); await click(page, "dialog-ok");
  await expect.poll(() => page.evaluate(() => bufferComputer.fs.stat("/Home/renamed.txt")?.type)).toBe("file");
});
test("move resize maximize minimize restore and reload retain the same document", async ({ page }) => {
  await ready(page); const id = await open(page, "code", { path: "/Projects/hello.js", text: "retained", dirty: true });
  const p = await region(page, id + "-title");
  await page.mouse.move(p.x + 160, p.y); await page.mouse.down(); await page.mouse.move(p.x + 215, p.y + 40, { steps: 4 }); await page.mouse.up();
  const moved = await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).bounds, id);
  const corner = await region(page, id + "-resize"); await page.mouse.move(corner.x, corner.y); await page.mouse.down(); await page.mouse.move(corner.x - 40, corner.y - 45, { steps: 4 }); await page.mouse.up();
  const resized = await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).bounds, id); expect(resized.width).toBeLessThan(moved.width);
  await click(page, id + "-maximize"); expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).maximized, id)).toBe(true);
  await click(page, id + "-maximize"); expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).bounds, id)).toEqual(resized);
  await click(page, id + "-minimize"); expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).minimized, id)).toBe(true);
  await click(page, "dock-code"); expect(await page.evaluate(id => bufferComputer.manager.active.id, id)).toBe(id);
  expect(await page.evaluate(id => bufferComputer.manager.active.data.text, id)).toBe("retained");
  await page.evaluate(() => bufferComputer.saveSession()); await page.reload(); await page.waitForFunction(() => window.bufferComputer); await signIn(page);
  expect(await page.evaluate(() => bufferComputer.manager.windows.find(w => w.app === "code").data.text)).toBe("retained");
});
test("launch bounce and Genie transition reverse without duplicate windows", async ({ page }) => {
  await ready(page, { motion: true }); await click(page, "dock-code");
  const id = await page.evaluate(() => bufferComputer.manager.active.id);
  await expect.poll(() => page.evaluate(id => !!bufferComputer.manager.windows.find(w => w.id === id).transition, id)).toBe(false);
  await click(page, id + "-minimize"); await page.waitForTimeout(110);
  const before = await page.evaluate(id => bufferComputer.manager.value(bufferComputer.manager.windows.find(w => w.id === id)), id); expect(before).toBeGreaterThan(0); expect(before).toBeLessThan(1);
  await click(page, "dock-code");
  await expect.poll(() => page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).transition, id)).toBeNull();
  expect(await page.evaluate(() => bufferComputer.manager.windows.filter(w => w.app === "code").length)).toBe(1);
  expect(await page.evaluate(() => bufferComputer.manager.active.visibility)).toBe(1);
});
test("idle uses 15+10 defaults, dims and wakes without activating an underlying control", async ({ page }) => {
  await ready(page, { idle: true });
  expect(await page.evaluate(() => [bufferComputer.settings.idleSeconds, bufferComputer.settings.countdownSeconds])).toEqual([15, 10]);
  const id = await open(page, "code", { text: "unsaved", dirty: true });
  const close = await region(page, id + "-close");
  await page.evaluate(() => { const c = bufferComputer; c.idle.lastActivity = performance.now() - 15050; c.render(); });
  expect(await page.evaluate(() => bufferComputer.buffer.text())).toContain("Screensaver in 10 seconds");
  await page.evaluate(() => { const c = bufferComputer; c.idle.lastActivity = performance.now() - 25100; c.render(); });
  expect(await page.evaluate(() => bufferComputer.idle.state)).toBe("saver");
  await page.mouse.click(close.x, close.y);
  expect(await page.evaluate(id => ({ state: bufferComputer.idle.state, text: bufferComputer.manager.windows.find(w => w.id === id)?.data.text, dialog: bufferComputer.dialog }), id)).toEqual({ state: "active", text: "unsaved", dialog: null });
});
test("drawing has a configurable brush, undo, stamps, pan/zoom and saved documents", async ({ page }) => {
  await ready(page); const id = await open(page, "draw");
  await click(page, id + "-brush"); await page.locator("textarea").fill("@"); await page.keyboard.press("Enter");
  const p = await region(page, id + "-canvas"); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x + 45, p.y + 24, { steps: 5 }); await page.mouse.up();
  expect(await page.evaluate(id => [...bufferComputer.manager.windows.find(w => w.id === id).data.cells.values()].every(c => c.c === "@"), id)).toBe(true);
  await page.keyboard.press("Control+z"); expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.cells.size, id)).toBe(0);
  await click(page, id + "-sprite"); await menuItem(page, "Cat"); await click(page, id + "-canvas");
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.cells.size, id)).toBeGreaterThan(4);
  await page.mouse.move(p.x, p.y); await page.keyboard.down("Control"); await page.mouse.wheel(0, -90); await page.keyboard.up("Control");
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.camera.zoom, id)).toBeGreaterThan(1);
  await click(page, id + "-save"); await expect.poll(() => page.evaluate(() => bufferComputer.fs.stat("/Projects/drawing.ascii.json")?.type)).toBe("file");
  expect(JSON.parse(await page.evaluate(() => bufferComputer.fs.read("/Projects/drawing.ascii.json"))).cells.length).toBeGreaterThan(4);
});
test("JavaScript windows receive clicks, timers animate, theme changes survive and Stop works", async ({ page }) => {
  await ready(page); const id = await page.evaluate(() => bufferComputer.openPath("/Examples/click.js").id);
  await page.evaluate(id => bufferComputer.runCode(bufferComputer.manager.windows.find(w => w.id === id)), id);
  await expect.poll(() => page.evaluate(() => bufferComputer.manager.windows.some(w => w.app === "program"))).toBe(true);
  const program = await page.evaluate(() => bufferComputer.manager.windows.find(w => w.app === "program").id);
  await click(page, program + "-program");
  await expect.poll(() => page.evaluate(id => [...bufferComputer.manager.windows.find(w => w.id === id).data.layers.values()].some(layer => [...layer.values()].some(c => c.c === "@")), program)).toBe(true);
  await page.evaluate(() => bufferComputer.setSetting("theme", "orchid")); await click(page, program + "-program");
  expect(await page.evaluate(() => bufferComputer.jobs.jobs[0].status)).toBe("running");
  await page.evaluate(() => bufferComputer.jobs.kill("1")); expect(await page.evaluate(() => bufferComputer.jobs.jobs[0].status)).toBe("stopped");
});
test("infinite loops, runtime errors and unavailable host APIs leave the desktop responsive", async ({ page }) => {
  await ready(page);
  const job = code => page.evaluate(async code => { const c = bufferComputer; await c.fs.write("/Projects/test.js", code); return c.jobs.run("/Projects/test.js").id; }, code);
  const a = await job('console.log(typeof window, typeof fetch, typeof process);');
  await expect.poll(() => page.evaluate(id => bufferComputer.jobs.jobs.find(j => j.id === id).status, a)).toBe("completed");
  expect(await page.evaluate(id => bufferComputer.jobs.jobs.find(j => j.id === id).output, a)).toEqual(["undefined undefined undefined"]);
  const b = await job("while (true) {}");
  await expect.poll(() => page.evaluate(id => bufferComputer.jobs.jobs.find(j => j.id === id).status, b)).toBe("error");
  const c = await job('throw new Error("example failure")');
  await expect.poll(() => page.evaluate(id => bufferComputer.jobs.jobs.find(j => j.id === id).status, c)).toBe("error");
  expect((await page.evaluate(id => bufferComputer.jobs.jobs.find(j => j.id === id).output.join("\n"), c))).toContain("example failure");
  await click(page, "dock-settings"); expect(await page.evaluate(() => bufferComputer.manager.active.app)).toBe("settings");
});
test("settings reflow windows, preserve picking and persist actual font choices", async ({ page }) => {
  await ready(page); const id = await open(page, "settings");
  await click(page, id + "-weight"); await menuItem(page, "Extra light (200)");
  await expect(page.locator("#stage")).toHaveCSS("font-weight", "200");
  await page.evaluate(() => bufferComputer.setSetting("characterSize", 24));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(100);
  const result = await page.evaluate(() => { const c = bufferComputer; c.render(); return { fits: c.manager.windows.every(w => w.bounds.x >= 0 && w.bounds.x + w.bounds.width <= c.screen.cols && w.bounds.y + w.bounds.height <= c.manager.area.y + c.manager.area.height), center: c.screen.point(c.screen.client(5.5, 5.5).x, c.screen.client(5.5, 5.5).y), size: c.settings.characterSize }; });
  expect(result.fits).toBe(true); expect(result.center.x).toBe(5); expect(result.center.y).toBe(5); expect(result.size).toBe(24);
  await page.evaluate(() => bufferComputer.saveSession()); await page.reload(); await page.waitForFunction(() => window.bufferComputer); await signIn(page);
  expect(await page.evaluate(() => [bufferComputer.settings.fontWeight, bufferComputer.settings.characterSize])).toEqual([200, 24]);
});
test("unsaved Close has Save Discard Cancel and failed saves retain edited text", async ({ page }) => {
  await ready(page); const id = await open(page, "code", { path:"/Projects/hello.js", text: "unsaved text", dirty: true });
  await click(page, id + "-close"); await click(page, "dialog-cancel");
  expect(await page.evaluate(id => !!bufferComputer.manager.windows.find(w => w.id === id), id)).toBe(true);
  await page.evaluate(() => { bufferComputer.fs.adapter.commit = async () => { throw new Error("storage full fixture"); }; });
  await click(page, id + "-save");
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.dirty, id)).toBe(true);
  expect(await page.evaluate(() => bufferComputer.buffer.text())).toContain("storage full fixture");
  await click(page, id + "-close"); await click(page, "dialog-discard");
  expect(await page.evaluate(id => bufferComputer.manager.windows.some(w => w.id === id), id)).toBe(false);
});
test("dialogs own keyboard focus, block background shortcuts and release their editor on Escape", async ({ page }) => {
  await ready(page); const id = await open(page, "code", { text: "unsaved modal fixture", dirty: true });
  const before = await page.evaluate(() => ({ count: bufferComputer.manager.windows.length, file: bufferComputer.fs.read("/Projects/hello.js") }));
  await click(page, id + "-close");
  for (const key of ["Control+s", "Control+Enter", "Control+n", "F10", "b"]) await page.keyboard.press(key);
  expect(await page.evaluate(() => ({ count: bufferComputer.manager.windows.length, file: bufferComputer.fs.read("/Projects/hello.js"), jobs: bufferComputer.jobs.jobs.length, menu: bufferComputer.menus.opened }))).toEqual({ ...before, jobs: 0, menu: false });
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => bufferComputer.ui.focus)).toMatch(/^dialog-/);
  }
  await page.keyboard.press("Escape"); await click(page, id + "-save-as"); await click(page, "dialog-filename");
  await page.locator("textarea").fill("canceled.js"); await page.keyboard.press("Escape");
  expect(await page.evaluate(() => ({ dialog: bufferComputer.dialog, focused: document.activeElement.id, visibleFocus: bufferComputer.ui.controls().some(r => r.id === bufferComputer.ui.focus), editing: bufferComputer.ui.edit }))).toEqual({ dialog: null, focused: "stage", visibleFocus: true, editing: null });
  await page.keyboard.type("invisible");
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.text, id)).toBe("unsaved modal fixture");
  expect(await page.evaluate(() => bufferComputer.fs.stat("/Projects/canceled.js"))).toBeUndefined();
  const draw = await open(page, "draw", { tool: "text" }); await click(page, draw + "-canvas");
  await page.keyboard.type("A"); await click(page, draw + "-close"); await page.keyboard.press("e");
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.tool, draw)).toBe("text");
});
test("Effects pause, keyboard menus, cursor and lifecycle remain usable on the computer page", async ({ page }) => {
  await ready(page); const id = await open(page, "effects", { effect: "axes3d" });
  await click(page, id + "-pause");
  const text = await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).surface.text(), id);
  await page.waitForTimeout(120); expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).surface.text(), id)).toBe(text);
  await page.locator("#stage").focus(); await page.keyboard.press("F10"); expect(await page.evaluate(() => bufferComputer.menus.opened)).toBe(true); await page.keyboard.press("Escape");
  await page.mouse.move(0, 0); expect(await page.locator("html").getAttribute("data-cursor")).toBe("arrow");
  await page.evaluate(() => bufferComputer.dispose()); expect(await page.locator("html").getAttribute("data-cursor")).toBeNull();
});

test("drawing layers compose transparently and survive undo redo and reload", async ({ page }) => {
  await ready(page); const id = await open(page, "draw");
  await click(page, id + "-canvas"); await click(page, id + "-layers"); await menuItem(page, "New layer");
  await click(page, "dialog-value"); await page.locator("textarea").fill("Top"); await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.layers.length, id)).toBe(2);
  await click(page, id + "-brush"); await page.locator("textarea").fill("@"); await page.keyboard.press("Enter"); await click(page, id + "-canvas");
  await page.keyboard.press("Control+z"); expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.cells.size, id)).toBe(0);
  await page.keyboard.press("Control+Shift+z"); expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.cells.size, id)).toBeGreaterThan(0);
  await click(page, id + "-save"); await page.evaluate(() => bufferComputer.saveSession()); await page.reload(); await page.waitForFunction(() => window.bufferComputer); await signIn(page);
  expect(await page.evaluate(() => { const d = bufferComputer.manager.windows.find(w => w.app === "draw").data; return [d.layers.length, d.activeLayer, d.layers.map(l => l.cells.size)]; })).toEqual([2, "Top", [1, 1]]);
});
test("scroll controls expose idle settings on a coarse mobile grid and save both delays", async ({ page }) => {
  await ready(page); await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => bufferComputer.setSetting("characterSize", 24));
  const id = await open(page, "settings");
  await revealScrollControl(page, id, id + "-countdown");
  await click(page, id + "-countdown"); await page.locator("textarea").fill("7"); await page.keyboard.press("Enter");
  await revealScrollControl(page, id, id + "-idle-delay");
  await click(page, id + "-idle-delay"); await page.locator("textarea").fill("22"); await page.keyboard.press("Enter");
  await revealScrollControl(page, id, id + "-apply-idle");
  await click(page, id + "-apply-idle");
  await expect.poll(() => page.evaluate(() => [bufferComputer.settings.idleSeconds, bufferComputer.settings.countdownSeconds])).toEqual([22, 7]);
});
test("program windows restore through their launching Dock app and rerun after reload", async ({ page }) => {
  await ready(page); const id = await page.evaluate(() => bufferComputer.openPath("/Examples/click.js").id);
  await page.evaluate(id => bufferComputer.runCode(bufferComputer.manager.windows.find(w => w.id === id)), id);
  await expect.poll(() => page.evaluate(() => bufferComputer.manager.windows.some(w => w.app === "program"))).toBe(true);
  const program = await page.evaluate(() => bufferComputer.manager.windows.find(w => w.app === "program").id);
  expect(await page.evaluate(() => { const c = bufferComputer; c.render(); const r = c.ui.regions.find(r => r.id === "dock-code"); return c.buffer.get(r.x, r.y).backgroundColor === c.ui.theme.selected; })).toBe(true);
  await click(page, program + "-minimize"); await click(page, "dock-code"); expect(await page.evaluate(() => bufferComputer.manager.active.id)).toBe(program);
  await click(page, program + "-run-program"); expect(await page.evaluate(() => bufferComputer.jobs.jobs[0].status)).toBe("stopped");
  await page.evaluate(() => bufferComputer.saveSession()); await page.reload(); await page.waitForFunction(() => bufferComputer); await signIn(page);
  const restored = await page.evaluate(() => bufferComputer.manager.windows.find(w => w.app === "program").id);
  await click(page, restored + "-run-program");
  await expect.poll(() => page.evaluate(() => bufferComputer.manager.windows.some(w => w.app === "program" && w.data.jobId))).toBe(true);
});
test("terminal moves update an open editor's path without losing its document", async ({ page }) => {
  await ready(page); const code = await open(page, "code", {path:"/Projects/hello.js"}); await click(page, "dock-terminal");
  const terminal = await page.evaluate(() => bufferComputer.manager.active.id);
  await terminalCommand(page, terminal, "mv /Projects/hello.js /Projects/renamed.js");
  await expect.poll(() => page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.path, code)).toBe("/Projects/renamed.js");
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.text, code)).toContain("Hello from your computer");
});
test("touch swipes scroll Settings without toggling a button or moving its window", async ({ page, context }, info) => {
  test.skip(info.project.name !== "chrome", "Real touch events use Chrome DevTools.");
  await ready(page); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForFunction(() => bufferComputer.screen.cols === 40); const id = await open(page, "settings");
  const before = await page.evaluate(id => ({ ...bufferComputer.manager.windows.find(w => w.id === id).bounds }), id);
  const p = await page.evaluate(id => { const c = bufferComputer, w = c.manager.windows.find(w => w.id === id); return c.screen.client(w.bounds.x + 5, w.bounds.y + 10); }, id);
  const cdp = await context.newCDPSession(page); await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y, id: 1 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: p.x, y: p.y - 160, id: 1 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.scroll, id)).toBeGreaterThan(0);
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).bounds, id)).toEqual(before);
  expect(await page.evaluate(() => bufferComputer.settings.motion)).toBe(false);
});
test("a root-only restored disk keeps Files, Code and Terminal usable", async ({ page }) => {
  await ready(page); await page.evaluate(async () => { const c = bufferComputer; await c.fs.restore([["/", { type: "dir" }]]); c.render(); });
  const code = await open(page, "code"); await click(page, code + "-source"); await page.locator("textarea").fill('console.log("root recovery");'); await click(page, code + "-run"); await click(page,"dialog-accept");
  await expect.poll(() => page.evaluate(() => bufferComputer.jobs.jobs[0]?.status)).toBe("completed");
  expect(await page.evaluate(() => bufferComputer.fs.read(bufferComputer.manager.windows.find(w=>w.app==="code").data.path))).toContain("root recovery");
  const terminal = await open(page, "terminal"); await terminalCommand(page, terminal, "pwd");
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.shell.cwd, terminal)).toBe("/");
});
test("re-running an edited program replaces its previous preview instead of accumulating windows", async ({ page }) => {
  await ready(page); const id = await page.evaluate(() => bufferComputer.openPath("/Examples/particles.js").id);
  for (let n = 0; n < 3; n++) {
    await page.evaluate(id => bufferComputer.runCode(bufferComputer.manager.windows.find(w => w.id === id)), id);
    await expect.poll(() => page.evaluate(() => bufferComputer.manager.windows.filter(w => w.app === "program").length)).toBe(1);
  }
  expect(await page.evaluate(() => bufferComputer.jobs.jobs.filter(j => j.status === "running").length)).toBe(1);
});
test("program input survives pending output batches and sees live virtual file changes", async ({ page }) => {
  await ready(page);
  await page.evaluate(async () => {
    const c = bufferComputer;
    await c.fs.write("/Projects/value.txt", "old");
    await c.fs.write("/Projects/queue.js", 'const w = desktop.createWindow({title:"Queue"}); const ink = w.layer("ink"); let n=0; w.onPointerDown(() => ink.writeText(0,0,String(++n).padEnd(3))); setInterval(() => ink.writeText(0,2,fs.readFile("/Projects/value.txt")),32);');
    c.jobs.run("/Projects/queue.js");
  });
  await expect.poll(() => page.evaluate(() => bufferComputer.manager.windows.some(w => w.app === "program"))).toBe(true);
  await page.evaluate(async () => { const c = bufferComputer, w = c.manager.windows.find(w => w.app === "program"); for (let i = 0; i < 10; i++) c.jobs.pointer(w.data.jobId, w.data.guestId, 2, 3); await c.fs.write("/Projects/value.txt", "new"); });
  await expect.poll(() => page.evaluate(() => { const d = bufferComputer.manager.windows.find(w => w.app === "program").data; const l = d.layers.get("ink"); return (l?.get("0,0")?.c ?? "") + (l?.get("1,0")?.c ?? ""); })).toBe("10");
  await expect.poll(() => page.evaluate(() => { const l = bufferComputer.manager.windows.find(w => w.app === "program").data.layers.get("ink"); return [0,1,2].map(x => l?.get(`${x},2`)?.c ?? "").join(""); })).toBe("new");
});
