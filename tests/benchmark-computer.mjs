import { signIn } from "./computer-session.js";
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";

const browser = await chromium.launch({ channel: "chrome" });
const cases = [];
try {
  for (const [viewport, size] of [[{ width: 1440, height: 960 }, 16], [{ width: 390, height: 844 }, 24]]) {
    const page = await browser.newPage({ viewport });
    const errors = []; page.on("pageerror", e => errors.push(String(e)));
    await page.goto((process.env.COMPUTER_URL ?? "http://127.0.0.1:5181") + "/computer.html");
    await page.waitForFunction(() => window.bufferComputer); await signIn(page);
    await page.evaluate(async size => { const c = bufferComputer; await c.setSetting("motion", false); await c.setSetting("idleEnabled", false); await c.setSetting("characterSize", size); }, size);
    const measured = await page.evaluate(() => {
      const c = bufferComputer, stage = document.getElementById("stage"), results = [];
      const closeAll = () => { for (const w of [...c.manager.windows]) c.closeWindow(w, true); };
      const measure = (name, setup, step = () => {}, cleanup = () => {}) => {
        setup(); const times = [], writes = [];
        for (let frame = 0; frame < 36; frame++) {
          const beforeWrites = c.buffer.stats.totalLineWrites, start = performance.now();
          step(frame); c.render(frame / 35 * 475); void stage.offsetHeight; cleanup();
          if (frame >= 6) { times.push(performance.now() - start); writes.push(c.buffer.stats.totalLineWrites - beforeWrites); }
        }
        times.sort((a, b) => a - b);
        results.push({ name, cells: [c.screen.cols, c.screen.rows], spans: c.buffer.stats.spans, medianMs: times[15], p95Ms: times[28], samples: times.length, medianLineWrites: writes.sort((a, b) => a - b)[15] });
      };
      measure("static desktop", () => {});
      let effect;
      measure("XYZ effect", () => { closeAll(); effect = c.openApp("effects", { effect: "axes3d", paused: true }, { animate: false, bounds: c.manager.area }); }, frame => { effect.data.frozen = frame / 30; });
      let windows;
      measure("six-window Genie", () => { closeAll(); windows = Array.from({ length: 6 }, (_, i) => c.openApp("code", { text: "window " + i + "\n" + "ASCII ".repeat(60) }, { animate: false })); }, frame => {
        for (const w of windows) w.transition = { kind: "visibility", from: 1, to: 0, start: 0, duration: 480, style: "genie" };
      });
      let launched;
      measure("open and close", closeAll, () => { launched = c.openApp("code", {}, { animate: false }); }, () => c.closeWindow(launched, true));
      return { userAgent: navigator.userAgent, results };
    });
    if (errors.length) throw Error(errors.join("\n"));
    cases.push({ viewport, characterSize: size, ...measured }); await page.close();
  }
  const data = {
    date: "2026-11-29", cpu: execFileSync("sysctl", ["-n", "machdep.cpu.brand_string"], { encoding: "utf8" }).trim(),
    method: "Production bundle in installed headless Chrome, one clean browser context per viewport. Six warmups and thirty samples per fixture. CPU composition, DOM update and forced layout; excludes paint/presentation, asynchronous worker execution and refresh-rate claims. XYZ advances a paused scene by 1/30 second per frame. Genie samples six windows over 0-475ms of a 480ms transition. Open/close includes window allocation and disposal. Static desktop measures repeated unchanged composition, not scheduler wake frequency.",
    cases,
  };
  await writeFile("docs/computer-benchmark.json", JSON.stringify(data, null, 2)); console.log(JSON.stringify(data, null, 2));
} finally { await browser.close(); }
