import { signIn } from "./computer-session.js";
import { test, expect } from "@playwright/test";

async function ready(page, route = "/computer.html") {
  await page.goto(route); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
  await page.evaluate(async () => {
    const c = window.bufferComputer ?? window.bufferDesktop;
    if (window.bufferComputer) { await c.setSetting("motion", false); await c.setSetting("idleEnabled", false); for (const w of [...c.manager.windows]) c.closeWindow(w, true); }
    else c.state.paused = true;
    await c.screen.display.ready; c.render();
  });
}
const click = async (page, id) => {
  const p = await page.evaluate(async id => {
    const c = window.bufferComputer ?? window.bufferDesktop;
    await new Promise(requestAnimationFrame); await c.screen.display.ready; await new Promise(requestAnimationFrame); c.render();
    const r = c.ui.regions.find(r => r.id === id); if (!r) throw Error("Missing " + id);
    return c.screen.client(r.x + r.width / 2, r.y + Math.min(.5, r.height / 2));
  }, id);
  await page.mouse.click(p.x, p.y); await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).render());
};
async function menuLabel(page, label) {
  const id = await page.evaluate(label => (window.bufferComputer ?? window.bufferDesktop).ui.regions.find(r => r.id.startsWith("menu-") && r.label.trim().replace(/^\* /, "") === label)?.id, label);
  if (!id) throw Error("Missing menu " + label); await click(page, id);
}
async function openHelpMenu(page) {
  await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).render());
  if (await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).ui.regions.some(r => r.id === "bar-Help"))) await click(page, "bar-Help");
  else { await click(page, "bar-more"); await menuLabel(page, "Help"); }
}
const open = (page, app) => page.evaluate(app => { const c = bufferComputer, w = c.openApp(app, {}, { animate: false }); c.render(); return w.id; }, app);
test.beforeEach(({ page }) => { page.errors = []; page.on("pageerror", e => page.errors.push(e.message)); });
test.afterEach(({ page }) => expect(page.errors).toEqual([]));

test("Help follows every registered app, program windows and both desktop interfaces", async ({ page }) => {
  test.setTimeout(90000); await ready(page);
  const apps = await page.evaluate(() => bufferComputer.applications.map(a => ({ id: a.id, name: a.name, description: a.description })));
  for (const app of [...apps, { id: "program", name: "Program" }]) {
    const id = await open(page, app.id); await openHelpMenu(page); await menuLabel(page, app.name + " help");
    const doc = await page.evaluate(() => ({ ...bufferComputer.dialog, visible: bufferComputer.buffer.text() }));
    expect(doc.kind).toBe("help"); expect(doc.title).toBe(app.name + " help"); expect(doc.text).toContain("Controls");
    if (app.description) expect(doc.text).toContain(app.description);
    expect(doc.visible).toContain("Close");
    await page.keyboard.press("Escape"); await page.evaluate(id => { bufferComputer.closeWindow(bufferComputer.manager.windows.find(w => w.id === id), true); bufferComputer.render(); }, id);
  }
  await openHelpMenu(page); await menuLabel(page, "Computer help"); expect(await page.evaluate(() => bufferComputer.dialog.text)).toContain("text-based desktop");
  await ready(page, "/playroom.html"); await openHelpMenu(page); await menuLabel(page, "Playroom help"); expect(await page.evaluate(() => bufferComputer.dialog.text)).toContain("editable character experiments");
});

test("playground Help follows Effects and Automata, with explicit panel help and full scrolling", async ({ page }) => {
  await ready(page, "/"); await openHelpMenu(page); await menuLabel(page, "Dynamic effects help");
  expect(await page.evaluate(() => bufferDesktop.buffer.text())).toContain("software 3D");
  await page.keyboard.press("Escape"); await page.evaluate(() => { bufferDesktop.setMode("automata"); bufferDesktop.render(); });
  await openHelpMenu(page); await menuLabel(page, "Cellular automata help");
  expect(await page.evaluate(() => bufferDesktop.buffer.text())).toContain("cellular automata");
  await page.keyboard.press("Escape"); await openHelpMenu(page); await menuLabel(page, "Tools & panels"); await menuLabel(page, "Sprites help");
  expect(await page.evaluate(() => bufferDesktop.buffer.text())).toContain("Sprites help");
  await page.keyboard.press("Escape"); await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => bufferDesktop.setCharacterSize(24)); await openHelpMenu(page); await menuLabel(page, "Cellular automata help");
  await page.keyboard.press("End"); await page.evaluate(() => bufferDesktop.render());
  expect(await page.evaluate(() => bufferDesktop.buffer.text())).toContain("zoom.");
  await page.keyboard.press("Home"); await page.evaluate(() => bufferDesktop.render());
  expect(await page.evaluate(() => bufferDesktop.buffer.text())).toContain("Build and explore");
});

test("all broad surfaces stay quiet while explicit buttons retain delayed tooltips", async ({ page }) => {
  await ready(page);
  for (const app of ["effects", "graph", "wobble", "code", "notebook", "terminal", "program"]) {
    const id = await open(page, app);
    const target = await page.evaluate(id => {
      const c = bufferComputer, r = c.ui.regions.find(r => r.win?.id === id && (r.viewport || r.creative || r.program || r.input && r.height > 1 || r.inline));
      if (!r) throw Error("Missing app surface " + id);
      return c.screen.client(r.x + r.width * .6, r.y + r.height * .6);
    }, id);
    await page.mouse.move(target.x, target.y); await page.waitForTimeout(700);
    expect(await page.evaluate(() => ({ visible: bufferComputer.tooltips.visible, layout: bufferComputer.tooltips.layout }))).toEqual({ visible: false, layout: null });
    await page.evaluate(id => { bufferComputer.closeWindow(bufferComputer.manager.windows.find(w => w.id === id), true); bufferComputer.render(); }, id);
  }
  const p = await page.evaluate(async () => { const c = bufferComputer; await new Promise(requestAnimationFrame); await c.screen.display.ready; await new Promise(requestAnimationFrame); c.render(); const r = c.ui.regions.find(r => r.id === "bar-Help"); return c.screen.client(r.x + r.width / 2, .5); });
  await page.mouse.move(p.x, p.y); await expect.poll(() => page.evaluate(() => bufferComputer.tooltips.layout?.id)).toBe("bar-Help");
  expect(await page.locator("[title], [role=tooltip]").count()).toBe(0);
});

test("narrow Help pages, wheel and resize never change the underlying canvas", async ({ page }) => {
  for (const route of ["/computer.html", "/playroom.html"]) {
    await page.setViewportSize({ width: 390, height: 844 }); await ready(page, route);
    await page.evaluate(() => bufferComputer.setSetting("characterSize", 24)); const id = await open(page, "draw");
    expect(await page.evaluate(id => bufferComputer.ui.regions.some(r => r.id === id + "-help"), id)).toBe(false);
    await openHelpMenu(page); await menuLabel(page, "Draw help");
    expect(await page.evaluate(() => bufferComputer.dialog.helpMaxScroll)).toBeGreaterThan(0);
    await page.keyboard.press("PageDown"); expect(await page.evaluate(() => bufferComputer.dialog.scroll)).toBeGreaterThan(0);
    await page.keyboard.press("End"); await page.evaluate(() => bufferComputer.render());
    expect(await page.evaluate(() => bufferComputer.dialog.scroll === bufferComputer.dialog.helpMaxScroll)).toBe(true);
    await page.keyboard.press("Home");
    const p = await page.evaluate(() => { const c = bufferComputer, r = c.ui.regions.find(r => r.id === "dialog-help-text"); return c.screen.client(r.x + 3, r.y + 3); });
    await page.mouse.move(p.x, p.y); await page.mouse.wheel(0, 120); await expect.poll(() => page.evaluate(() => bufferComputer.dialog.scroll)).toBeGreaterThan(0);
    await page.setViewportSize({ width: 1440, height: 960 }); await page.evaluate(() => bufferComputer.render());
    expect(await page.evaluate(() => Number.isFinite(bufferComputer.dialog.scroll) && bufferComputer.dialog.scroll <= bufferComputer.dialog.helpMaxScroll)).toBe(true);
    await page.keyboard.press("Escape"); expect(await page.evaluate(id => { const w = bufferComputer.manager.windows.find(w => w.id === id); return [w.data.cells.size, w.data.camera.zoom]; }, id)).toEqual([0, 1]);
  }
});

test("Help owns its keys and restores the editor and selection on close", async ({ page }) => {
  await ready(page); const id = await open(page, "code"); await click(page, id + "-source");
  await page.locator("textarea").fill("const example = 123;\n"); await page.evaluate(() => document.querySelector("textarea").setSelectionRange(6, 13));
  await openHelpMenu(page); await menuLabel(page, "Code help"); await page.keyboard.type("should not edit"); await page.keyboard.press("Control+s");
  await page.keyboard.press("Escape");
  expect(await page.locator("textarea").inputValue()).toBe("const example = 123;\n");
  expect(await page.evaluate(() => { const e = document.querySelector("textarea"); return [document.activeElement === e, e.selectionStart, e.selectionEnd]; })).toEqual([true, 6, 13]);
});

test("touch scrolling Help stays inside the reader", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await ready(page); await page.evaluate(() => bufferComputer.setSetting("characterSize", 24));
  const id = await open(page, "draw"); await openHelpMenu(page); await menuLabel(page, "Draw help");
  const points = await page.evaluate(() => { const c = bufferComputer, r = c.ui.regions.find(r => r.id === "dialog-help-text"); return { start: c.screen.client(r.x + 3, r.y + r.height - 2), end: c.screen.client(r.x + 3, r.y + 2) }; });
  await page.dispatchEvent("#stage", "pointerdown", { pointerId: 71, pointerType: "touch", button: 0, clientX: points.start.x, clientY: points.start.y });
  await page.dispatchEvent("#stage", "pointermove", { pointerId: 71, pointerType: "touch", clientX: points.end.x, clientY: points.end.y });
  await page.dispatchEvent("#stage", "pointerup", { pointerId: 71, pointerType: "touch", button: 0, clientX: points.end.x, clientY: points.end.y });
  await page.evaluate(() => bufferComputer.render()); expect(await page.evaluate(() => bufferComputer.dialog.scroll)).toBeGreaterThan(0);
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.cells.size, id)).toBe(0);
});
