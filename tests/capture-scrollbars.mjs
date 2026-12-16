import { signIn } from "./computer-session.js";
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";

// Original fixture captures; fresh contexts never read or alter a user's disk.
const folder = ".impeccable/review/scrollbars", records = [], errors = [];
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const fixture of [
    { name: "editor", app: "code", width: 1280, height: 800, bounds: { x: 15, y: 4, width: 82, height: 28 } },
    { name: "settings", app: "settings", width: 1024, height: 768, end: true },
    { name: "nested-music", app: "music", width: 1024, height: 768 },
    { name: "narrow-clock", app: "clock", width: 390, height: 844, size: 24, dpr: 2, end: true, bounds: { x: 0, y: 2, width: 27, height: 17 } },
    { name: "playroom-list", app: "playroom", route: "/playroom.html", width: 1280, height: 800, end: true },
    { name: "help-reader", app: "draw", width: 1024, height: 600, help: true },
    { name: "drawing-api", panel: "code", route: "/", width: 1024, height: 768 },
    { name: "sprites", panel: "sprites", route: "/", width: 1280, height: 800, end: true },
  ]) {
    const context = await browser.newContext({ viewport: { width: fixture.width, height: fixture.height }, deviceScaleFactor: fixture.dpr ?? 1 });
    const page = await context.newPage();
    page.on("pageerror", e => errors.push(fixture.name + ": " + e.message));
    await page.goto((process.env.SCROLLBAR_URL ?? "http://127.0.0.1:5184") + (fixture.route ?? "/computer.html"));
    await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
    await page.evaluate(async f => {
      const c = window.bufferComputer ?? window.bufferDesktop;
      if (window.bufferComputer) {
        await c.setSetting("motion", false); await c.setSetting("idleEnabled", false); await c.setSetting("characterSize", f.size ?? 16);
        for (const w of [...c.manager.windows]) c.closeWindow(w, true);
        const data = f.app === "code" ? { text: Array.from({ length: 80 }, (_, i) => `// Line ${String(i + 1).padStart(2)}  ` + "abcdefghijklmnopqrstuvwxyz ".repeat(5)).join("\n"), output: Array.from({ length: 20 }, (_, i) => "Result " + (i + 1)) } : {};
        const w = c.openApp(f.app, data, { animate: false, bounds: f.bounds ?? { x: 15, y: 4, width: 68, height: 24 } }); window.captureOwner = w.id;
        if (f.app === "music") w.data.results = Array.from({ length: 40 }, (_, i) => ({ name: "Fixture station " + (i + 1) }));
      } else {
        c.state.paused = true; c.state.inspector = false; c.openWindow(f.panel);
        const w = c.windows.get(f.panel); Object.assign(w, { x: 25, y: 4, w: f.panel === "code" ? 30 : 64, h: f.panel === "code" ? 10 : 19 }); window.captureOwner = w.id;
      }
      await c.screen.display.ready; c.render();
    }, fixture);
    const click = async id => {
      const p = await page.evaluate(id => { const c = window.bufferComputer ?? window.bufferDesktop; c.render(); const r = c.ui.regions.find(r => r.id === id); if (!r) throw Error("Missing " + id); return c.screen.client(r.x + Math.min(2, r.width / 2), r.y + .5); }, id);
      await page.mouse.click(p.x, p.y); await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).render());
    };
    if (fixture.help) {
      await click("bar-Help");
      const id = await page.evaluate(() => bufferComputer.ui.regions.find(r => r.id.startsWith("menu-") && r.label.trim() === "Draw help")?.id); await click(id);
    }
    await page.evaluate(f => {
      const c = window.bufferComputer ?? window.bufferDesktop;
      for (const r of c.ui.regions.filter(r => r.scrollbar)) {
        if (f.end && (r.win?.id === window.captureOwner || r.window?.id === window.captureOwner)) r.scrollbar.model.set(Infinity);
        if (f.app === "music" && r.id.endsWith("-stations-scroll-y")) r.scrollbar.model.set(5);
      }
      c.render();
    }, fixture);
    const path = `${folder}/${fixture.name}.png`; await page.mouse.move(fixture.width - 5, 100); await page.screenshot({ path });
    records.push({ ...fixture, path, ...await page.evaluate(() => { const c = window.bufferComputer ?? window.bufferDesktop; return { grid: [c.screen.cols, c.screen.rows], text: c.buffer.text(), bars: c.ui.regions.filter(r => r.scrollbar).map(r => ({ id: r.id, value: r.current, max: r.max, axis: r.scrollbar.model.axis })) }; }) });
    await context.close();
  }
  if (errors.length) throw Error(errors.join("\n"));
  await writeFile(`${folder}/captures.json`, JSON.stringify(records, null, 2) + "\n"); console.log(JSON.stringify({ captures: records.length, errors }));
} finally { await browser.close(); }
