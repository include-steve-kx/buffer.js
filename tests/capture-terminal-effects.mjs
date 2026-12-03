import { signIn } from "./computer-session.js";
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";

const folder = ".impeccable/review/terminal-effects", records = [], errors = [];
const browser = await chromium.launch({ channel: "chrome" });
await mkdir(folder, { recursive: true });
try {
  const fixtures = [
    { name: "maze", effect: "ten-print", time: 10.1 },
    { name: "storm", effect: "virus", time: 4.2 },
    { name: "storm-purple", effect: "virus", time: 4.2, theme: "orchid" },
    ...[0, .05, .12, .3].map(time => ({ name: "expand-" + time, effect: "virus", time, flat: true })),
    { name: "narrow", effect: "virus", time: 4.2, width: 390, height: 844, size: 24 },
  ];
  for (const fixture of fixtures) {
    const page = await browser.newPage({ viewport: { width: fixture.width ?? 1440, height: fixture.height ?? 960 } });
    page.on("pageerror", e => errors.push(fixture.name + ": " + e.message));
    await page.goto((process.env.EFFECTS_URL ?? "http://127.0.0.1:5180") + "/computer.html");
    await page.waitForFunction(() => window.bufferComputer); await signIn(page);
    const model = await page.evaluate(async fixture => {
      const c = bufferComputer;
      await c.setSetting("motion", false); await c.setSetting("idleEnabled", false);
      await c.setSetting("theme", fixture.theme ?? "blue"); await c.setSetting("characterSize", fixture.size ?? 16);
      if (fixture.flat) await c.setSetting("display", { enabled: false });
      for (const w of [...c.manager.windows]) c.closeWindow(w, true);
      const w = c.openApp("effects", { effect: fixture.effect, paused: true, frozen: fixture.time }, { animate: false, bounds: { x: 8, y: 4, width: 116, height: 36 } });
      await c.screen.display.ready; await new Promise(requestAnimationFrame); c.render();
      return { bounds: w.bounds, text: w.surface.text(), cells: c.screen.cols * c.screen.rows };
    }, fixture);
    await page.mouse.move(2, 2); await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const path = `${folder}/${fixture.name}.png`; await page.screenshot({ path });
    records.push({ ...fixture, path, ...model }); await page.close();
  }
  await writeFile(folder + "/captures.json", JSON.stringify({ records, errors }, null, 2));
  if (errors.length) throw Error(errors.join("\n"));
  console.log(JSON.stringify({ captures: records.length, errors, folder }));
} finally { await browser.close(); }
