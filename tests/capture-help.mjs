import { signIn } from "./computer-session.js";
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";

const folder = ".impeccable/review/contextual-help", records = [], errors = [];
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const fixture of [
    { name: "draw-help", app: "draw", help: true },
    { name: "effects-quiet", app: "effects" },
    { name: "context-menu", app: "code", menu: true },
    { name: "playroom-small", app: "wobble", route: "/playroom.html", width: 390, height: 844, size: 24, dpr: 2, help: true, end: true },
    { name: "automata-help", route: "/", width: 1024, height: 768, help: true },
  ]) {
    const page = await browser.newPage({ viewport: { width: fixture.width ?? 1440, height: fixture.height ?? 960 }, deviceScaleFactor: fixture.dpr ?? 1 });
    page.on("pageerror", e => errors.push(fixture.name + ": " + e.message));
    await page.goto((process.env.HELP_URL ?? "http://127.0.0.1:5183") + (fixture.route ?? "/computer.html")); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
    await page.evaluate(async f => {
      const c = window.bufferComputer ?? window.bufferDesktop;
      if (window.bufferComputer) {
        await c.setSetting("motion", false); await c.setSetting("idleEnabled", false); await c.setSetting("characterSize", f.size ?? 16);
        for (const w of [...c.manager.windows]) c.closeWindow(w, true);
        c.openApp(f.app, {}, { animate: false });
      } else { c.state.paused = true; c.setMode("automata"); }
      await c.screen.display.ready; c.render();
    }, fixture);
    const click = async id => {
      const p = await page.evaluate(id => { const c = window.bufferComputer ?? window.bufferDesktop; c.render(); const r = c.ui.regions.find(r => r.id === id); if (!r) throw Error("Missing " + id); return c.screen.client(r.x + r.width / 2, r.y + .5); }, id);
      await page.mouse.click(p.x, p.y); await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).render());
    };
    const menuLabel = async label => {
      const id = await page.evaluate(label => (window.bufferComputer ?? window.bufferDesktop).ui.regions.find(r => r.id.startsWith("menu-") && r.label.trim() === label)?.id, label); await click(id);
    };
    if (fixture.help || fixture.menu) {
      if (await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).ui.regions.some(r => r.id === "bar-Help"))) await click("bar-Help");
      else { await click("bar-more"); await menuLabel("Help"); }
      if (fixture.help) {
        const label = await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).ui.regions.find(r => r.id.startsWith("menu-") && r.label.trim().endsWith(" help"))?.label.trim()); await menuLabel(label);
        if (fixture.end) await page.keyboard.press("End");
      }
    } else {
      const p = await page.evaluate(() => { const c = bufferComputer, r = c.ui.regions.find(r => r.viewport); return c.screen.client(r.x + r.width / 2, r.y + r.height / 2); }); await page.mouse.move(p.x, p.y); await page.waitForTimeout(850);
      if (await page.evaluate(() => bufferComputer.tooltips.visible)) throw Error("Canvas summoned a tooltip");
    }
    await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).render());
    const path = `${folder}/${fixture.name}.png`; await page.screenshot({ path });
    records.push({ ...fixture, path, ...await page.evaluate(() => { const c = window.bufferComputer ?? window.bufferDesktop; return { grid: [c.screen.cols, c.screen.rows], text: c.buffer.text() }; }) });
    await page.close();
  }
  if (errors.length) throw Error(errors.join("\n"));
  await writeFile(`${folder}/captures.json`, JSON.stringify(records, null, 2) + "\n"); console.log(JSON.stringify({ captures: records.length, errors }));
} finally { await browser.close(); }
