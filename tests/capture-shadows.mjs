import { signIn } from "./computer-session.js";
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";

const folder = ".impeccable/review/shadows", records = [], errors = [];
const browser = await chromium.launch({ channel: "chrome" });
await mkdir(folder, { recursive: true });
try {
  const fixtures = [
    ...["blue", "orchid", "phosphor", "amber", "paper"].map(theme => ({ name: theme, theme, flat: true })),
    { name: "desktop-default" }, { name: "tablet", width: 1024, height: 768 },
    { name: "playroom", route: "/playroom.html", width: 576, height: 808, dpr: 2.4 },
    { name: "mobile", width: 390, height: 844, size: 24 },
    { name: "playground", route: "/" },
  ];
  for (const fixture of fixtures) {
    const page = await browser.newPage({ viewport: { width: fixture.width ?? 1440, height: fixture.height ?? 960 }, deviceScaleFactor: fixture.dpr ?? 1 });
    page.on("pageerror", e => errors.push(fixture.name + ": " + e.message));
    await page.goto((process.env.SHADOW_URL ?? "http://127.0.0.1:5180") + (fixture.route ?? "/computer.html"));
    await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
    await page.evaluate(async fixture => {
      const c = window.bufferComputer ?? window.bufferDesktop;
      if (window.bufferComputer) {
        await c.setSetting("motion", false); await c.setSetting("idleEnabled", false);
        await c.setSetting("characterSize", fixture.size ?? 16); await c.setSetting("theme", fixture.theme ?? "blue");
        if (fixture.flat) await c.setSetting("display", { enabled: false });
        for (const w of [...c.manager.windows]) c.closeWindow(w, true);
        c.openApp("notebook", { text: "Characters remain readable under a shadow.\n".repeat(40) }, { animate: false, bounds: { x: 12, y: 4, width: 100, height: 35 } });
        c.openApp("settings", {}, { animate: false, bounds: { x: 38, y: 10, width: 60, height: 24 } });
      } else { c.state.paused = true; c.openWindow("display"); }
      await c.screen.display.ready; c.render();
    }, fixture);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const path = `${folder}/${fixture.name}.png`; await page.screenshot({ path });
    records.push({ ...fixture, path, ...await page.evaluate(() => { const c = window.bufferComputer ?? window.bufferDesktop; return { width: innerWidth, height: innerHeight, dpr: devicePixelRatio, text: c.buffer.text(), spans: c.buffer.stats.spans }; }) });
    await page.close();
  }
  await writeFile(folder + "/captures.json", JSON.stringify({ records, errors }, null, 2));
  if (errors.length) throw new Error(errors.join("\n"));
  console.log(JSON.stringify({ captures: records.length, errors, folder }));
} finally { await browser.close(); }
