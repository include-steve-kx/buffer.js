import { signIn } from "./computer-session.js";
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { appIcons } from "../computer/icons.js";

const folder = ".impeccable/review/dock-motion", records = [], errors = [];
const origin = process.env.DOCK_URL ?? "http://127.0.0.1:5183";
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const fixture of [
    { name: "desktop", width: 1440, height: 960 },
    { name: "tablet", width: 1024, height: 768, theme: "orchid" },
    { name: "mobile", width: 390, height: 844, size: 24, dpr: 2 },
    { name: "playroom", route: "/playroom.html", width: 768, height: 900 },
    { name: "phosphor", width: 1024, height: 768, theme: "phosphor" },
    { name: "paper", width: 1024, height: 768, theme: "paper" },
  ]) {
    const page = await browser.newPage({ viewport: { width: fixture.width, height: fixture.height }, deviceScaleFactor: fixture.dpr ?? 1 });
    page.on("pageerror", e => errors.push(fixture.name + ": " + e.message));
    await page.clock.install(); await page.goto(origin + (fixture.route ?? "/computer.html")); await page.waitForFunction(() => window.bufferComputer); await signIn(page);
    await page.evaluate(async f => {
      const c = bufferComputer;
      await c.setSetting("idleEnabled", false); await c.setSetting("motion", true);
      await c.setSetting("characterSize", f.size ?? 16); await c.setSetting("theme", f.theme ?? "blue");
      for (const w of [...c.manager.windows]) c.closeWindow(w, true);
      if (f.width > 700) c.openApp("draw", {}, { animate: false, bounds: { x: 7, y: 4, width: c.screen.cols - 14, height: c.screen.rows - 5 } });
      await c.screen.display.ready; c.render();
    }, fixture);
    await page.mouse.move(0, 0); await page.clock.pauseAt(await page.evaluate(() => Date.now() + 10));
    const target = await page.evaluate(() => {
      const c = bufferComputer, r = c.ui.regions.find(r => r.id === "dock-code") ?? c.ui.regions.find(r => r.appId);
      return { id: r.appId, ...c.screen.client(r.x + r.width / 2, r.y + r.height - .5) };
    });
    for (const phase of ["rest", "middle", "large", "leaving", "settled"]) {
      if (phase === "middle") { await page.mouse.move(target.x, target.y); await page.clock.runFor(64); }
      if (phase === "large") await page.clock.runFor(240);
      if (phase === "leaving") { await page.mouse.move(0, 0); await page.clock.runFor(64); }
      if (phase === "settled") await page.clock.runFor(200);
      const path = `${folder}/${fixture.name}-${phase}.png`; await page.screenshot({ path });
      records.push({ ...fixture, phase, path, ...await page.evaluate(id => {
        const c = bufferComputer, r = c.ui.regions.find(r => r.appId === id);
        return { grid: [c.screen.cols, c.screen.rows], scale: r.scale, active: c.dockMotion.active, spans: c.buffer.stats.spans };
      }, target.id) });
    }
    await page.close();
  }
  // All 42 canonical designs beside their actual runtime-derived half-size art,
  // painted into the same HTML Buffer. This is a review fixture, not another UI.
  const page = await browser.newPage({ viewport: { width: 1440, height: 1640 } });
  await page.goto(origin + "/computer.html"); await page.waitForFunction(() => window.bufferComputer); await signIn(page);
  await page.evaluate(async () => { await bufferComputer.setSetting("display", { enabled: false }); await bufferComputer.setSetting("idleEnabled", false); await bufferComputer.setSetting("motion", false); });
  await page.clock.install(); await page.clock.pauseAt(await page.evaluate(() => Date.now() + 10));
  await page.evaluate(icons => {
    const c = bufferComputer; c.buffer.clearAll(); c.ui.begin(c.ui.theme, null);
    c.ui.fill(0, 0, c.screen.cols, c.screen.rows);
    c.ui.text(2, 1, "LARGE SOURCE / COMPUTED HALF SIZE");
    Object.entries(icons).forEach(([id, art], i) => {
      const x = 2 + i % 6 * 24, y = 4 + Math.floor(i / 6) * 10;
      art.split("\n").forEach((line, j) => c.ui.text(x, y + j, line));
      c.applications.find(a => a.id === id).art.split("\n").forEach((line, j) => c.ui.text(x + 13, y + 1 + j, line));
      c.ui.text(x, y + 5, id.slice(0, 22));
    }); c.buffer.draw();
  }, appIcons);
  const path = `${folder}/all-icons.png`; await page.screenshot({ path }); records.push({ path, phase: "all-icons" }); await page.close();
  if (errors.length) throw Error(errors.join("\n"));
  await writeFile(`${folder}/captures.json`, JSON.stringify(records, null, 2) + "\n");
  console.log(JSON.stringify({ captures: records.length, errors }));
} finally { await browser.close(); }
