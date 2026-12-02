import { chromium } from '@playwright/test';
import { writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { signIn } from './computer-session.js';

const base = process.env.DISPLAY_PERF_URL ?? 'http://127.0.0.1:5183';
const output = process.env.DISPLAY_PERF_OUTPUT ?? 'docs/display-interaction-benchmark.json';
const browser = await chromium.launch({ channel: 'chrome' });
const cases = [], errors = [], gpuSession = await browser.newBrowserCDPSession();
const gpu = await gpuSession.send('SystemInfo.getInfo');
const summary = values => {
  values.sort((a, b) => a - b);
  return { medianMs: values[Math.floor(values.length * .5)] ?? 0, p95Ms: values[Math.floor(values.length * .95)] ?? 0, samples: values.length };
};
await mkdir('.impeccable/review/display-performance', { recursive: true });

async function finishTrace(cdp) {
  const complete = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
  await cdp.send('Tracing.end');
  const { stream } = await complete;
  let text = '';
  for (;;) { const chunk = await cdp.send('IO.read', { handle: stream }); text += chunk.base64Encoded ? Buffer.from(chunk.data, 'base64').toString() : chunk.data; if (chunk.eof) break; }
  await cdp.send('IO.close', { handle: stream });
  const trace = JSON.parse(text), names = ['Paint', 'RasterTask', 'GPUTask', 'DrawFrame', 'CompositeLayers', 'UpdateLayoutTree', 'Layout', 'FunctionCall'];
  return Object.fromEntries(names.map(name => {
    const events = trace.traceEvents.filter(event => event.name === name && event.ph === 'X' && Number.isFinite(event.dur));
    return [name, { count: events.length, totalThreadMs: events.reduce((sum, event) => sum + event.dur / 1000, 0), ...summary(events.map(event => event.dur / 1000)) }];
  }));
}

try {
  const page = await browser.newPage({ viewport: { width: 1676, height: 907 }, deviceScaleFactor: 2 });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base + '/computer.html?app=playroom'); await page.waitForFunction(() => window.bufferComputer); await signIn(page);
  await page.evaluate(async () => {
    const c = bufferComputer; await c.setSetting('motion', false); await c.setSetting('idleEnabled', false);
    for (const win of [...c.manager.windows]) c.closeWindow(win, true);
    c.openApp('playroom', {}, { animate: false }); c.render();
  });
  const cdp = await page.context().newCDPSession(page); await cdp.send('Performance.enable');
  for (const workload of ['static Playroom + pointer', 'animated axes + pointer']) {
    await page.evaluate(workload => {
      const c = bufferComputer;
      for (const win of [...c.manager.windows]) c.closeWindow(win, true);
      if (workload.startsWith('animated')) { const win = c.openApp('effects', { effect: 'axes3d', paused: false }, { animate: false }); c.manager.maximize(win); }
      else c.openApp('playroom', {}, { animate: false });
      c.render();
    }, workload);
    for (let round = 0; round < 2; round++) {
      const settings = [[false, false], [true, false], [false, true], [true, true]];
      if (round) settings.reverse();
      for (const [bloom, fisheye] of settings) {
        await page.evaluate(async ({ bloom, fisheye }) => {
          const c = bufferComputer; await c.setSetting('display', { enabled: true, led: true, ledStrength: .12, ledPitch: 5, scanlines: true, scanlineStrength: .08, scanlinePitch: 8, vignette: true, vignetteStrength: .3, bloom, bloomStrength: 1, bloomRadius: 8, bloomThreshold: .25, fisheye, fisheyeStrength: .08 });
          await c.screen.display.ready; c.render();
          for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame);
        }, { bloom, fisheye });
        const before = await cdp.send('Performance.getMetrics');
        await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline.frame,cc,gpu,viz,benchmark', transferMode: 'ReturnAsStream' });
        const result = await page.evaluate(async () => {
          const c = bufferComputer, stage = document.querySelector('#stage'), intervals = [], handlers = [];
          const frames = c.buffer.stats.frames, lines = c.buffer.stats.totalLineWrites, builds = c.screen.display.builds, filters = c.screen.display.filterBuilds;
          const compositions = c.renderStats ? { ...c.renderStats } : null;
          let previous;
          for (let frame = 0; frame < 72; frame++) {
            const now = await new Promise(requestAnimationFrame);
            if (previous !== undefined) intervals.push(now - previous);
            previous = now;
            for (let event = 0; event < 3; event++) {
              const n = frame * 3 + event, x = 32 + (n * 19) % (innerWidth - 64), y = innerHeight * .50 + Math.sin(n * .31) * innerHeight * .27;
              const start = performance.now();
              stage.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 7, pointerType: 'mouse', clientX: x, clientY: y, movementX: 19, movementY: 1 }));
              handlers.push(performance.now() - start);
            }
          }
          await new Promise(requestAnimationFrame);
          return { intervals, handlers, appFrames: c.buffer.stats.frames - frames, changedLines: c.buffer.stats.totalLineWrites - lines, mapBuilds: c.screen.display.builds - builds, filterBuilds: c.screen.display.filterBuilds - filters,
            fullCompositions: compositions ? c.renderStats.fullFrames - compositions.fullFrames : c.buffer.stats.frames - frames,
            pointerPatches: compositions ? c.renderStats.pointerFrames - compositions.pointerFrames : 0,
            grid: [c.screen.cols, c.screen.rows], settings: c.settings.display };
        });
        const trace = await finishTrace(cdp), after = await cdp.send('Performance.getMetrics');
        const metric = (value, name) => value.metrics.find(item => item.name === name)?.value ?? 0;
        const metrics = Object.fromEntries(['TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration', 'LayoutCount', 'RecalcStyleCount'].map(name => [name, metric(after, name) - metric(before, name)]));
        const { intervals, handlers, ...rest } = result;
        const item = { workload, round, bloom, fisheye, observedRaf: summary(intervals), handler: summary(handlers), over25MsIntervals: intervals.filter(ms => ms > 25).length, metrics, trace, ...rest };
        cases.push(item);
        console.log(JSON.stringify({ workload, round, bloom, fisheye, raf: item.observedRaf, taskMs: metrics.TaskDuration * 1000, rasterMs: trace.RasterTask.totalThreadMs, gpuThreadMs: trace.GPUTask.totalThreadMs }));
      }
    }
  }
  const result = { date: new Date().toISOString(), hardware: execFileSync('sysctl', ['-n', 'machdep.cpu.brand_string'], { encoding: 'utf8' }).trim(),
    viewport: [1676, 907], dpr: 2, framebuffer: [3352, 1814], gpu: { devices: gpu.gpu.devices, featureStatus: gpu.gpu.featureStatus },
    method: 'Installed headless Chrome, production bundle. Static Playroom or animated axes, 72 rAF steps with three synthetic pointer events per step, after 12 warmup frames. Two rounds in forward/reverse effect order. User Bloom values: 100% / 8 framebuffer px / 25% threshold. Other captured effects held constant. CDP main-thread metrics plus trace Paint/RasterTask/GPUTask wall durations. Summed parallel-thread task durations are workload, not frame latency or hardware GPU duration. rAF cadence is scheduling, not physical FPS or input-to-photon latency. One benchmark process; no concurrent agent test/capture run.', cases, errors };
  await writeFile(output, JSON.stringify(result, null, 2));
  if (errors.length) throw Error(errors.join('\n'));
  console.log('Saved ' + output);
} finally { await browser.close(); }
