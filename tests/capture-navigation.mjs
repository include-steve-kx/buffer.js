import { signIn } from "./computer-session.js";
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
const folder = ".impeccable/review/navigation-2026-12-02";
const browser = await chromium.launch({ channel: "chrome" }), records = [], errors = [];
let page;
await mkdir(folder, { recursive: true });
async function load(route, width = 1440, height = 960, dpr = 1, size = 16) {
  await page?.close(); page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
  page.on("pageerror", e => errors.push(e.message)); await page.goto("http://127.0.0.1:5180" + route);
  await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
  await page.evaluate(async size => {
    const c = window.bufferComputer ?? window.bufferDesktop;
    if (window.bufferComputer) { await c.setSetting("motion", false); await c.setSetting("idleEnabled", false); await c.setSetting("characterSize", size); for (const w of [...c.manager.windows]) c.closeWindow(w, true); }
    else { c.state.paused = true; await c.setCharacterSize(size); c.setEffect("axes3d"); c.state.paused = true; }
    await c.screen.display.ready; c.render();
  }, size);
}
async function menus(id, label) {
  const p = await page.evaluate(id => { const c = window.bufferComputer ?? window.bufferDesktop; c.render(); const r = c.ui.regions.find(r => r.id === id); return c.screen.client(r.x + 1.5, .5); }, id);
  await page.mouse.click(p.x, p.y);
  if (label) {
    const q = await page.evaluate(label => { const c = window.bufferComputer ?? window.bufferDesktop; c.render(); const r = c.ui.controls().find(r => r.label.trim() === label); return c.screen.client(r.x + 1.5, r.y + .5); }, label);
    await page.mouse.move(q.x, q.y);
  }
}
async function shot(name) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const path = `${folder}/${name}.png`; await page.screenshot({ path });
  records.push({ name, path, ...await page.evaluate(() => {
    const c = window.bufferComputer ?? window.bufferDesktop, row = document.querySelector('[data-buffer-y="0"]');
    return { width: innerWidth, height: innerHeight, dpr: devicePixelRatio, settings: c.settings ?? c.state, menuHeight: row.getBoundingClientRect().height, text: c.buffer.text(), windows: window.bufferComputer ? c.manager.ordered().map(w => ({ app: w.app, bounds: w.bounds, camera: w.data.camera })) : null };
  }) });
}
try {
  await load("/computer.html");
  await page.evaluate(() => { const c = bufferComputer; c.openApp("files", { path: "/" }, { animate: false, bounds: { x: 19, y: 5, width: 75, height: 29 } }); c.openApp("effects", { effect: "axes3d", paused: true, frozen: 2 }, { animate: false, bounds: { x: 49, y: 12, width: 79, height: 26 } }); c.render(); });
  await shot("desktop"); await menus("bar-View"); await shot("padded-menu");
  await load("/playroom.html", 1676, 963, 2);
  await page.evaluate(() => { const c = bufferComputer; c.openApp("playroom", {}, { animate: false, bounds: { x: 20, y: 5, width: 75, height: 30 } }); c.openApp("effects", { effect: "axes3d", paused: true, frozen: 2, camera: { x: 0, y: 0, zoom: 1.8 } }, { animate: false, bounds: { x: 66, y: 13, width: 82, height: 27 } }); c.render(); });
  await shot("playroom-zoom");
  await load("/"); await page.evaluate(() => { const c = bufferDesktop; c.viewport.setZoom(1.7); c.render(); }); await shot("index");
  await load("/playroom.html", 390, 844, 1, 24);
  await page.evaluate(() => { const c = bufferComputer; c.openApp("effects", { effect: "axes3d", paused: true, frozen: 2 }, { animate: false, bounds: { x: 0, y: 3, width: c.screen.cols, height: c.screen.rows - 5 } }); c.render(); });
  await menus("bar-more", "View"); await shot("mobile");
  await load("/playroom.html", 576, 808, 2.4);
  await page.evaluate(() => { const c = bufferComputer; c.openApp("playroom", {}, { animate: false }); c.openApp("effects", { effect: "axes3d", paused: true, frozen: 2, camera: { x: 0, y: 0, zoom: 1.5 } }, { animate: false, bounds: { x: 3, y: 6, width: 52, height: 25 } }); c.render(); });
  await shot("fractional-dpr");
  for (const theme of ["orchid", "phosphor", "amber", "paper"]) {
    await load("/computer.html", 1024, 768);
    await page.evaluate(async theme => { const c = bufferComputer; await c.setSetting("theme", theme); c.openApp("notebook", { text: "A note underneath the active window.\nWindows share one character grid." }, { animate: false, bounds: { x: 10, y: 4, width: 65, height: 25 } }); c.openApp("effects", { effect: "axes3d", paused: true, frozen: 2 }, { animate: false, bounds: { x: 36, y: 11, width: 59, height: 20 } }); c.render(); }, theme);
    await shot("shadow-" + theme);
  }
  await writeFile(folder + "/captures.json", JSON.stringify({ errors, records }, null, 2));
  console.log(JSON.stringify({ folder, captures: records.length, errors }));
} finally { await browser.close(); }
