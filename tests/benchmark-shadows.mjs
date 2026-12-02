import { signIn } from "./computer-session.js";
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const browser = await chromium.launch({ channel: "chrome" });
const cases = [];
try {
  for (const [viewport, size] of [[{ width: 1440, height: 960 }, 16], [{ width: 390, height: 844 }, 24]]) {
    const page = await browser.newPage({ viewport });
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    await page.goto((process.env.SHADOW_URL ?? "http://127.0.0.1:5183") + "/computer.html");
    await page.waitForFunction(() => window.bufferComputer); await signIn(page);
    await page.evaluate(async size => {
      const c = bufferComputer;
      await c.setSetting("motion", false); await c.setSetting("idleEnabled", false);
      await c.setSetting("characterSize", size); await c.setSetting("display", { enabled: false });
      await c.screen.display.ready;
    }, size);
    const result = await page.evaluate(() => {
      const c = bufferComputer, stage = document.getElementById("stage"), results = [];
      const close = () => { for (const w of [...c.manager.windows]) c.closeWindow(w, true); };
      for (const count of [1, 6]) for (const animated of [false, true]) {
        close();
        const windows = Array.from({ length: count }, (_, i) => c.openApp("code", { text: "Layer " + i + "\n" + "ASCII letters remain below shadows.\n".repeat(12) }, { animate: false }));
        const times = [], writes = [];
        for (let frame = 0; frame < 112; frame++) {
          if (animated) for (const w of windows) {
            w.visibility = 1; w.minimized = false;
            w.transition = { kind: "visibility", from: 1, to: 0, start: 0, duration: 480, style: "genie" };
          }
          const previous = c.buffer.stats.totalLineWrites, start = performance.now();
          c.render(animated ? 10 + (frame % 100) / 100 * 450 : 0);
          void stage.offsetHeight;
          if (frame >= 12) { times.push(performance.now() - start); writes.push(c.buffer.stats.totalLineWrites - previous); }
        }
        times.sort((a, b) => a - b); writes.sort((a, b) => a - b);
        results.push({ name: `${count} ${animated ? "Genie" : "static"} window${count === 1 ? "" : "s"}`, medianMs: times[50], p95Ms: times[94], medianLineWrites: writes[50], samples: times.length, spans: c.buffer.stats.spans });
      }
      return { userAgent: navigator.userAgent, grid: [c.screen.cols, c.screen.rows], results };
    });
    if (errors.length) throw new Error(errors.join("\n"));
    cases.push({ viewport, characterSize: size, ...result }); await page.close();
  }
  const data = {
    label: process.env.SHADOW_LABEL ?? "current", measuredAt: new Date().toISOString(),
    method: "Installed headless Chrome, production preview, fresh contexts. Twelve warmups and 100 samples per fixture. CPU character composition, DOM update and forced layout; excludes paint/presentation and input latency. Display filters and idle/motion are disabled in fixtures only. Static windows retain identical content; Genie samples 10-455ms of a 480ms transition. Narrow viewport uses the same computer, not mobile hardware.",
    cases,
  };
  const path = process.env.SHADOW_OUTPUT ?? ".impeccable/review/shadows/current.json";
  await mkdir(dirname(path), { recursive: true }); await writeFile(path, JSON.stringify(data, null, 2) + "\n");
  console.log(JSON.stringify({ path, label: data.label, cases: cases.map(c => ({ viewport: c.viewport, results: c.results })) }));
} finally { await browser.close(); }
