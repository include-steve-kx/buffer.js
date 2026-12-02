import { signIn } from "./computer-session.js";
import { test, expect } from "@playwright/test";

async function ready(page, route = "/computer.html") {
  await page.goto(route); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
  await page.evaluate(async () => {
    const c = window.bufferComputer ?? window.bufferDesktop;
    if (window.bufferComputer) { await c.setSetting("motion", false); await c.setSetting("idleEnabled", false); for (const w of [...c.manager.windows]) c.closeWindow(w, true); }
    else c.state.paused = true;
    await document.fonts.ready; await new Promise(requestAnimationFrame); await c.screen.display.ready;
    await new Promise(requestAnimationFrame); c.render();
  });
}
async function click(page, id) {
  const p = await page.evaluate(async id => {
    const c = window.bufferComputer ?? window.bufferDesktop;
    await new Promise(requestAnimationFrame); await c.screen.display.ready; await new Promise(requestAnimationFrame); c.render();
    const r = c.ui.regions.find(r => r.id === id); if (!r) throw Error("Missing control " + id);
    return c.screen.client(r.x + Math.min(2, r.width / 2), r.y + .5);
  }, id);
  await page.mouse.click(p.x, p.y); await page.evaluate(() => new Promise(requestAnimationFrame));
}
async function choose(page, label) {
  const id = await page.evaluate(label => (window.bufferComputer ?? window.bufferDesktop).ui.controls().find(r => r.id.startsWith("menu-") && r.label.trim().replace(/^\* /, "") === label)?.id, label);
  if (!id) throw Error("Missing menu choice " + label); await click(page, id);
}
const presets = [["ten-print", "10 PRINT maze"], ["virus", "Virus attack"]];
test.beforeEach(({ page }) => { page.errors = []; page.popups = 0; page.on("pageerror", e => page.errors.push(e.message)); page.on("popup", () => page.popups++); });
test.afterEach(({ page }) => { expect(page.errors).toEqual([]); expect(page.popups).toBe(0); });

test("10 PRINT and Virus attack are selectable in the playground and survive saved projects", async ({ page }) => {
  await ready(page, "/");
  for (const [id, name] of presets) {
    await click(page, "effect-choice"); await choose(page, name);
    expect(await page.evaluate(() => bufferDesktop.state.effect)).toBe(id);
    await page.evaluate(() => { const c = bufferDesktop; c.state.paused = false; c.render(); }); await page.waitForTimeout(500);
    await click(page, "pause");
    const snapshot = () => page.evaluate(() => { const c = bufferDesktop; c.render(); let text = ""; for (let y = 2; y < c.screen.rows - 1; y++) for (let x = 0; x < c.screen.cols; x++) if (!c.ui.hit(x, y)) text += c.buffer.get(x, y).c; return text; });
    const before = await snapshot(); await page.waitForTimeout(180); expect(await snapshot()).toBe(before);
    expect(before).toMatch(id === "ten-print" ? /[/\\]/ : /ERROR/);
    await page.evaluate(() => { const c = bufferDesktop; localStorage.setItem("buffer-js-desktop-v4", JSON.stringify(c.project())); });
    await page.reload(); await page.waitForFunction(() => window.bufferDesktop); expect(await page.evaluate(() => bufferDesktop.state.effect)).toBe(id);
  }
});

test("both desktop Effects apps pause the new scenes and preview them fullscreen without creating windows", async ({ page }) => {
  for (const route of ["/computer.html", "/playroom.html"]) {
    await ready(page, route);
    const win = await page.evaluate(() => { const c = bufferComputer, w = c.openApp("effects", {}, { animate: false, bounds: { x: 18, y: 5, width: 85, height: 30 } }); c.render(); return w.id; });
    for (const [id, name] of presets) {
      await click(page, win + "-effect"); await choose(page, name); await page.waitForTimeout(450); await click(page, win + "-pause");
      const snapshot = () => page.evaluate(win => { const c = bufferComputer; c.render(); return c.manager.windows.find(w => w.id === win).surface.text(); }, win);
      const before = await snapshot(); await page.waitForTimeout(150); expect(await snapshot()).toBe(before);
      const count = await page.evaluate(() => bufferComputer.manager.windows.length);
      await click(page, win + "-screensaver"); await page.waitForFunction(id => bufferComputer.idleState === "saver" && bufferComputer.screensaverEffect === id, id);
      await page.waitForTimeout(500);
      expect(await page.evaluate(() => bufferComputer.buffer.text())).toContain(id === "ten-print" ? "10 PRINT" : "ERRORS");
      expect(await page.evaluate(() => bufferComputer.manager.windows.length)).toBe(count);
      await page.keyboard.press("Escape"); await page.waitForFunction(() => bufferComputer.idleState === "active");
      await signIn(page);
      expect(await page.evaluate(() => bufferComputer.screensaverEffect)).toBeNull();
      expect(await page.evaluate(win => bufferComputer.manager.windows.find(w => w.id === win).data.effect, win)).toBe(id);
      await click(page, win + "-pause");
    }
    expect(await page.locator("canvas,video,iframe,button,select").count()).toBe(0);
  }
});

test("random screensaver rotation includes both additions and a pending preview cannot leak into the next idle cycle", async ({ page }) => {
  await ready(page);
  for (const id of ["virus", "ten-print"]) {
    await page.evaluate(() => { const c = bufferComputer, previous = Math.random; Math.random = () => .999999; try { c.startSaver(); c.render(); } finally { Math.random = previous; } });
    expect(await page.evaluate(() => bufferComputer.screensaverEffect)).toBe(id);
    await page.keyboard.press("Escape"); await page.waitForFunction(() => bufferComputer.idleState === "active");
    await signIn(page);
  }
  await page.evaluate(() => {
    const c = bufferComputer;
    c.startSaver("ten-print");
    document.querySelector("#stage").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    document.querySelector("#stage").dispatchEvent(new KeyboardEvent("keyup", { key: "Escape", bubbles: true }));
  });
  await signIn(page);
  const resumed = await page.evaluate(() => {
    const c = bufferComputer, previous = Math.random;
    c.idle.enabled = true; c.idle.lastActivity = performance.now() - 60000;
    Math.random = () => .999999;
    try { c.render(); return c.screensaverEffect; } finally { Math.random = previous; }
  });
  expect(resumed).toBe("virus");
  await page.keyboard.press("Escape"); await page.waitForFunction(() => bufferComputer.idleState === "active");
  const unchanged = await page.evaluate(() => { const c = bufferComputer; try { c.startSaver("unknown"); } catch {} return c.idleState; }); expect(unchanged).toBe("active");
});

test("a narrow late popup storm stays a character surface and leaves the desktop responsive", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await ready(page); await page.evaluate(() => bufferComputer.setSetting("characterSize", 24));
  const id = await page.evaluate(() => { const c = bufferComputer, w = c.openApp("effects", { effect: "virus", paused: true, frozen: 1e6 }, { animate: false }); c.render(); return w.id; });
  expect(await page.evaluate(() => bufferComputer.buffer.text())).toContain("ERRORS");
  expect(await page.locator("#stage .terminal-ink>[data-buffer-y]").count()).toBe(await page.evaluate(() => bufferComputer.screen.rows));
  await click(page, id + "-screensaver"); await page.waitForFunction(() => bufferComputer.screensaverEffect === "virus");
  await page.keyboard.press("Escape"); await page.waitForFunction(() => bufferComputer.idleState === "active");
  await signIn(page);
  await click(page, id + "-close"); expect(await page.evaluate(() => bufferComputer.manager.windows.length)).toBe(0);
});
