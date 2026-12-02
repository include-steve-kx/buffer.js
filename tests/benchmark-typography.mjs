import { signIn } from "./computer-session.js";
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { execFileSync } from "node:child_process";

const browser = await chromium.launch({ channel: "chrome" }), cases = [];
try {
  for (const route of ["/", "/computer.html", "/playroom.html"]) for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: width === 1440 ? 960 : 844 } });
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    await page.goto((process.env.FONT_URL ?? "http://127.0.0.1:5183") + route);
    await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
    const result = await page.evaluate(async ({ width, baseline }) => {
      const c = window.bufferComputer ?? window.bufferDesktop, computer = !!window.bufferComputer;
      if (computer) { await c.setSetting("motion", false); await c.setSetting("idleEnabled", false); await c.setSetting("display", { enabled: false }); }
      else { c.state.paused = true; await c.setDisplayEffects({ enabled: false }); }
      const size = width === 1440 ? 16 : 24;
      if (computer) await c.setSetting("characterSize", size); else await c.setCharacterSize(size);
      let effect;
      if (computer) {
        for (const w of [...c.manager.windows]) c.closeWindow(w, true);
        effect = c.openApp("effects", { effect: "axes3d", paused: true, frozen: 2 }, { animate: false, bounds: { x: 0, y: 2, width: c.screen.cols, height: c.screen.rows - 7 } });
      } else { c.state.inspector = false; c.setEffect("axes3d"); c.state.paused = true; }
      const families = baseline ? ["ibm-plex-mono"] : c.screen.fonts.map(f => f.id), results = [];
      for (const font of families) {
        const start = performance.now();
        if (!baseline) { if (computer) await c.setSetting("font", font); else await c.setFont(font); }
        await c.screen.display.ready; await new Promise(requestAnimationFrame); c.render();
        const switchMs = performance.now() - start, initialMeasures = c.screen.typographyStats?.measurements;
        const times = [], writes = [];
        for (let i = 0; i < 112; i++) {
          if (effect) effect.data.frozen = 2 + i / 60;
          const previous = c.buffer.stats.totalLineWrites, start = performance.now(); c.render(); void document.getElementById("stage").offsetHeight;
          if (i >= 12) { times.push(performance.now() - start); writes.push(c.buffer.stats.totalLineWrites - previous); }
        }
        times.sort((a, b) => a - b); writes.sort((a, b) => a - b);
        results.push({ font, switchMs, grid: [c.screen.cols, c.screen.rows], cell: [c.screen.cellWidth, c.screen.cellHeight], medianMs: times[50], p95Ms: times[94], samples: times.length, medianLineWrites: writes[50], spans: c.buffer.stats.spans, measurementsDuringRendering: initialMeasures === undefined ? null : c.screen.typographyStats.measurements - initialMeasures });
      }
      if (!baseline) {
        const warm = Object.fromEntries(families.map(font => [font, []])), measured = c.screen.typographyStats.measurements;
        for (let i = 0; i < 10; i++) for (const font of families) {
          const start = performance.now(); if (computer) await c.setSetting("font", font); else await c.setFont(font);
          c.render(); void document.getElementById("stage").offsetHeight; warm[font].push(performance.now() - start);
        }
        for (const result of results) { warm[result.font].sort((a,b)=>a-b); result.warmSwitchMedianMs = warm[result.font][5]; result.warmSwitchP95Ms = warm[result.font][9]; }
        results.forEach(result => result.measurementsDuringWarmSwitches = c.screen.typographyStats.measurements - measured);
      }
      return { userAgent: navigator.userAgent, results };
    }, { width, baseline: process.env.FONT_LABEL === "baseline" });
    if (errors.length) throw Error(errors.join("\n")); cases.push({ route, width, ...result }); await page.close();
  }
  const data = { label: process.env.FONT_LABEL ?? "current", measuredAt: new Date().toISOString(), cpu: execFileSync("sysctl", ["-n", "machdep.cpu.brand_string"], { encoding: "utf8" }).trim(), method: "Installed headless Chrome, production bundle, fresh context per route/viewport, DPR 1. Twelve warmups and 100 samples. CPU composition, DOM update and forced layout; excludes paint/presentation, input latency and FPS claims. Display effects, idle and motion disabled for measurement. Playground is a frozen XYZ scene; desktop scenes advance a paused XYZ clock by 1/60 second per sample. First selection timings include font validation/loading and display-layout settlement, with the default font already used at startup. Font families share the requested size; their differing cell counts are intentional.", cases };
  const path = process.env.FONT_OUTPUT ?? ".impeccable/review/typography/current.json";
  await mkdir(dirname(path), { recursive: true }); await writeFile(path, JSON.stringify(data, null, 2) + "\n");
  console.log(JSON.stringify({ path, cases: cases.map(({ route, width, results }) => ({ route, width, results })) }));
} finally { await browser.close(); }
