import { signIn } from "./computer-session.js";
import { chromium } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const browser = await chromium.launch({ channel: 'chrome' });
const cases = [], errors = [];
const base = process.env.LAB_URL ?? 'http://127.0.0.1:5180';
try {
  for (const view of [
    { width: 1920, height: 1080, deviceScaleFactor: 1 },
    { width: 3840, height: 2160, deviceScaleFactor: 1 },
    { width: 1920, height: 1080, deviceScaleFactor: 2 },
  ]) {
    const page = await browser.newPage({ viewport: { width: view.width, height: view.height }, deviceScaleFactor: view.deviceScaleFactor });
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base + '/computer.html');
    await page.waitForFunction(() => window.bufferComputer); await signIn(page);
    await page.evaluate(async () => {
      const c = bufferComputer;
      await c.setSetting('motion', false); await c.setSetting('idleEnabled', false);
      for (const w of [...c.manager.windows]) c.closeWindow(w, true);
      const w = c.openApp('effects', { effect: 'axes3d', paused: true, frozen: 0 }, { animate: false });
      c.manager.maximize(w); c.render();
    });
    for (const [name, settings] of [['bypass', { enabled: false }], ['default', { enabled: true }], ['default + fisheye', { fisheye: true, fisheyeStrength: 0.18 }]]) {
      const result = await page.evaluate(async ({ name, settings }) => {
        const c = bufferComputer; const w = c.manager.windows.find(w => w.app === 'effects');
        const start = performance.now(); await c.setSetting('display', settings); await c.screen.display.ready;
        const setupMs = performance.now() - start, builds = c.screen.display.builds;
        const cpu = [], intervals = []; let previous;
        for (let frame = 0; frame < 105; frame++) {
          const now = await new Promise(requestAnimationFrame);
          if (frame >= 15 && previous !== undefined) intervals.push(now - previous);
          previous = now; w.data.frozen = frame / 30;
          const before = performance.now(); c.render(now); void document.querySelector('#stage').offsetHeight;
          if (frame >= 15) cpu.push(performance.now() - before);
        }
        const summary = values => { values.sort((a,b) => a-b); return { medianMs: values[Math.floor(values.length / 2)], p95Ms: values[Math.floor(values.length * .95)], samples: values.length }; };
        return { name, cssViewport: [innerWidth, innerHeight], dpr: devicePixelRatio, framebuffer: [innerWidth * devicePixelRatio, innerHeight * devicePixelRatio], grid: [c.screen.cols, c.screen.rows], cpuComposeDomLayout: summary(cpu), observedRafInterval: summary(intervals), setupMs, mapBuildsDuringFrames: c.screen.display.builds - builds, userAgent: navigator.userAgent, settings: c.screen.display.settings };
      }, { name, settings });
      cases.push(result);
    }
    await page.close();
  }
  const result = { date: new Date().toISOString(), hardware: execFileSync('sysctl', ['-n', 'machdep.cpu.brand_string'], { encoding: 'utf8' }).trim(), method: 'Installed headless Chrome on production preview. Maximized animated XYZ-axis fixture rendered explicitly once per requestAnimationFrame; underlying app effect is paused. Fifteen warmup and ninety measured callbacks per case. CPU includes scene composition, DOM updates and forced layout, excluding asynchronous raster/compositing/GPU completion. rAF intervals observe scheduling/presentation pressure but do not establish GPU duration, display FPS, or native-browser performance. No concurrent regression/capture process. Display map builds must remain zero during frames.', cases, errors };
  await writeFile('docs/display-benchmark.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally { await browser.close(); }
