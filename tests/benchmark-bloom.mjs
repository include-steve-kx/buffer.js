import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { signIn } from "./computer-session.js";
const browser = await chromium.launch({ channel: "chrome" }), cases = [], errors = [];
try {
  for (const view of [{ width: 1920, height: 1080, deviceScaleFactor: 1 }, { width: 3840, height: 2160, deviceScaleFactor: 1 }, { width: 1920, height: 1080, deviceScaleFactor: 2 }]) {
    const page = await browser.newPage({ viewport: { width: view.width, height: view.height }, deviceScaleFactor: view.deviceScaleFactor });
    page.on("pageerror", e => errors.push(e.message));
    await page.goto((process.env.BLOOM_URL ?? "http://127.0.0.1:5183") + "/computer.html"); await page.waitForFunction(() => window.bufferComputer); await signIn(page);
    await page.evaluate(async () => {
      const c = bufferComputer; await c.setSetting("motion", false); await c.setSetting("idleEnabled", false);
      for (const w of [...c.manager.windows]) c.closeWindow(w, true);
      const w = c.openApp("effects", { effect: "axes3d", paused: true, frozen: 0 }, { animate: false }); c.manager.maximize(w); c.render();
    });
    for (const [name, settings] of [["without bloom", { bloom: false }], ["default bloom", { bloom: true, bloomStrength: .25, bloomRadius: 2, bloomThreshold: .5 }], ["wide glow", { bloom: true, bloomStrength: .75, bloomRadius: 6, bloomThreshold: .25 }]]) {
      cases.push(await page.evaluate(async ({ name, settings }) => {
        const c = bufferComputer, d = c.screen.display, w = c.manager.windows.find(w => w.app === "effects");
        const setup = performance.now(); await c.setSetting("display", settings); await d.ready;
        const setupMs = performance.now() - setup, builds = d.builds, filterBuilds = d.filterBuilds, cpu = [], intervals = []; let previous;
        for (let frame = 0; frame < 75; frame++) {
          const now = await new Promise(requestAnimationFrame);
          if (frame >= 15 && previous !== undefined) intervals.push(now - previous);
          previous = now; w.data.frozen = frame / 30;
          const start = performance.now(); c.render(now); void document.querySelector("#stage").offsetHeight;
          if (frame >= 15) cpu.push(performance.now() - start);
        }
        const summary = values => { values.sort((a, b) => a - b); return { medianMs: values[Math.floor(values.length / 2)], p95Ms: values[Math.floor(values.length * .95)], samples: values.length }; };
        return { name, cssViewport: [innerWidth, innerHeight], dpr: devicePixelRatio, framebuffer: [innerWidth * devicePixelRatio, innerHeight * devicePixelRatio], grid: [c.screen.cols, c.screen.rows], cpuComposeDomLayout: summary(cpu), observedRafInterval: summary(intervals), setupMs, mapBuildsDuringFrames: d.builds - builds, filterBuildsDuringFrames: d.filterBuilds - filterBuilds, settings: d.settings, userAgent: navigator.userAgent };
      }, { name, settings }));
    }
    await page.close();
  }
  const result = { date: new Date().toISOString(), hardware: execFileSync("sysctl", ["-n", "machdep.cpu.brand_string"], { encoding: "utf8" }).trim(), method: "Installed headless Chrome, production bundle, maximized XYZ-axis scene. Each case keeps the captured LED/scanline/vignette/fisheye defaults and changes only bloom. Fifteen warmup and sixty measured rAF callbacks. CPU includes explicit composition, DOM update and forced layout, excluding asynchronous raster/compositing/GPU completion. rAF intervals observe scheduling pressure, not GPU duration, physical display FPS or native-browser latency. No concurrent capture/regression process. No source readback; no lens/filter rebuild is expected during measured frames.", cases, errors };
  await writeFile("docs/bloom-benchmark.json", JSON.stringify(result, null, 2));
  if (errors.length) throw Error(errors.join("\n")); console.log(JSON.stringify(result, null, 2));
} finally { await browser.close(); }
