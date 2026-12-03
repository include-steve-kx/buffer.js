import { signIn } from "./computer-session.js";
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
const folder = ".impeccable/review/window-headers-2026-12-02", records = [], errors = [];
const browser = await chromium.launch({ channel: "chrome" }); let page;
await mkdir(folder, { recursive: true });
async function load(route, width = 1440, height = 960, size = 16, dpr = 1) {
  await page?.close(); page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
  page.on("pageerror", e => errors.push(e.message)); await page.goto("http://127.0.0.1:5180" + route); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
  await page.evaluate(async size => { const c = window.bufferComputer ?? window.bufferDesktop; if (window.bufferComputer) { await c.setSetting("motion", false); await c.setSetting("idleEnabled", false); await c.setSetting("characterSize", size); for (const w of [...c.manager.windows]) c.closeWindow(w, true); } else { c.state.paused = true; await c.setCharacterSize(size); } await c.screen.display.ready; c.render(); }, size);
}
async function point(id) { return page.evaluate(id => { const c = window.bufferComputer ?? window.bufferDesktop; c.render(); const r = c.ui.regions.find(r => r.id === id); return c.screen.client(r.x + 1.5, r.y + .5); }, id); }
async function shot(name) { await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); const path = `${folder}/${name}.png`; await page.screenshot({ path }); records.push({ name, path, ...await page.evaluate(() => { const c = window.bufferComputer ?? window.bufferDesktop; return { width: innerWidth, height: innerHeight, dpr: devicePixelRatio, text: c.buffer.text(), focus: c.ui.focus }; }) }); }
try {
  await load("/computer.html");
  const id = await page.evaluate(() => { const c = bufferComputer; c.openApp("files", { path: "/" }, { animate: false, bounds: { x: 18, y: 4, width: 75, height: 29 } }); const w = c.openApp("settings", {}, { animate: false, bounds: { x: 51, y: 11, width: 76, height: 28 } }); c.render(); return w.id; });
  await shot("desktop"); let p = await point(id + "-maximize"); await page.mouse.move(p.x, p.y); await shot("hover");
  await page.mouse.click(p.x, p.y); await page.mouse.move(1250, 800); await shot("maximized");
  p = await point(id + "-maximize"); await page.mouse.click(p.x, p.y); await page.mouse.move(1300, 800); await shot("restored");
  await load("/playroom.html", 576, 808, 16, 2.4);
  await page.evaluate(() => { const c = bufferComputer; c.openApp("playroom", {}, { animate: false, bounds: { x: 1, y: 2, width: c.screen.cols - 2, height: c.screen.rows - 7 } }); c.openApp("notebook", { path: "/Projects/note.txt", text: "A centered window title.\nThe controls keep their normal colors." }, { animate: false, bounds: { x: 6, y: 9, width: 46, height: 21 } }); c.render(); }); await shot("playroom");
  await load("/computer.html", 390, 844, 24);
  await page.evaluate(() => { const c = bufferComputer; c.openApp("settings", {}, { animate: false, bounds: { x: 0, y: 3, width: 25, height: 20 } }); c.render(); }); await shot("mobile");
  await load("/"); await page.evaluate(() => { bufferDesktop.openWindow("display"); bufferDesktop.render(); }); await shot("index");
  await writeFile(folder + "/captures.json", JSON.stringify({ errors, records }, null, 2)); console.log(JSON.stringify({ captures: records.length, errors, folder }));
} finally { await browser.close(); }
