import { signIn } from "./computer-session.js";
import { test, expect } from "@playwright/test";
import { scrollbarPoint, clickScrollbar, focusScrollbar } from "./scrollbar-helpers.js";
async function ready(page, route = "/computer.html") {
  await page.goto(route); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
  await page.evaluate(async () => {
    const c = window.bufferComputer ?? window.bufferDesktop;
    if (window.bufferComputer) { await c.setSetting("idleEnabled", false); await c.setSetting("motion", false); for (const w of [...c.manager.windows]) c.closeWindow(w, true); }
    else { c.state.paused = true; c.state.inspector = false; }
    await c.screen.display.ready; c.render();
  });
}
const open = (page, app = "settings", data = {}, bounds = { x: 8, y: 3, width: 54, height: 20 }) => page.evaluate(({ app, data, bounds }) => {
  const c = bufferComputer, w = c.openApp(app, data, { animate: false, bounds }); c.render(); return w.id;
}, { app, data, bounds });
const read = (page, id) => page.evaluate(async id => { await new Promise(requestAnimationFrame); const c = window.bufferComputer ?? window.bufferDesktop; c.render(); const r = c.ui.regions.find(r => r.id === id); return { value: r.scrollbar.model.get(), max: r.max, viewport: r.scrollbar.model.viewport }; }, id);
const render = page => page.evaluate(async () => { await new Promise(requestAnimationFrame); (window.bufferComputer ?? window.bufferDesktop).render(); });
test.beforeEach(({ page }) => { page.errors = []; page.on("pageerror", e => page.errors.push(e.message)); });
test.afterEach(({ page }) => expect(page.errors).toEqual([]));

test("classic arrows, page clicks, keys and range semantics work on every interface", async ({ page }) => {
  for (const route of ["/computer.html", "/playroom.html", "/"]) {
    await ready(page, route);
    const owner = route === "/" ? "code" : await open(page);
    if (route === "/") await page.evaluate(() => { bufferDesktop.openWindow("code"); bufferDesktop.windows.get("code").h = 12; bufferDesktop.render(); });
    const bar = await clickScrollbar(page, owner, "increase"); expect((await read(page, bar.id)).value).toBe(1);
    await page.keyboard.press("End"); await render(page); expect((await read(page, bar.id)).value).toBe((await read(page, bar.id)).max);
    await page.keyboard.press("Home"); await render(page); expect((await read(page, bar.id)).value).toBe(0);
    await page.keyboard.press("PageDown"); await render(page);
    const paged = await read(page, bar.id); expect(paged.value).toBe(Math.min(paged.max, paged.viewport - 1));
    await page.keyboard.press("Home"); await render(page); await clickScrollbar(page, owner, "after"); expect((await read(page, bar.id)).value).toBeGreaterThan(0);
    const semantics = await page.evaluate(id => {
      const el = document.getElementById("grid-control-" + id), target = el.getAttribute("aria-controls");
      return { role: el.getAttribute("role"), orientation: el.getAttribute("aria-orientation"), current: Number(el.getAttribute("aria-valuenow")), max: Number(el.getAttribute("aria-valuemax")), target: !!document.getElementById(target) };
    }, bar.id);
    expect(semantics).toMatchObject({ role: "scrollbar", orientation: "vertical", target: true }); expect(semantics.current).toBeLessThanOrEqual(semantics.max);
    await page.evaluate(id => { const c = window.bufferComputer ?? window.bufferDesktop; c.ui.focus = null; document.getElementById("grid-control-" + id).click(); }, bar.id);
    await page.keyboard.press("Home"); await render(page); expect((await read(page, bar.id)).value).toBe(0);
  }
});

test("both editor thumbs drag beyond their tracks without moving the window or editing text", async ({ page }) => {
  await ready(page); const text = Array.from({ length: 100 }, (_, i) => `L${String(i).padStart(3, "0")} ` + "x".repeat(180)).join("\n"), id = await open(page, "code", { text });
  const bounds = await page.evaluate(id => ({ ...bufferComputer.manager.windows.find(w => w.id === id).bounds }), id);
  for (const axis of ["y", "x"]) {
    const exact = id + "-source-editor-" + axis, from = await scrollbarPoint(page, id, "thumb", axis, exact), to = await scrollbarPoint(page, id, "end", axis, exact);
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 8 }); await page.mouse.up(); await render(page);
    const state = await read(page, exact); expect(state.value).toBe(state.max);
  }
  expect(await page.evaluate(id => { const w = bufferComputer.manager.windows.find(w => w.id === id); return [w.bounds, w.data.text]; }, id)).toEqual([bounds, text]);
});

test("hold repeats, pauses off the arrow, and stops on release and blur", async ({ page }) => {
  await ready(page); const id = await open(page, "settings", {}, { x: 8, y: 3, width: 44, height: 12 });
  const p = await scrollbarPoint(page, id, "increase"); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.waitForTimeout(540); await render(page);
  expect((await read(page, p.id)).value).toBeGreaterThan(2);
  await page.evaluate(() => { const c = bufferComputer; c.idle.enabled = true; c.idle.lastActivity = performance.now() - 60000; c.render(); });
  expect(await page.evaluate(() => [bufferComputer.idleState, !!bufferComputer.scrollbars.active])).toEqual(["active", true]);
  await page.mouse.move(p.x - 100, p.y); const paused = (await read(page, p.id)).value; await page.waitForTimeout(200); expect((await read(page, p.id)).value).toBe(paused);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(500); expect((await read(page, p.id)).value).toBeGreaterThan(paused);
  await page.mouse.up(); const released = (await read(page, p.id)).value; await page.waitForTimeout(200); expect((await read(page, p.id)).value).toBe(released);
  await page.mouse.down(); await page.evaluate(() => window.dispatchEvent(new Event("blur"))); const blurred = (await read(page, p.id)).value;
  await page.waitForTimeout(450); await page.mouse.up(); expect((await read(page, p.id)).value).toBe(blurred);
});

test("wheel accumulation and Shift-wheel move the owning editor without changing its caret", async ({ page }) => {
  await ready(page); const id = await open(page, "code", { text: Array.from({ length: 80 }, () => "W".repeat(200)).join("\n") });
  const p = await page.evaluate(id => { const c = bufferComputer, r = c.ui.regions.find(r => r.id === id + "-source"); return { ...c.screen.client(r.x + 3, r.y + 2), dy: c.screen.cellHeight * .3, dx: c.screen.cellWidth * 3 }; }, id);
  for (let i = 0; i < 3; i++) await page.dispatchEvent("#stage", "wheel", { clientX: p.x, clientY: p.y, deltaY: p.dy });
  expect((await read(page, id + "-source-editor-y")).value).toBe(0);
  await page.dispatchEvent("#stage", "wheel", { clientX: p.x, clientY: p.y, deltaY: p.dy }); await render(page);
  expect((await read(page, id + "-source-editor-y")).value).toBe(1);
  await page.dispatchEvent("#stage", "wheel", { clientX: p.x, clientY: p.y, deltaY: p.dx, shiftKey: true }); await render(page);
  expect((await read(page, id + "-source-editor-x")).value).toBe(3);
});

test("manual editor scrolling maps clicks to the shown text and typing reveals the preserved insertion point", async ({ page }) => {
  await ready(page); const text = Array.from({ length: 100 }, (_, i) => `L${String(i).padStart(3, "0")} ` + "a".repeat(100)).join("\n"), id = await open(page, "notebook", { text });
  const yBar = id + "-source-editor-y"; await focusScrollbar(page, id, "y", yBar); await page.keyboard.press("End"); await render(page);
  const p = await page.evaluate(id => { const c = bufferComputer, r = c.ui.regions.find(r => r.id === id + "-source"), v = r.editorViewport; return { ...c.screen.client(r.x + v.x + 2.2, r.y + .3), line: v.state.y }; }, id);
  await page.mouse.click(p.x, p.y);
  expect(await page.locator("textarea").evaluate(e => e.selectionStart)).toBe(text.indexOf(`L${String(p.line).padStart(3, "0")}`) + 2);
  const selection = await page.locator("textarea").evaluate(e => e.selectionStart);
  await focusScrollbar(page, id, "y", yBar); await page.keyboard.press("Home"); await render(page); expect((await read(page, yBar)).value).toBe(0);
  await page.keyboard.press("Tab"); await page.keyboard.type("Z"); await render(page);
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.text, id)).toBe(text.slice(0, selection) + "Z" + text.slice(selection));
  expect((await read(page, yBar)).value).toBeGreaterThan(0);
});

test("Terminal follows the tail until scrolled, then anchors history through append and trimming", async ({ page }) => {
  await ready(page); const id = await open(page, "terminal", {}, { x: 5, y: 3, width: 60, height: 25 });
  await page.evaluate(id => { const c = bufferComputer, d = c.manager.windows.find(w => w.id === id).data; d.shell.output = Array.from({ length: 600 }, (_, i) => "entry " + i); d.scroll = 0; c.render(); }, id);
  const bar = await focusScrollbar(page, id); await page.keyboard.press("Home"); await render(page);
  const top = () => page.evaluate(id => { const c = bufferComputer, r = c.ui.regions.find(r => r.id === id + "-terminal"); return Array.from({ length: Math.min(20, r.width) }, (_, x) => c.buffer.get(r.x + x, r.y).c).join("").trim(); }, id);
  expect(await top()).toBe("entry 0");
  await page.keyboard.press("PageDown"); await page.keyboard.press("PageDown"); await render(page); const reading = await top();
  await page.evaluate(id => { const c = bufferComputer, shell = c.manager.windows.find(w => w.id === id).data.shell; for (let i = 600; i < 610; i++) shell.print("entry " + i); c.render(); }, id);
  expect(await top()).toBe(reading);
  await focusScrollbar(page, id); await page.keyboard.press("End"); await render(page);
  await page.evaluate(id => { const c = bufferComputer; c.manager.windows.find(w => w.id === id).data.shell.print("latest"); c.render(); }, id);
  const end = await read(page, bar.id); expect(end.value).toBe(end.max);
});

test("Escape restores a drag and resizing or closing cancels capture without leaking input", async ({ page }) => {
  await ready(page); const id = await open(page);
  const p = await scrollbarPoint(page, id, "thumb"), to = await scrollbarPoint(page, id, "end");
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(to.x, to.y); await page.keyboard.press("Escape"); await render(page);
  expect((await read(page, p.id)).value).toBe(0); expect(await page.evaluate(() => !!bufferComputer.scrollbars.active)).toBe(false); await page.mouse.up();
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.setViewportSize({ width: 850, height: 650 }); await render(page);
  await expect.poll(() => page.evaluate(() => !!bufferComputer.scrollbars.active)).toBe(false); await page.mouse.up();
  const again = await scrollbarPoint(page, id, "thumb"); await page.mouse.move(again.x, again.y); await page.mouse.down();
  await page.evaluate(id => { const c = bufferComputer; c.closeWindow(c.manager.windows.find(w => w.id === id), true); c.render(); }, id);
  expect(await page.evaluate(() => !!bufferComputer.scrollbars.active)).toBe(false); await page.mouse.up();
});

test("catalogs scroll to their last entries, and canvas wheels retain pan/zoom", async ({ page }) => {
  await ready(page); const id = await open(page, "launcher"); const bar = await focusScrollbar(page, id); await page.keyboard.press("End"); await render(page);
  const last = await page.evaluate(() => bufferComputer.applications.filter(a => a.launcher !== false).at(-1).id);
  expect(await page.evaluate(({ id, last }) => bufferComputer.ui.regions.some(r => r.id === id + "-launch-" + last), { id, last })).toBe(true);
  expect((await read(page, bar.id)).value).toBe((await read(page, bar.id)).max);
  const draw = await open(page, "draw"); const before = await page.evaluate(id => ({ ...bufferComputer.manager.windows.find(w => w.id === id).data.camera }), draw);
  const p = await page.evaluate(id => { const c = bufferComputer, r = c.ui.regions.find(r => r.id === id + "-canvas"); return c.screen.client(r.x + r.width * .7, r.y + r.height * .7); }, draw);
  await page.mouse.move(p.x, p.y); await page.mouse.wheel(0, 70);
  await expect.poll(() => page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.camera.y, draw)).not.toBe(before.y);
  await ready(page, "/"); await page.evaluate(() => { bufferDesktop.openWindow("sprites"); bufferDesktop.render(); });
  await focusScrollbar(page, "sprites"); await page.keyboard.press("End"); await render(page);
  expect(await page.evaluate(() => bufferDesktop.ui.regions.some(r => r.id === "sprite-" + bufferDesktop.sprites.at(-1).id))).toBe(true);
});

test("Option track jumps and held page clicks stop when the thumb reaches the pointer", async ({ page }) => {
  await ready(page); const id = await open(page, "settings", {}, { x: 8, y: 3, width: 44, height: 12 });
  let p = await scrollbarPoint(page, id, "after"); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.waitForTimeout(700); await render(page);
  const paged = (await read(page, p.id)).value; await page.waitForTimeout(250); expect((await read(page, p.id)).value).toBe(paged); await page.mouse.up();
  await focusScrollbar(page, id); await page.keyboard.press("Home"); await render(page);
  p = await scrollbarPoint(page, id, "after");
  await page.keyboard.down("Alt"); await page.mouse.click(p.x, p.y); await page.keyboard.up("Alt"); await render(page);
  const g = p.geometry, coordinate = Math.min(g.length - g.arrow - .1, g.start + g.thumb + .5);
  expect((await read(page, p.id)).value).toBe(Math.max(0, Math.min(g.max, Math.round((coordinate - g.arrow - g.thumb / 2) * g.max / g.travel))));
});

test("nested lists scroll first, chain at their boundary and never scroll another window", async ({ page }) => {
  await ready(page); const id = await open(page, "music", {}, { x: 8, y: 3, width: 54, height: 22 });
  await page.evaluate(id => { const c = bufferComputer; c.manager.windows.find(w => w.id === id).data.results = Array.from({ length: 60 }, (_, i) => ({ name: "Station " + i, url_resolved: "https://example.com/" + i })); c.render(); }, id);
  const parent = id + "-utility-scroll-y", child = id + "-stations-scroll-y";
  const p = await page.evaluate(id => { const c = bufferComputer, r = c.ui.regions.find(r => r.id === id + "-stations-scroll-view"); return c.screen.client(r.x + 3, r.y + .5); }, id);
  await page.dispatchEvent("#stage", "wheel", { clientX: p.x, clientY: p.y, deltaY: 100 }); await render(page);
  expect((await read(page, child)).value).toBeGreaterThan(0); expect((await read(page, parent)).value).toBe(0);
  await focusScrollbar(page, id, "y", child); await page.keyboard.press("End"); await render(page);
  await page.dispatchEvent("#stage", "wheel", { clientX: p.x, clientY: p.y, deltaY: 100 }); await render(page); expect((await read(page, parent)).value).toBeGreaterThan(0);
  const other = await open(page, "settings", {}, { x: 70, y: 4, width: 46, height: 16 });
  const before = (await read(page, other + "-settings-scroll-y")).value;
  await page.dispatchEvent("#stage", "wheel", { clientX: p.x, clientY: p.y, deltaY: -100 }); await render(page);
  expect((await read(page, other + "-settings-scroll-y")).value).toBe(before);
});

test("narrow high-DPR windows with a strong lens keep both axes reachable and clamp after reflow", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await context.newPage(), errors = []; page.on("pageerror", e => errors.push(e.message)); try {
    await ready(page); await page.evaluate(async () => { await bufferComputer.setSetting("characterSize", 24); await bufferComputer.setSetting("display", { fisheyeStrength: .35 }); await bufferComputer.screen.display.ready; });
    const id = await open(page, "clock", {}, { x: 0, y: 2, width: 27, height: 17 });
    const x = await focusScrollbar(page, id, "x"); await page.keyboard.press("End"); await render(page); expect((await read(page, x.id)).value).toBe(x.max);
    await page.keyboard.press("Home"); await render(page); expect((await read(page, x.id)).value).toBe(0);
    const y = await clickScrollbar(page, id, "increase"); expect((await read(page, y.id)).value).toBe(1);
    await page.setViewportSize({ width: 1100, height: 900 });
    await expect.poll(() => page.evaluate(() => bufferComputer.screen.cols)).toBeGreaterThan(60);
    await page.evaluate(id => { const c = bufferComputer; c.manager.maximize(c.manager.windows.find(w => w.id === id)); c.render(); }, id);
    expect(await page.evaluate(id => { const w = bufferComputer.manager.windows.find(w => w.id === id); return [w.scrollX ?? 0, w.data.scroll ?? 0]; }, id)).toEqual([0, 0]);
    expect(errors).toEqual([]);
  } finally { await context.close(); }
});

test("touch thumbs reject competing pointers and release on cancellation", async ({ page }) => {
  await ready(page); const id = await open(page), from = await scrollbarPoint(page, id, "thumb"), to = await scrollbarPoint(page, id, "end");
  const send = (type, pointerId, p) => page.evaluate(({ type, pointerId, p }) => document.querySelector("#stage").dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId, pointerType: "touch", button: 0, clientX: p.x, clientY: p.y })), { type, pointerId, p });
  await send("pointerdown", 31, from); await send("pointerdown", 32, to); await send("pointermove", 32, to);
  expect((await read(page, from.id)).value).toBe(0); await send("pointerup", 32, to); expect(await page.evaluate(() => bufferComputer.scrollbars.active.pointerId)).toBe(31);
  await send("pointermove", 31, to); await render(page); expect((await read(page, from.id)).value).toBe((await read(page, from.id)).max);
  await send("pointercancel", 31, to); expect(await page.evaluate(() => !!bufferComputer.scrollbars.active)).toBe(false);
  await focusScrollbar(page, id); await page.keyboard.press("Home"); await render(page); expect((await read(page, from.id)).value).toBe(0);
});

test("scrolling program output and changing focus leave the detached cursor visible", async ({ page }) => {
  await ready(page); const id = await open(page, "code", { text: "// edit", output: Array.from({ length: 40 }, (_, i) => "Output " + i + " ".repeat(2) + "x".repeat(90)) }, { x: 8, y: 3, width: 60, height: 30 });
  const p = await page.evaluate(id => { const c = bufferComputer, r = c.ui.regions.find(r => r.id === id + "-source"); return c.screen.client(r.x + 2, r.y + .5); }, id);
  await page.mouse.click(p.x, p.y); await focusScrollbar(page, id, "y", id + "-output-scroll-y");
  expect(await page.locator("img.desktop-cursor").evaluate(el => !el.hidden)).toBe(true);
  await page.keyboard.press("Home"); await render(page); expect((await read(page, id + "-output-scroll-y")).value).toBe(0);
  await focusScrollbar(page, id, "x", id + "-output-scroll-x"); await page.keyboard.press("End"); await render(page);
  expect((await read(page, id + "-output-scroll-x")).value).toBe((await read(page, id + "-output-scroll-x")).max);
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.text, id)).toBe("// edit");
});
