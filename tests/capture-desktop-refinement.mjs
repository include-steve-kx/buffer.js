import { signIn } from "./computer-session.js";
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";

const folder = ".impeccable/review/desktop-refinement", records = [], errors = [];
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  const fixtures = [
    ...["blue", "orchid", "phosphor", "amber", "paper"].map(theme => ({ name: "halo-" + theme, kind: "halo", theme, flat: true })),
    { name: "desktop", kind: "halo" },
    { name: "draw-desktop", kind: "draw" }, { name: "draw-tablet", kind: "draw", width: 1024, height: 768 },
    { name: "draw-mobile", kind: "draw", width: 390, height: 844, size: 24 },
    { name: "search-desktop", kind: "search" }, { name: "search-mobile", kind: "search", width: 390, height: 844, size: 24 },
    { name: "search-playroom", kind: "search", route: "/playroom.html", width: 576, height: 808, dpr: 2.4 },
    { name: "dock-hover", kind: "dock" }, { name: "calendar", kind: "clock", width: 1024, height: 768 },
  ];
  for (const fixture of fixtures) {
    const page = await browser.newPage({ viewport: { width: fixture.width ?? 1440, height: fixture.height ?? 960 }, deviceScaleFactor: fixture.dpr ?? 1 });
    page.on("pageerror", e => errors.push(fixture.name + ": " + e.message));
    await page.goto((process.env.DESKTOP_URL ?? "http://127.0.0.1:5183") + (fixture.route ?? "/computer.html"));
    await page.waitForFunction(() => window.bufferComputer); await signIn(page);
    await page.evaluate(async fixture => {
      const c = bufferComputer;
      await c.setSetting("motion", false); await c.setSetting("idleEnabled", false);
      await c.setSetting("characterSize", fixture.size ?? 16); await c.setSetting("theme", fixture.theme ?? "blue");
      if (fixture.flat) await c.setSetting("display", { enabled: false });
      for (const w of [...c.manager.windows]) c.closeWindow(w, true);
      if (fixture.kind === "halo" || fixture.kind === "search") {
        c.openApp("notebook", { text: "A notebook line remains visible through the shadow.\n".repeat(40) }, { animate: false, bounds: { x: 12, y: 5, width: 100, height: 34 } });
        if (fixture.kind === "halo") c.openApp("settings", {}, { animate: false, bounds: { x: 38, y: 12, width: 60, height: 22 } });
      }
      if (fixture.kind === "draw" || fixture.kind === "dock") {
        const w = c.openApp("draw", { path: "/Projects/cat.ascii.json" }, { animate: false, bounds: { x: 8, y: 4, width: 96, height: 33 } }); c.render();
        const art = [" /\\_/\\", "( o.o )", " > ^ <"];
        const originX = Math.min(20, Math.max(9, w.data.canvas.width - 9));
        art.forEach((line, y) => [...line].forEach((char, x) => { if (char !== " ") w.data.cells.set((originX + x) + "," + (6 + y), { c: char, color: c.ui.theme.foreground, backgroundColor: c.ui.theme.background }); }));
      }
      if (fixture.kind === "search") {
        await c.fs.write("/Projects/Project notes.txt", "A local project note.");
        await c.fs.write("/Home/Meeting notes.txt", "Another local note.");
      }
      await c.screen.display.ready; c.render();
    }, fixture);
    if (fixture.kind === "search") {
      await page.evaluate(() => bufferComputer.openSearch());
      await page.locator("textarea").fill(fixture.name === "search-mobile" ? "draw" : "note");
    } else if (fixture.kind === "dock" || fixture.kind === "clock") {
      const id = fixture.kind === "dock" ? "dock-code" : "bar-clock";
      const p = await page.evaluate(id => { const c = bufferComputer; c.render(); const r = c.ui.regions.find(r => r.id === id); return c.screen.client(r.x + r.width / 2, r.y + (id.startsWith("dock-") ? r.height - .5 : .5)); }, id);
      if (fixture.kind === "dock") await page.mouse.move(p.x, p.y); else await page.mouse.click(p.x, p.y);
    }
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const path = `${folder}/${fixture.name}.png`; await page.screenshot({ path });
    records.push({ ...fixture, path, ...await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio, text: bufferComputer.buffer.text(), spans: bufferComputer.buffer.stats.spans })) });
    await page.close();
  }
  await writeFile(folder + "/captures.json", JSON.stringify({ errors, records }, null, 2));
  if (errors.length) throw new Error(errors.join("\n"));
  console.log(JSON.stringify({ folder, captures: records.length, errors }));
} finally { await browser.close(); }
