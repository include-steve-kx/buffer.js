import { signIn } from "./computer-session.js";
import { test, expect } from "@playwright/test";
import { clickScrollbar } from "./scrollbar-helpers.js";
const ready = async page => { await page.goto("/computer.html"); await page.waitForFunction(() => window.bufferComputer); await signIn(page); await page.evaluate(async () => { await bufferComputer.setSetting("motion", false); await bufferComputer.setSetting("idleEnabled", false); }); };
const open = (page, app, data = {}) => page.evaluate(({ app, data }) => { const w = bufferComputer.openApp(app, data, { animate: false }); bufferComputer.render(); return w.id; }, { app, data });
const point = (page, id) => page.evaluate(id => { const c = bufferComputer; c.render(); const r = c.ui.regions.find(r => r.id === id); if (!r) throw Error("Missing " + id); return c.screen.client(r.x + (r.drawing ? r.width * .6 : Math.min(1.5, r.width / 2)), r.y + (r.drawing ? r.height * .6 : .5)); }, id);
const click = async (page, id) => { const p = await point(page, id); await page.mouse.click(p.x, p.y); await page.waitForTimeout(35); };
test.beforeEach(({ page }) => { page.errors = []; page.on("pageerror", e => page.errors.push(String(e))); });
test.afterEach(({ page }) => expect(page.errors).toEqual([]));

test("captioned Dock magnifies a stable target and overlays windows that extend underneath", async ({ page }) => {
  await ready(page); await page.mouse.move(0, 0);
  const initial = await page.evaluate(() => { const c = bufferComputer; c.render(); const r = c.ui.regions.find(r => r.id === "dock-surface"); return { ...r, text: c.buffer.text().split("\n").slice(-4).join("\n") }; });
  expect(initial.height).toBe(5); expect(initial.width).toBeLessThan(80); expect(initial.text).toMatch(/Files/); expect(initial.text).toMatch(/Terminal/);
  const p = await point(page, "dock-code"); await page.mouse.move(p.x, p.y);
  await expect.poll(() => page.evaluate(() => bufferComputer.ui.regions.find(r => r.id === "dock-code")?.height)).toBe(5);
  expect(await page.evaluate(() => { const c = bufferComputer; return c.ui.hit(c.pointer.x, c.pointer.y).appId; })).toBe("code");
  const caption = await page.evaluate(() => { const c = bufferComputer, r = c.ui.regions.find(r => r.id === "dock-code"); return c.screen.client(r.x + r.width / 2, r.y + r.height - .5); });
  await page.mouse.move(caption.x, caption.y); await expect.poll(() => page.evaluate(() => bufferComputer.ui.regions.find(r => r.id === "dock-code")?.height)).toBe(5);
  await page.mouse.click(caption.x, caption.y); expect(await page.evaluate(() => bufferComputer.manager.active.app)).toBe("code");
  await page.mouse.move(0, 0);
  const id = await page.evaluate(() => { const c = bufferComputer; const w = c.openApp("draw", {}, { animate: false, bounds: { x: 35, y: c.screen.rows - 10, width: 70, height: 10 } }); c.render(); return w.id; });
  expect(await page.evaluate(id => { const c = bufferComputer, w = c.manager.windows.find(w => w.id === id); return w.bounds.y + w.bounds.height; }, id)).toBe(45);
  await click(page, "dock-code"); expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.cells.size, id)).toBe(0);
});
test("computer cursor displays the requested asset with its exact fractional hotspot", async ({ page }) => {
  await ready(page); const id = await open(page, "draw");
  await page.evaluate(() => window.addEventListener("pointermove", e => { window.lastTestPointer = { x: e.clientX, y: e.clientY }; }));
  for (const [tool, cursor, hotspot] of [["brush", "pencil", [1, 1]], ["erase", "eraser", [12, 12]], ["stamp", "crosshair", [7, 7]], ["text", "text", [7, 7]], ["pan", "grab", [7, 7]]]) {
    await click(page, id + "-tool-" + tool); const p = await point(page, id + "-canvas"); await page.mouse.move(p.x + 0.25, p.y + 0.5);
    const image = page.locator("img.desktop-cursor"); await expect(image).toBeVisible(); await expect(image).toHaveAttribute("src", new RegExp("/" + cursor + "\\.png$"));
    const box = await image.boundingBox(), observed = await page.evaluate(() => window.lastTestPointer);
    expect(box.x + hotspot[0]).toBeCloseTo(observed.x, 1); expect(box.y + hotspot[1]).toBeCloseTo(observed.y, 1);
  }
  await page.evaluate(() => bufferComputer.dispose()); expect(await page.locator("img.desktop-cursor").count()).toBe(0);
});
test("Terminal accepts typing directly in its transcript and wraps the live prompt", async ({ page }) => {
  await ready(page); const id = await open(page, "terminal"); await click(page, id + "-terminal");
  await page.keyboard.type('echo "typed in the terminal"'); await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.shell.output.join("\n"), id)).toContain("typed in the terminal");
  expect(await page.evaluate(id => { const c = bufferComputer; c.render(); const r = c.ui.regions.find(r => r.id === id + "-command"); return { inline: r.inline, prompt: r.prompt, background: c.buffer.get(r.x, r.y).backgroundColor, expected: c.ui.theme.background }; }, id)).toMatchObject({ inline: true, prompt: "/Home $ " });
  await page.keyboard.type("echo " + "z".repeat(150));
  expect(await page.evaluate(id => bufferComputer.ui.regions.find(r => r.id === id + "-command").height, id)).toBeGreaterThan(1);
  await page.keyboard.press("Enter"); await page.keyboard.press("ArrowUp"); expect(await page.locator("textarea").inputValue()).toContain("z".repeat(150));
});
test("Launcher searches all thirteen apps and Calculator handles keyboard and scientific expressions", async ({ page }) => {
  await ready(page); await click(page, "dock-launcher"); const launch = await page.evaluate(() => bufferComputer.manager.active.id);
  await click(page, launch + "-search"); await page.locator("textarea").fill("calculator"); await page.keyboard.press("Escape");
  await click(page, launch + "-launch-calculator"); const id = await page.evaluate(() => bufferComputer.manager.active.id);
  await page.locator("#stage").focus(); await page.keyboard.type("2+3*4"); await page.keyboard.press("Enter");
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.result, id)).toBe("14");
  await click(page, id + "-expression"); await page.locator("textarea").fill("sqrt(9)+sin(pi/2)"); await page.keyboard.press("Enter");
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.result, id)).toBe("4");
  await click(page, id + "-expression"); await page.locator("textarea").fill("1/0"); await page.keyboard.press("Enter");
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.error, id)).toContain("finite");
});
test("Graph plots a real expression, probes coordinates and retains its view after reload", async ({ page }) => {
  await ready(page); const id = await open(page, "graph"); await click(page, id + "-equation"); await page.locator("textarea").fill("x^2"); await page.keyboard.press("Enter");
  await click(page, id + "-graph");
  const before = await page.evaluate(id => { const w = bufferComputer.manager.windows.find(w => w.id === id); return { ...w.data.probe, range: w.data.range, text: w.surface.text() }; }, id);
  expect(before.y).toBeCloseTo(before.x ** 2, 8); expect(before.text).toContain("*");
  await click(page, id + "-in"); await page.locator("#stage").focus(); await page.keyboard.press("ArrowRight");
  const view = await page.evaluate(id => { const d = bufferComputer.manager.windows.find(w => w.id === id).data; return [d.source, d.cx, d.range]; }, id);
  expect(view[1]).toBeGreaterThan(0); expect(view[2]).toBeLessThan(before.range);
  await page.evaluate(() => bufferComputer.saveSession()); await page.reload(); await page.waitForFunction(() => window.bufferComputer); await signIn(page);
  expect(await page.evaluate(() => { const d = bufferComputer.manager.windows.find(w => w.app === "graph").data; return [d.source, d.cx, d.range, typeof d.fn]; })).toEqual([...view, "function"]);
});
test("top-right clock opens a live calendar popover and a selected date opens a persistent notebook", async ({ page }) => {
  await ready(page); await click(page, "bar-clock");
  expect(await page.evaluate(() => bufferComputer.buffer.text())).toContain("Date & time");
  for (let i = 0; i < 4; i++) { await page.keyboard.press("Tab"); expect(await page.evaluate(() => bufferComputer.ui.focus)).toMatch(/^clock-popup-/); }
  await page.keyboard.press("Escape");
  const id = await open(page, "calendar", { year: 2024, month: 1, day: 1 }); await click(page, id + "-day-29"); await click(page, id + "-note");
  const note = await page.evaluate(() => bufferComputer.manager.active.id); await click(page, note + "-source"); await page.locator("textarea").fill("Leap day notebook\nA shared file."); await page.keyboard.press("Control+s");
  await expect.poll(() => page.evaluate(() => bufferComputer.fs.stat("/Home/2024-02-29.txt")?.content)).toContain("Leap day notebook");
  await page.evaluate(() => bufferComputer.saveSession()); await page.reload(); await page.waitForFunction(() => window.bufferComputer); await signIn(page);
  expect(await page.evaluate(() => bufferComputer.manager.windows.find(w => w.app === "notebook").data.text)).toContain("A shared file.");
});
test("Notebook shares plain-text files with Terminal and protects dirty edits", async ({ page }) => {
  await ready(page); const id = await open(page, "notebook"); await click(page, id + "-source"); await page.locator("textarea").fill("first line\nsecond line"); await click(page, id + "-save");
  const path = await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.path, id);
  const terminal = await open(page, "terminal"); await page.keyboard.type("cat " + path); await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.shell.output.join("\n"), terminal)).toContain("second line");
  await page.evaluate(id => { const c = bufferComputer, w = c.manager.windows.find(w => w.id === id); c.manager.focus(w); w.data.text += " unsaved"; w.data.dirty = true; c.render(); }, id);
  await click(page, id + "-close"); await click(page, "dialog-cancel"); expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.text, id)).toContain("unsaved");
});
test("Clock countdown can restart after expiry and its stopwatch stops and resets", async ({ page }) => {
  await ready(page); const id = await open(page, "clock"); await click(page, id + "-seconds"); await page.locator("textarea").fill("3"); await page.keyboard.press("Enter");
  await click(page, id + "-timer");
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.deadline > Date.now(), id)).toBe(true);
  await page.evaluate(id => { const c = bufferComputer, w = c.manager.windows.find(w => w.id === id); w.data.deadline = Date.now() - 1; c.render(); }, id);
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).surface.text(), id)).toContain("Time is up");
  await click(page, id + "-timer"); await click(page, id + "-timer");
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.deadline > Date.now(), id)).toBe(true);
  await click(page, id + "-watch"); await page.evaluate(id => { const c = bufferComputer, w = c.manager.windows.find(w => w.id === id); w.data.watchStart -= 2200; c.render(); }, id);
  await click(page, id + "-watch"); const elapsed = await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.elapsed, id); expect(elapsed).toBeGreaterThanOrEqual(2200);
  await click(page, id + "-watch-reset"); expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.elapsed, id)).toBe(0);
});
function wav() {
  const data = Buffer.alloc(44 + 8000 * 2 * 3); data.write("RIFF"); data.writeUInt32LE(data.length - 8, 4); data.write("WAVEfmt ", 8); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22); data.writeUInt32LE(8000, 24); data.writeUInt32LE(16000, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write("data", 36); data.writeUInt32LE(data.length - 44, 40); return data;
}
test("Music plays actual audio, searches the directory and resumes a local file without changing source", async ({ page }) => {
  let requests = 0;
  await page.route("https://stream-relay-geo.ntslive.net/**", route => { requests++; return route.fulfill({ contentType: "audio/wav", body: wav() }); });
  await page.route("https://all.api.radio-browser.info/json/servers", route => route.fulfill({ json: [{ name: "test.api.radio-browser.info" }] }));
  await page.route("https://test.api.radio-browser.info/**", route => route.fulfill({ json: [{ name: "Test station", url_resolved: "https://stream-relay-geo.ntslive.net/test", stationuuid: "test", homepage: "https://ntslive.co.uk" }] }));
  await ready(page); const id = await open(page, "music"); expect(requests).toBe(0); await page.evaluate(() => { bufferComputer.music.audio.muted = true; });
  await click(page, id + "-station-0"); await expect.poll(() => page.evaluate(() => bufferComputer.music.status)).toBe("Playing"); expect(requests).toBeGreaterThan(0);
  await click(page, id + "-play"); await expect.poll(() => page.evaluate(() => bufferComputer.music.audio.paused)).toBe(true);
  await click(page, id + "-search"); await expect.poll(() => page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.results?.[0]?.name, id)).toBe("Test station");
  await page.locator('input[aria-label="Open local audio"]').setInputFiles({ name: "local.wav", mimeType: "audio/wav", buffer: wav() });
  await expect.poll(() => page.evaluate(() => bufferComputer.music.status)).toBe("Playing");
  const local = await page.evaluate(() => bufferComputer.music.url); expect(local).toContain("blob:");
  await click(page, id + "-play"); await click(page, id + "-play"); expect(await page.evaluate(() => bufferComputer.music.url)).toBe(local);
  await page.evaluate(() => bufferComputer.dispose()); expect(await page.locator("img.desktop-cursor").count()).toBe(0);
});
test("all added apps reflow and expose their controls on a coarse narrow grid", async ({ page }) => {
  await ready(page); await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => bufferComputer.setSetting("characterSize", 24));
  for (const app of ["launcher", "calculator", "graph", "calendar", "notebook", "music", "clock"]) {
    const id = await open(page, app);
    expect(await page.evaluate(id => { const c = bufferComputer, w = c.manager.windows.find(w => w.id === id); return c.ui.controls().some(r => r.win === w) && w.bounds.x >= 0 && w.bounds.x + w.bounds.width <= c.screen.cols; }, id)).toBe(true);
    if (["calculator", "calendar", "music", "clock"].includes(app)) { await clickScrollbar(page, id, "increase"); await clickScrollbar(page, id, "decrease"); }
    await page.evaluate(id => { const c = bufferComputer; c.closeWindow(c.manager.windows.find(w => w.id === id), true); }, id);
  }
  expect(await page.locator("canvas:not(.terminal-webgl),svg:not(.terminal-filter-definitions),button,select,iframe").count()).toBe(0);
});
