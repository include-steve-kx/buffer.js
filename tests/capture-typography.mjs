import { signIn } from "./computer-session.js";
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
const folder = ".impeccable/review/typography", records = [], errors = [];
const browser = await chromium.launch({ channel: "chrome" }); await mkdir(folder, { recursive: true });
try {
  const fixtures = [
    ...["/", "/computer.html", "/playroom.html"].flatMap(route => ["ibm-plex-mono", "iosevka-fixed", "turret-road"].map(font => ({ route, font, name: (route === "/" ? "playground" : route.slice(1,-5)) + "-" + font }))),
    { name: "turret-extra-light", route: "/computer.html", font: "turret-road", weight: 200 },
    { name: "turret-purple", route: "/computer.html", font: "turret-road", theme: "orchid" },
    { name: "turret-narrow", route: "/computer.html", font: "turret-road", size: 24, width: 390, height: 844 },
  ];
  for (const fixture of fixtures) {
    const page = await browser.newPage({ viewport: { width: fixture.width ?? 1440, height: fixture.height ?? 960 } });
    page.on("pageerror", e => errors.push(fixture.name + ": " + e.message));
    await page.goto((process.env.FONT_URL ?? "http://127.0.0.1:5183") + fixture.route); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
    await page.evaluate(async f => {
      const c = window.bufferComputer ?? window.bufferDesktop;
      if (window.bufferComputer) {
        await c.setSetting("motion", false); await c.setSetting("idleEnabled", false);
        await c.setSetting("font", f.font); await c.setSetting("fontWeight", f.weight ?? 300); await c.setSetting("characterSize", f.size ?? 16); await c.setSetting("theme", f.theme ?? "blue");
        for (const w of [...c.manager.windows]) c.closeWindow(w, true);
        if (!f.width) {
          c.openApp("notebook", { text: "ABCDEFGHIJKLMN OPQRSTUVWXYZ\nabcdefghijklmnopqrstuvwxyz\n0123456789  .,:;!?+-*/=@#\n\nThin strokes, fixed cells.\n\nWindows, menus and scenes\nshare this character grid." }, { animate: false, bounds: { x: 10, y: 5, width: 67, height: 26 } });
          c.openApp("effects", { effect: "axes3d", paused: true, frozen: 1.7 }, { animate: false, bounds: { x: 70, y: 10, width: 66, height: 28 } });
        }
        c.openApp("settings", {}, { animate: false, bounds: f.width ? undefined : { x: 13, y: 7, width: 54, height: 30 } });
      } else { c.state.paused = true; c.state.inspector = false; c.setEffect("axes3d"); await c.setTypography({ font: f.font, size: f.size ?? 16, weight: f.weight ?? 300 }); c.openWindow("display"); }
      await c.screen.display.ready; await new Promise(requestAnimationFrame); c.render();
    }, fixture);
    await page.mouse.move(2, 2); await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const path = `${folder}/${fixture.name}.png`; await page.screenshot({ path });
    records.push({ ...fixture, path, ...await page.evaluate(() => { const c = window.bufferComputer ?? window.bufferDesktop; return { typography: c.screen.typography, grid: [c.screen.cols,c.screen.rows], cell:[c.screen.cellWidth,c.screen.cellHeight], text:c.buffer.text() }; }) });
    await page.close();
  }
  await writeFile(folder + "/captures.json", JSON.stringify({ records, errors },null,2)); if(errors.length) throw Error(errors.join("\n")); console.log(JSON.stringify({folder,captures:records.length,errors}));
} finally { await browser.close(); }
