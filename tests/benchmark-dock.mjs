import { signIn } from "./computer-session.js";
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const browser = await chromium.launch({ channel: "chrome" }), cases = [];
try {
  for (const display of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    await page.goto((process.env.DOCK_URL ?? "http://127.0.0.1:5183") + "/computer.html"); await page.waitForFunction(() => window.bufferComputer); await signIn(page);
    await page.evaluate(async display => {
      const c = bufferComputer;
      await c.setSetting("motion", true); await c.setSetting("idleEnabled", false);
      if (!display) await c.setSetting("display", { enabled: false });
      for (const w of [...c.manager.windows]) c.closeWindow(w, true);
      await c.screen.display.ready; c.render();
      const stage = document.getElementById("stage"), tick = c.manager.tick.bind(c.manager), describe = c.ui.describe.bind(c.ui);
      window.dockSamples = []; window.dockStart = null;
      c.manager.tick = (...args) => { window.dockStart = performance.now(); return tick(...args); };
      c.ui.describe = (...args) => {
        const result = describe(...args); void stage.offsetHeight;
        if (window.dockStart !== null) dockSamples.push(performance.now() - window.dockStart);
        window.dockStart = null; return result;
      };
    }, display);
    const targets = await page.evaluate(() => {
      const c = bufferComputer;
      return ["code", "files", "terminal", "draw", "effects", "settings"].map(id => {
        const r = c.ui.regions.find(r => r.appId === id); return c.screen.client(r.x + r.width / 2, r.y + r.height - .5);
      });
    });
    // Real time / actual scheduled hover frames, including repeated reversals.
    for (let i = 0; i < 24; i++) {
      const p = targets[i % targets.length]; await page.mouse.move(p.x, p.y); await page.waitForTimeout(i < 6 ? 260 : 96);
      if (i === 5) await page.evaluate(() => { dockSamples.length = 0; });
    }
    await page.mouse.move(0, 0); await page.waitForTimeout(240);
    const result = await page.evaluate(async () => {
      const c = bufferComputer, samples = dockSamples.slice().sort((a, b) => a - b), writes = c.buffer.stats.totalLineWrites;
      dockSamples.length = 0; await new Promise(resolve => setTimeout(resolve, 1100));
      return { userAgent: navigator.userAgent, samples: samples.length, medianMs: samples[Math.floor(samples.length / 2)],
        p95Ms: samples[Math.floor(samples.length * .95)], settledLineWrites: c.buffer.stats.totalLineWrites - writes,
        settledRenders: dockSamples.length, spans: c.buffer.stats.spans, animationActive: c.dockMotion?.active ?? null };
    });
    cases.push({ displayEffects: display ? "default on" : "off", ...result }); await page.close();
  }
  const path = process.env.DOCK_OUTPUT ?? ".impeccable/review/dock-motion/benchmark.json";
  const result = { measuredAt: new Date().toISOString(), label: process.env.DOCK_LABEL ?? "current", viewport: [1440, 960],
    method: "Installed headless Chrome, production preview, fresh contexts. Six hover warmups, eighteen rapid hover transitions and a final exit. Actual scheduled frames; CPU character composition, DOM/semantics updates and forced layout from manager.tick through ui.describe. Excludes browser paint/presentation, display-filter GPU time and native input latency. One settled second checks unchanged line writes and animation completion. Before version switches size immediately; after version interpolates, so sample counts and work are intentionally different.", cases };
  await mkdir(dirname(path), { recursive: true }); await writeFile(path, JSON.stringify(result, null, 2) + "\n"); console.log(JSON.stringify(result));
} finally { await browser.close(); }
