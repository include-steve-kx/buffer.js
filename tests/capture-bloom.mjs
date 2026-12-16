import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { signIn } from "./computer-session.js";
const directory = ".impeccable/review/bloom", records = [], errors = [];
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const fixture of [
    { name: "off", theme: "phosphor", bloom: false },
    { name: "default", theme: "phosphor", bloom: true },
    { name: "strong", theme: "phosphor", bloom: true, bloomStrength: .75, bloomRadius: 6, bloomThreshold: .25 },
    { name: "paper", theme: "paper", bloom: true },
    { name: "narrow", theme: "blue", bloom: true, width: 390, height: 844, size: 24 },
    { name: "controls", theme: "blue", bloom: true, controls: true },
  ]) {
    const page = await browser.newPage({ viewport: { width: fixture.width ?? 1440, height: fixture.height ?? 960 } });
    page.on("pageerror", error => errors.push(fixture.name + ": " + error.message));
    await page.goto((process.env.BLOOM_URL ?? "http://127.0.0.1:5183") + "/computer.html");
    await page.waitForFunction(() => window.bufferComputer); await signIn(page);
    await page.evaluate(async fixture => {
      const c = bufferComputer;
      await c.setSetting("idleEnabled", false); await c.setSetting("motion", false);
      await c.setSetting("theme", fixture.theme); await c.setSetting("characterSize", fixture.size ?? 16);
      await c.setSetting("display", { bloom: fixture.bloom, bloomStrength: fixture.bloomStrength ?? .25, bloomRadius: fixture.bloomRadius ?? 2, bloomThreshold: fixture.bloomThreshold ?? .5 });
      for (const win of [...c.manager.windows]) c.closeWindow(win, true);
      const w = c.openApp("effects", { effect: "axes3d", paused: true, frozen: 3 }, { animate: false, bounds: { x: 8, y: 4, width: 118, height: 35 } });
      if (fixture.width) c.manager.maximize(w);
      c.render();
      if (fixture.controls) {
        c.ui.controls().find(r => r.id === "bar-View").action(); c.render();
        for (const label of ["Display effects", "Bloom"]) { c.ui.controls().find(r => r.label.trim().replace(/^\* /, "") === label).action(); c.render(); }
      }
      await c.screen.display.ready; await new Promise(requestAnimationFrame); c.render();
    }, fixture);
    const path = `${directory}/${fixture.name}.png`; await page.screenshot({ path });
    records.push({ ...fixture, path, settings: await page.evaluate(() => bufferComputer.screen.display.settings) }); await page.close();
  }
  await writeFile(directory + "/captures.json", JSON.stringify({ records, errors }, null, 2));
  if (errors.length) throw Error(errors.join("\n")); console.log(JSON.stringify({ directory, captures: records.length, errors }));
} finally { await browser.close(); }
