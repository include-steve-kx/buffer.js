import { signIn } from "./computer-session.js";
import { test, expect } from "@playwright/test";

async function ready(page, route) {
  await page.goto(route); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
  await page.evaluate(async () => { const c = window.bufferComputer ?? window.bufferDesktop; if (window.bufferComputer) { await c.setSetting("motion", false); await c.setSetting("idleEnabled", false); } else c.state.paused = true; await c.screen.display.ready; c.render(); });
}
const point = (page, id) => page.evaluate(id => { const c = window.bufferComputer ?? window.bufferDesktop; c.render(); const r = c.ui.regions.find(r => r.id === id); if (!r) throw Error("Missing " + id); return c.screen.client(r.x + 1.5, r.y + .5); }, id);
const button = (page, id) => page.evaluate(id => { const c = window.bufferComputer ?? window.bufferDesktop; c.render(); const r = c.ui.regions.find(r => r.id === id); if (!r) throw Error("Missing " + id); return { bg: c.buffer.get(r.x, r.y).backgroundColor, ink: c.buffer.get(r.x, r.y).color, text: Array.from({ length: r.width }, (_,x) => c.buffer.get(r.x + x, r.y).c).join(""), focus: c.ui.focus, panel: c.ui.theme.panel, selected: c.ui.theme.selected, normalInk: c.ui.theme.ink }; }, id);
const click = async (page, id) => { const p = await point(page, id); await page.mouse.click(p.x, p.y); };
test.beforeEach(({ page }) => { page.errors = []; page.on("pageerror", e => page.errors.push(e.message)); });
test.afterEach(({ page }) => expect(page.errors).toEqual([]));

test("window controls hover without latching colors after maximize, restore, minimize or refocus", async ({ page }) => {
  for (const route of ["/computer.html", "/playroom.html"]) {
    await ready(page, route);
    const id = await page.evaluate(() => { const c = bufferComputer; for (const w of [...c.manager.windows]) c.closeWindow(w, true); const w = c.openApp("settings", {}, { animate: false }); c.render(); return w.id; });
    for (const control of ["close", "minimize", "maximize"]) {
      const key = `${id}-${control}`, p = await point(page, key); await page.mouse.move(p.x, p.y);
      await expect.poll(async () => { const s = await button(page, key); return s.bg === s.selected; }).toBe(true);
      await page.mouse.move(1300, 700); const s = await button(page, key); expect(s.bg).toBe(s.panel); expect(s.ink).toBe(s.normalInk);
    }
    for (const maximized of [true, false]) {
      await click(page, id + "-maximize"); await page.mouse.move(1300, 700);
      expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).maximized, id)).toBe(maximized);
      const s = await button(page, id + "-maximize"); expect(s.focus).toBe(id + "-maximize"); expect(s.bg).toBe(s.panel); expect(s.text).toContain(maximized ? "=" : "+");
    }
    await click(page, id + "-minimize");
    expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).minimized, id)).toBe(true);
    await page.evaluate(id => { const c = bufferComputer; c.manager.restore(c.manager.windows.find(w => w.id === id)); c.render(); }, id);
    await page.mouse.move(1300, 700); const restored = await button(page, id + "-minimize"); expect(restored.focus).toBe(id + "-minimize"); expect(restored.bg).toBe(restored.panel);
    await click(page, id + "-close"); expect(await page.evaluate(id => bufferComputer.manager.windows.some(w => w.id === id), id)).toBe(false);
  }
  await ready(page, "/");
  await page.evaluate(() => { bufferDesktop.ui.focus = "close-controls"; bufferDesktop.render(); });
  const p = await point(page, "close-controls"); await page.mouse.move(p.x, p.y); let s = await button(page, "close-controls"); expect(s.bg).toBe(s.selected);
  await page.mouse.move(300, 600); s = await button(page, "close-controls"); expect(s.bg).toBe(s.panel); expect(s.focus).toBe("close-controls");
  await click(page, "close-controls"); expect(await page.evaluate(() => bufferDesktop.state.inspector)).toBe(false);
});

test("keyboard focus remains visible without reversing window control colors", async ({ page }) => {
  for (const route of ["/computer.html", "/playroom.html", "/"]) {
    await ready(page, route); let id;
    if (route === "/") id = "close-controls";
    else id = await page.evaluate(() => { const c = bufferComputer; for (const w of [...c.manager.windows]) c.closeWindow(w, true); const w = c.openApp("settings", {}, { animate: false }); c.render(); return w.id + "-maximize"; });
    await page.mouse.move(300, 700); await page.locator("#stage").focus();
    // Place the keyboard immediately before this control in the real Tab order.
    await page.evaluate(id => { const c = window.bufferComputer ?? window.bufferDesktop; c.render(); const list = c.ui.controls(), at = list.findIndex(r => r.id === id); c.ui.focus = list[(at - 1 + list.length) % list.length].id; }, id);
    await page.keyboard.press("Tab"); let s = await button(page, id); expect(s.focus).toBe(id); expect(s.text).toMatch(/\{[x+=]\}/); expect(s.bg).toBe(s.panel); expect(s.ink).toBe(s.normalInk);
    if (route !== "/") { await page.keyboard.press("Enter"); s = await button(page, id); expect(s.text).toContain("{=}"); expect(s.bg).toBe(s.panel); }
  }
});

test("titles stay centered in the whole frame, remain clear of controls at narrow sizes, and still drag", async ({ page }) => {
  for (const route of ["/computer.html", "/playroom.html", "/"]) for (const profile of [{ width: 1440, height: 960, size: 16 }, { width: 576, height: 808, size: 16 }, { width: 390, height: 844, size: 24 }]) {
    await page.setViewportSize({ width: profile.width, height: profile.height }); await ready(page, route);
    const result = await page.evaluate(async ({ route, size }) => {
      const c = window.bufferComputer ?? window.bufferDesktop;
      if (route === "/") await c.setCharacterSize(size); else { await c.setSetting("characterSize", size); for (const w of [...c.manager.windows]) c.closeWindow(w, true); }
      const frames = [];
      for (const app of route === "/" ? ["controls"] : ["settings", "notebook"]) {
        let w;
        if (route !== "/") w = c.openApp(app, app === "notebook" ? { path: "/Projects/a-long-notebook-name-for-a-small-window.txt", text: "Keep this document", dirty: true } : {}, { animate: false, bounds: { x: 2, y: 4, width: c.screen.cols - 4, height: 20 } });
        c.render();
        const r = c.ui.regions.find(r => route === "/" ? r.id === "window-controls" : r.id === w.id + "-title");
        const x = r.x - 1, width = r.width + 2, y = r.y + r.height - 1;
        const chars = Array.from({ length: width }, (_,i) => c.buffer.get(x + i, y));
        const positions = chars.flatMap((v,i) => v.c !== " " && v.color === c.ui.theme.panel && v.backgroundColor === c.ui.theme.selected ? [i] : []);
        const start = positions[0], end = positions.at(-1), label = chars.slice(start, end + 1).map(c => c.c).join("");
        const controls = c.ui.regions.filter(b => route === "/" ? b.id === "close-controls" : [w.id + "-close", w.id + "-minimize", w.id + "-maximize"].includes(b.id));
        frames.push({ label, centerError: Math.abs(start + (end - start + 1) / 2 - width / 2), safe: controls.every(b => y < b.y || y >= b.y + b.height || x + end < b.x || x + start >= b.x + b.width), height: r.height, within: start >= 1 && end < width - 1 });
        if (w) c.closeWindow(w, true);
      }
      return frames;
    }, { route, size: profile.size });
    for (const frame of result) { expect(frame.label).toMatch(/Settings|Notebook|Controls/); expect(frame.centerError).toBeLessThanOrEqual(.5); expect(frame.safe).toBe(true); expect(frame.within).toBe(true); }
    if (profile.width === 390 && route !== "/") expect(result.every(r => r.height === 2)).toBe(true);
  }
  await page.setViewportSize({ width: 1024, height: 768 }); await ready(page, "/computer.html");
  const drag = await page.evaluate(async () => { const c = bufferComputer; await c.setSetting("characterSize", 16); for (const w of [...c.manager.windows]) c.closeWindow(w, true); const w = c.openApp("settings", {}, { animate: false, bounds: { x: 12, y: 5, width: 25, height: 20 } }); c.render(); return { id: w.id, a: c.screen.client(w.bounds.x + 14.5, w.bounds.y + 1.5), b: c.screen.client(w.bounds.x + 19.5, w.bounds.y + 3.5) }; });
  await page.mouse.move(drag.a.x, drag.a.y); await page.mouse.down(); await page.mouse.move(drag.b.x, drag.b.y, { steps: 4 }); await page.mouse.up();
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).bounds, drag.id)).toMatchObject({ x: 17, y: 7 });
});
