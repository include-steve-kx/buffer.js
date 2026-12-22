import { signIn } from "./computer-session.js";
import { test, expect } from "@playwright/test";

async function ready(page, route = "/computer.html") {
  await page.clock.install();
  await page.goto(route); await page.waitForFunction(() => window.bufferComputer); await signIn(page);
  await page.evaluate(async () => {
    const c = bufferComputer;
    await c.setSetting("idleEnabled", false); await c.setSetting("motion", true);
    for (const w of [...c.manager.windows]) c.closeWindow(w, true);
    await c.screen.display.ready; c.render();
  });
  await page.mouse.move(0, 0);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 10));
}
async function hover(page, id) {
  const p = await page.evaluate(id => {
    const c = bufferComputer, r = c.ui.regions.find(r => r.id === id);
    if (!r) throw Error("Missing " + id);
    return c.screen.client(r.x + r.width / 2, r.y + r.height - .5);
  }, id);
  await page.mouse.move(p.x, p.y);
  await expect.poll(() => page.evaluate(id => { const c = bufferComputer; return c.pointer && c.ui.hit(c.pointer.x, c.pointer.y)?.id; }, id)).toBe(id);
  await page.clock.runFor(16); return p;
}
const state = (page, id) => page.evaluate(id => {
  const c = bufferComputer, r = c.ui.regions.find(r => r.id === "dock-" + id);
  return { x: r.x, width: r.width, captionY: r.y + r.height - 1, progress: r.progress, scale: r.scale,
    active: c.dockMotion.active, hit: c.pointer && c.ui.hit(c.pointer.x, c.pointer.y)?.appId,
    caption: Array.from({ length: r.width }, (_, i) => c.buffer.get(r.x + i, r.y + r.height - 1).c).join("") };
}, id);
test.beforeEach(({ page }) => { page.errors = []; page.on("pageerror", e => page.errors.push(String(e))); });
test.afterEach(({ page }) => expect(page.errors).toEqual([]));

for (const route of ["/computer.html"]) test(`${route} smoothly magnifies over fixed captions and settles`, async ({ page }) => {
  await ready(page, route);
  const original = await state(page, "code"); expect(original.scale).toBe(.5); expect(original.caption.trim()).toBe("Code");
  await hover(page, "dock-code"); await page.clock.runFor(48);
  const middle = await state(page, "code");
  expect(middle.scale).toBeGreaterThan(.5); expect(middle.scale).toBeLessThan(1); expect(middle.active).toBe(true);
  expect(middle.hit).toBe("code"); expect([middle.x, middle.width, middle.captionY]).toEqual([original.x, original.width, original.captionY]);
  await page.clock.runFor(240); expect((await state(page, "code")).scale).toBe(1);
  expect((await state(page, "code")).active).toBe(false);
  await page.mouse.move(0, 0); await page.clock.runFor(64);
  const leaving = await state(page, "code"); expect(leaving.scale).toBeGreaterThan(.5); expect(leaving.scale).toBeLessThan(1);
  await page.clock.runFor(200); expect((await state(page, "code")).scale).toBe(.5); expect((await state(page, "code")).active).toBe(false);
});

test("rapid hover reverses from the current size and clicks the intended app during motion", async ({ page }) => {
  await ready(page); await hover(page, "dock-code"); await page.clock.runFor(48);
  const growing = await state(page, "code");
  const terminal = await hover(page, "dock-terminal"); await page.clock.runFor(32);
  const shrinking = await state(page, "code"); expect(shrinking.scale).toBeLessThan(growing.scale); expect(shrinking.scale).toBeGreaterThan(.5);
  await hover(page, "dock-code"); await page.clock.runFor(32);
  expect((await state(page, "code")).scale).toBeGreaterThan(shrinking.scale);
  await page.mouse.click(terminal.x, terminal.y); await page.clock.runFor(16);
  expect(await page.evaluate(() => bufferComputer.manager.active.app)).toBe("terminal");
  await page.clock.runFor(400); expect((await state(page, "terminal")).hit).toBe("terminal");
});

test("only Animation Off bypasses Dock motion and system Reduced Motion never overrides it", async ({ page }) => {
  await ready(page); await page.evaluate(() => bufferComputer.setSetting("motion", false));
  await hover(page, "dock-code"); expect((await state(page, "code")).scale).toBe(1); expect((await state(page, "code")).active).toBe(false);
  await page.mouse.move(0, 0); await page.clock.runFor(16); expect((await state(page, "code")).scale).toBe(.5);
  await page.evaluate(() => bufferComputer.setSetting("motion", true)); await page.emulateMedia({ reducedMotion: "reduce" });
  await hover(page, "dock-files"); await page.clock.runFor(48);
  const moving = await state(page, "files"); expect(moving.scale).toBeGreaterThan(.5); expect(moving.scale).toBeLessThan(1); expect(moving.active).toBe(true);
  await page.emulateMedia({ reducedMotion: "no-preference" }); await page.clock.runFor(32);
  const continuing = await state(page, "files"); expect(continuing.scale).toBeGreaterThan(moving.scale); expect(continuing.scale).toBeLessThan(1);
  await page.mouse.move(0, 0); await page.clock.runFor(200);
  await hover(page, "dock-code"); await page.clock.runFor(48); expect((await state(page, "code")).scale).toBeLessThan(1);
  await page.evaluate(() => bufferComputer.setSetting("motion", false)); await page.clock.runFor(16);
  expect((await state(page, "code")).scale).toBe(1); expect((await state(page, "code")).active).toBe(false);
});

test("a stationary pointer is re-evaluated after character resizing, and blur clears magnification", async ({ page }) => {
  await ready(page); await hover(page, "dock-code"); await page.clock.runFor(260);
  await page.evaluate(() => bufferComputer.setSetting("characterSize", 24)); await page.clock.runFor(260);
  const target = await page.evaluate(() => { const c = bufferComputer; return c.pointer && c.ui.hit(c.pointer.x, c.pointer.y)?.appId; });
  const expanded = await page.evaluate(() => bufferComputer.ui.regions.filter(r => r.appId && r.progress === 1).map(r => r.appId));
  expect(expanded).toEqual(target ? [target] : []);
  await hover(page, "dock-files"); await page.clock.runFor(260);
  await page.evaluate(() => window.dispatchEvent(new Event("blur"))); await page.clock.runFor(200);
  expect((await state(page, "files")).scale).toBe(.5); expect((await state(page, "files")).active).toBe(false);
});

test("narrow Dock pages remain clickable beneath the display lens", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await ready(page);
  await page.evaluate(() => bufferComputer.setSetting("characterSize", 24)); await page.clock.runFor(32);
  const checked = new Set();
  for (let i = 0; i < 7; i++) {
    const ids = await page.evaluate(() => bufferComputer.ui.regions.filter(r => r.appId).map(r => r.appId));
    for (const id of ids) {
      await hover(page, "dock-" + id); await page.clock.runFor(240);
      expect((await state(page, id)).hit).toBe(id); expect((await state(page, id)).caption.trim().length).toBeGreaterThan(0); checked.add(id);
    }
    const next = await page.evaluate(() => { const c = bufferComputer, r = c.ui.regions.find(r => r.id === "dock-next"); return r && c.screen.client(r.x + 1.5, r.y + .5); });
    if (!next) break;
    await page.mouse.click(next.x, next.y); await page.clock.runFor(32);
  }
  expect(checked.size).toBe(7);
});
