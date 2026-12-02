import { signIn } from "./computer-session.js";
import { test, expect } from "@playwright/test";
const routes = ["/computer.html", "/playroom.html"];
async function ready(page, route = routes[0]) {
  await page.goto(route); await page.waitForFunction(() => window.bufferComputer); await signIn(page);
  await page.evaluate(async () => { const c = bufferComputer; await c.setSetting("motion", false); await c.setSetting("idleEnabled", false); await c.screen.display.ready; for (const w of [...c.manager.windows]) c.closeWindow(w, true); c.render(); });
}
async function point(page, id) {
  return page.evaluate(id => { const c = bufferComputer; c.render(); const r = c.ui.regions.find(r => r.id === id); if (!r) throw Error("Missing " + id); return c.screen.client(r.x + (r.drawing ? r.width * .6 : Math.min(1.5, r.width / 2)), r.y + (r.drawing ? r.height * .6 : .5)); }, id);
}
const click = async (page, id) => { const p = await point(page, id); await page.mouse.click(p.x, p.y); await page.evaluate(() => bufferComputer.render()); };
async function drawHelp(page) {
  if (await page.evaluate(() => bufferComputer.ui.regions.some(r => r.id === "bar-Help"))) await click(page, "bar-Help");
  else {
    await click(page, "bar-more");
    const id = await page.evaluate(() => bufferComputer.ui.regions.find(r => r.id.startsWith("menu-") && r.label.trim() === "Help")?.id);
    await click(page, id);
  }
  const id = await page.evaluate(() => bufferComputer.ui.regions.find(r => r.id.startsWith("menu-") && r.label.trim() === "Draw help")?.id);
  await click(page, id);
}
const shortcut = page => page.keyboard.press("Control+Alt+Shift+K");
test.beforeEach(({ page }) => { page.errors = []; page.on("pageerror", e => page.errors.push(e.message)); });
test.afterEach(({ page }) => expect(page.errors).toEqual([]));

test("Draw uses compact canvas overlays and left tools; help opens from the contextual menu", async ({ page }) => {
  await ready(page);
  const id = await page.evaluate(() => { const c = bufferComputer, w = c.openApp("draw", { path: "/Projects/refined.ascii.json" }, { animate: false, bounds: { x: 10, y: 4, width: 90, height: 31 } }); c.render(); return w.id; });
  const geometry = await page.evaluate(id => {
    const c = bufferComputer, find = suffix => c.ui.regions.find(r => r.id === id + suffix), canvas = find("-canvas"), save = find("-save"), help = find("-help"), brush = find("-tool-brush"), pan = find("-tool-pan");
    return { canvas, save, help, brush, pan, bg: c.buffer.get(save.x, save.y).backgroundColor, theme: c.ui.theme, chars: c.manager.active.data.cells.size };
  }, id);
  expect(geometry.canvas.tooltip).toBeUndefined(); expect(geometry.save.y).toBe(geometry.canvas.y);
  expect(geometry.help).toBeUndefined();
  expect(geometry.brush.x).toBeLessThan(geometry.canvas.x + 7); expect(geometry.pan.y).toBeGreaterThan(geometry.brush.y);
  expect(geometry.bg).not.toBe(geometry.theme.panel); expect(geometry.chars).toBe(0);
  const p = await point(page, id + "-canvas"); await page.mouse.move(p.x, p.y); await page.waitForTimeout(850);
  expect(await page.evaluate(() => bufferComputer.tooltips.visible)).toBeFalsy();
  await drawHelp(page); await expect.poll(() => page.evaluate(() => bufferComputer.dialog?.title)).toBe("Draw help");
  expect(await page.evaluate(() => bufferComputer.dialog.text)).toContain("Wheel pans"); await page.keyboard.press("Escape");
  await click(page, id + "-brush"); await page.locator("textarea").fill("@"); await page.keyboard.press("Enter"); await click(page, id + "-canvas");
  await expect.poll(() => page.evaluate(() => bufferComputer.manager.active.data.cells.size)).toBe(1);
  await click(page, id + "-undo"); expect(await page.evaluate(() => bufferComputer.manager.active.data.cells.size)).toBe(0);
  await click(page, id + "-redo"); expect(await page.evaluate(() => bufferComputer.manager.active.data.cells.size)).toBe(1);
  await click(page, id + "-save"); await expect.poll(() => page.evaluate(() => bufferComputer.fs.stat("/Projects/refined.ascii.json")?.type)).toBe("file");
});

test("search opens while editing, restores selection on Escape, and launches apps and virtual files", async ({ page }) => {
  for (const route of routes) {
    await ready(page, route);
    const id = await page.evaluate(() => { const c = bufferComputer, w = c.openApp("code", { path: "/Projects/draft.js", text: "draft" }, { animate: false }); c.render(); return w.id; });
    await click(page, id + "-source"); await page.locator("textarea").fill("const draft = 42;"); await page.locator("textarea").evaluate(el => el.setSelectionRange(6, 11));
    await shortcut(page); await expect.poll(() => page.evaluate(() => bufferComputer.dialog?.kind)).toBe("search");
    await expect(page.locator("textarea")).toBeFocused(); await page.locator("textarea").fill("no-such-result-zz");
    expect(await page.evaluate(() => bufferComputer.dialog.results.length)).toBe(0); await page.keyboard.press("Enter");
    expect(await page.evaluate(() => bufferComputer.dialog.kind)).toBe("search"); await page.keyboard.press("Escape");
    await expect(page.locator("textarea")).toBeFocused(); expect(await page.locator("textarea").inputValue()).toBe("const draft = 42;");
    expect(await page.locator("textarea").evaluate(el => [el.selectionStart, el.selectionEnd])).toEqual([6, 11]);
    await shortcut(page); await page.locator("textarea").fill("calculator"); await page.keyboard.press("Shift+Tab");
    expect(await page.evaluate(() => bufferComputer.ui.focus)).toBe("dialog-search-close"); await page.keyboard.press("Enter");
    expect(await page.evaluate(() => bufferComputer.dialog)).toBe(null); expect(await page.evaluate(() => bufferComputer.manager.active.app)).toBe("code");
    await shortcut(page); await page.keyboard.press("Tab"); await page.keyboard.press("Tab");
    expect(await page.evaluate(() => bufferComputer.dialog.selected)).toBe(1); await page.keyboard.press("Enter");
    await expect.poll(() => page.evaluate(() => bufferComputer.manager.active.app)).toBe("code");
    await shortcut(page); await page.locator("textarea").fill("calculator"); await page.keyboard.press("Enter");
    await expect.poll(() => page.evaluate(() => bufferComputer.manager.active.app)).toBe("calculator");
    expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.text, id)).toBe("const draft = 42;");
    await page.evaluate(() => bufferComputer.fs.write("/Projects/Refinement note.txt", "Saved through the virtual disk."));
    await click(page, "bar-search"); await page.locator("textarea").fill("refinement note"); await page.keyboard.press("Enter");
    await expect.poll(() => page.evaluate(() => bufferComputer.manager.active.data.path)).toBe("/Projects/Refinement note.txt");
    expect(await page.evaluate(() => bufferComputer.manager.active.data.text)).toBe("Saved through the virtual disk.");
  }
});

test("search owns keys and backdrop clicks, refreshes files, and preserves an existing save dialog", async ({ page }) => {
  await ready(page);
  const id = await page.evaluate(() => { const c = bufferComputer, w = c.openApp("draw", {}, { animate: false }); c.render(); return w.id; });
  await shortcut(page); await page.locator("textarea").fill("fresh searchable");
  await page.evaluate(() => bufferComputer.fs.write("/Projects/fresh searchable.txt", "content"));
  await expect.poll(() => page.evaluate(() => bufferComputer.dialog.results[0]?.path)).toBe("/Projects/fresh searchable.txt");
  await page.keyboard.press("Control+s"); expect(await page.evaluate(() => bufferComputer.fs.stat(bufferComputer.manager.active.data.path)?.type)).toBeUndefined();
  await page.mouse.click(20, 850); await expect.poll(() => page.evaluate(() => bufferComputer.dialog)).toBe(null);
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.cells.size, id)).toBe(0);
  const modal = await page.evaluate(() => { const c = bufferComputer, w = c.openApp("code", { text: "unsaved", dirty: true }, { animate: false }); c.closeWindow(w); c.render(); return c.dialog.id; });
  await shortcut(page); expect(await page.evaluate(() => bufferComputer.dialog.id)).toBe(modal);
  expect(await page.evaluate(() => !!bufferComputer.dialog.saveClose)).toBe(true); await page.keyboard.press("Escape");
});

test("date, search and overflow menus remain separate on coarse narrow grids; Draw retains its tools", async ({ page }) => {
  for (const route of routes) {
    await page.setViewportSize({ width: 390, height: 844 }); await ready(page, route); await page.evaluate(() => bufferComputer.setSetting("characterSize", 24));
    const layout = await page.evaluate(() => { const c = bufferComputer; c.render(); return { cols: c.screen.cols, clock: c.ui.regions.find(r => r.id === "bar-clock"), search: c.ui.regions.find(r => r.id === "bar-search"), more: c.ui.regions.find(r => r.id === "bar-more") }; });
    expect(layout.clock.label).toMatch(/^[A-Za-z]{3} [A-Za-z]{3} \d{1,2} \d{2}:\d{2}$/);
    expect(layout.more.x + layout.more.width).toBeLessThanOrEqual(layout.clock.x);
    expect(layout.clock.x + layout.clock.width).toBeLessThanOrEqual(layout.search.x); expect(layout.search.x + layout.search.width).toBeLessThanOrEqual(layout.cols);
    await click(page, "bar-search"); await page.locator("textarea").fill("draw"); await page.keyboard.press("Enter");
    await expect.poll(() => page.evaluate(() => bufferComputer.manager.active.app)).toBe("draw");
    const id = await page.evaluate(() => bufferComputer.manager.active.id); await drawHelp(page); expect(await page.evaluate(() => bufferComputer.dialog.title)).toBe("Draw help"); await page.keyboard.press("Escape");
    await page.evaluate(() => { const c = bufferComputer; c.manager.active.bounds.height = 10; c.render(); });
    await click(page, id + "-tool-more");
    const pan = await page.evaluate(() => [...bufferComputer.ui.regions].reverse().find(r => r.id.startsWith("menu-") && r.label.trim() === "Pan")?.id);
    expect(pan).toBeTruthy(); await click(page, pan); expect(await page.evaluate(() => bufferComputer.manager.active.data.tool)).toBe("pan");
  }
});

test("touch strokes stop at floating tools instead of bridging through them", async ({ page }) => {
  await ready(page);
  const keys = await page.evaluate(() => {
    const c = bufferComputer, w = c.openApp("draw", {}, { animate: false, bounds: { x: 20, y: 5, width: 80, height: 32 } }); c.render();
    const send = (type, x, y) => { const p = c.screen.client(w.bounds.x + x + .5, w.bounds.y + y + .5); document.getElementById("stage").dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 71, pointerType: "touch", button: 0, clientX: p.x, clientY: p.y })); };
    send("pointerdown", 9, 10); send("pointermove", 4, 10); send("pointermove", 4, 20); send("pointerup", 4, 20);
    return [...w.data.cells.keys()].sort();
  });
  expect(keys).toEqual(["3,18", "8,8"]);
});

test("shrinking below the desktop minimum closes Search safely and retains documents", async ({ page }) => {
  await ready(page);
  const id = await page.evaluate(() => bufferComputer.openApp("code", { text: "kept draft", dirty: true }, { animate: false }).id);
  await shortcut(page); await expect.poll(() => page.evaluate(() => bufferComputer.dialog?.kind)).toBe("search");
  await page.setViewportSize({ width: 180, height: 260 }); await expect.poll(() => page.evaluate(() => bufferComputer.dialog)).toBe(null);
  await shortcut(page); expect(await page.evaluate(() => bufferComputer.dialog)).toBe(null);
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.text, id)).toBe("kept draft");
  await page.setViewportSize({ width: 1440, height: 960 });
  await expect.poll(() => page.evaluate(() => bufferComputer.screen.cols >= 25 && bufferComputer.screen.rows >= 21)).toBe(true);
  await shortcut(page); await expect.poll(() => page.evaluate(() => bufferComputer.dialog?.kind)).toBe("search");
});
