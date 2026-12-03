import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { signIn } from './computer-session.js';

// Run alone against an already-built production preview. Browser capture and
// compositing are included in the interaction traces, not hidden by shader-only
// timings. GPU timestamp queries are a separate, opt-in diagnostic phase.
const base = process.env.BLOOM_PERF_URL ?? 'http://127.0.0.1:5183';
const output = process.env.BLOOM_PERF_OUTPUT ?? 'docs/bloom-methods-benchmark.json';
const steps = Number(process.env.BLOOM_PERF_STEPS ?? 48);
const rounds = Number(process.env.BLOOM_PERF_ROUNDS ?? 2);
const variants = [
  { id: 'off', bloom: false, method: 'svg', scale: .5 },
  { id: 'svg', bloom: true, method: 'svg', scale: .5 },
  { id: 'svg-glow', bloom: true, method: 'svg-glow', scale: .5 },
  { id: 'capture-only', bloom: true, method: 'gpu-gaussian', scale: .5, bypass: true },
  ...['gpu-gaussian', 'gpu-dual', 'gpu-mipmap'].flatMap(method => [.5, .25].map(scale => ({ id: method + (scale === .5 ? '-half' : '-quarter'), bloom: true, method, scale }))),
];
const summary = values => {
  const sorted = [...values].sort((a, b) => a - b);
  return { medianMs: sorted[Math.floor(sorted.length * .5)] ?? 0, p95Ms: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * .95))] ?? 0, samples: sorted.length };
};
async function finishTrace(cdp) {
  const complete = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
  await cdp.send('Tracing.end'); const { stream } = await complete;
  let source = '';
  for (;;) { const chunk = await cdp.send('IO.read', { handle: stream }); source += chunk.base64Encoded ? Buffer.from(chunk.data, 'base64').toString() : chunk.data; if (chunk.eof) break; }
  await cdp.send('IO.close', { handle: stream });
  const events = JSON.parse(source).traceEvents;
  return Object.fromEntries(['Paint', 'RasterTask', 'GPUTask', 'DrawFrame', 'CompositeLayers', 'Layout', 'UpdateLayoutTree'].map(name => {
    const durations = events.filter(e => e.name === name && e.ph === 'X' && Number.isFinite(e.dur)).map(e => e.dur / 1000);
    return [name, { count: durations.length, totalTaskMs: durations.reduce((a, b) => a + b, 0), ...summary(durations) }];
  }));
}

await mkdir('.impeccable/review/bloom-performance', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' }), cases = [], errors = [], kernelCases = [];
try {
  const system = await browser.newBrowserCDPSession(), gpu = await system.send('SystemInfo.getInfo');
  const page = await browser.newPage({ viewport: { width: 1676, height: 907 }, deviceScaleFactor: 2 });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base + '/computer.html?app=playroom'); await page.waitForFunction(() => window.bufferComputer); await signIn(page);
  await page.evaluate(async () => { await bufferComputer.setSetting('motion', false); await bufferComputer.setSetting('idleEnabled', false); });
  const cdp = await page.context().newCDPSession(page); await cdp.send('Performance.enable');
  for (const workload of ['static pointer', 'animated axes', 'window drag']) {
    await page.evaluate(workload => {
      const c = bufferComputer;
      for (const win of [...c.manager.windows]) c.closeWindow(win, true);
      const win = workload === 'animated axes' ? c.openApp('effects', { effect: 'axes3d', paused: false }, { animate: false }) : c.openApp('playroom', {}, { animate: false });
      if (workload === 'animated axes') c.manager.maximize(win);
      window.benchmarkWindow = win; window.benchmarkBounds = { ...win.bounds }; c.render();
    }, workload);
    for (let round = 0; round < rounds; round++) for (const fisheye of round % 2 ? [true, false] : [false, true]) {
      for (const variant of round % 2 ? [...variants].reverse() : variants) {
        const setup = await page.evaluate(async ({ variant, fisheye, workload, steps }) => {
          const c = bufferComputer, started = performance.now();
          await c.setSetting('display', { enabled: true, led: true, ledStrength: .12, ledPitch: 5, scanlines: true, scanlineStrength: .08, scanlinePitch: 8, vignette: true, vignetteStrength: .3,
            fisheye, fisheyeStrength: .08, bloom: variant.bloom, bloomStrength: 1, bloomRadius: 8, bloomThreshold: .25, bloomMethod: variant.method, bloomScale: variant.scale });
          await c.screen.display.ready;
          const gpu = c.screen.display.gpu;
          if (variant.method.startsWith('gpu-') && !gpu) throw Error('Benchmark unexpectedly fell back: ' + c.screen.display.status);
          if (gpu) { gpu.benchmarkBypass = !!variant.bypass; gpu.profiling = false; await gpu.whenPainted(); }
          const setupMs = performance.now() - started;
          benchmarkWindow.bounds = { ...benchmarkBounds }; c.render();
          for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame);
          const stage = document.querySelector('#stage');
          let points;
          if (workload === 'window drag') {
            const r = c.ui.regions.find(r => r.dragWindow === benchmarkWindow);
            if (!r) throw Error('No title bar for drag fixture');
            points = Array.from({ length: steps + 1 }, (_, i) => c.screen.client(r.x + r.width / 2 + Math.sin(i * .19) * 8, r.y + .5 + Math.sin(i * .13) * 2));
          } else points = Array.from({ length: steps + 1 }, (_, i) => ({ x: innerWidth * .82 + Math.sin(i * .37) * innerWidth * .1, y: innerHeight * .45 + Math.sin(i * .23) * innerHeight * .2 }));
          window.benchmarkPoints = points;
          stage.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 71, pointerType: 'mouse', clientX: points[0].x, clientY: points[0].y, movementX: 1, movementY: 1 }));
          if (workload === 'window drag') stage.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 71, pointerType: 'mouse', button: 0, buttons: 1, clientX: points[0].x, clientY: points[0].y }));
          await new Promise(requestAnimationFrame);
          return { setupMs, actualMethod: c.screen.display.activeMethod, grid: [c.screen.cols, c.screen.rows], settings: c.settings.display };
        }, { variant, fisheye, workload, steps });
        const before = await cdp.send('Performance.getMetrics');
        await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline.frame,cc,gpu,viz,benchmark', transferMode: 'ReturnAsStream' });
        const measured = await page.evaluate(async ({ workload, steps }) => {
          const c = bufferComputer, stage = document.querySelector('#stage'), gpu = c.screen.display.gpu, intervals = [], handlers = [];
          const original = { frames: c.buffer.stats.frames, lines: c.buffer.stats.totalLineWrites, ...c.renderStats }, native = gpu ? { ...gpu.stats } : null;
          let previous;
          for (let i = 1; i <= steps; i++) {
            const now = await new Promise(requestAnimationFrame); if (previous !== undefined) intervals.push(now - previous); previous = now;
            const p = benchmarkPoints[i], before = benchmarkPoints[i - 1], start = performance.now();
            stage.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 71, pointerType: 'mouse', buttons: workload === 'window drag' ? 1 : 0, clientX: p.x, clientY: p.y, movementX: p.x - before.x, movementY: p.y - before.y }));
            handlers.push(performance.now() - start);
          }
          if (workload === 'window drag') { const p = benchmarkPoints.at(-1); stage.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 71, pointerType: 'mouse', button: 0, clientX: p.x, clientY: p.y })); }
          await new Promise(requestAnimationFrame);
          const delta = keys => Object.fromEntries(keys.map(key => [key, gpu.stats[key] - native[key]]));
          return { intervals, handlers, appFrames: c.buffer.stats.frames - original.frames, changedLines: c.buffer.stats.totalLineWrites - original.lines,
            fullCompositions: c.renderStats.fullFrames - original.fullFrames, pointerPatches: c.renderStats.pointerFrames - original.pointerFrames,
            native: gpu ? delta(['frames', 'captures', 'captureCpuMs', 'submitCpuMs', 'passes', 'rebuilds']) : null };
        }, { workload, steps });
        const trace = await finishTrace(cdp), after = await cdp.send('Performance.getMetrics');
        const metric = (data, name) => data.metrics.find(item => item.name === name)?.value ?? 0;
        const metrics = Object.fromEntries(['TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration', 'LayoutCount', 'RecalcStyleCount'].map(name => [name, metric(after, name) - metric(before, name)]));
        const item = { workload, round, fisheye, variant: variant.id, steps, ...setup, ...measured, raf: summary(measured.intervals), handler: summary(measured.handlers), over25Ms: measured.intervals.filter(v => v > 25).length, metrics, trace };
        cases.push(item);
        console.log(JSON.stringify({ workload, round, fisheye, variant: variant.id, taskMsPerStep: metrics.TaskDuration * 1000 / steps, rasterMsPerStep: trace.RasterTask.totalTaskMs / steps, rafP95: item.raf.p95Ms, frames: item.appFrames, captures: item.native?.captures }));
      }
    }
  }

  // No CDP trace or interaction measurement runs concurrently with these GPU
  // queries. They exclude native capture and the browser's final compositing.
  for (const fisheye of [false, true]) for (const variant of variants.filter(v => v.method.startsWith('gpu-'))) {
    const result = await page.evaluate(async ({ variant, fisheye }) => {
      const c = bufferComputer; for (const w of [...c.manager.windows]) c.closeWindow(w, true); c.openApp('playroom', {}, { animate: false });
      await c.setSetting('display', { bloom: true, bloomMethod: variant.method, bloomScale: variant.scale, fisheye }); await c.screen.display.ready;
      const gpu = c.screen.display.gpu; if (!gpu) throw Error('GPU timestamp fixture fell back');
      gpu.benchmarkBypass = !!variant.bypass; gpu.stats.gpuMs = []; gpu.profiling = true;
      for (let i = 0; i < 20; i++) await gpu.whenPainted();
      await gpu.device.queue.onSubmittedWorkDone(); await Promise.all(gpu.profileSlots.map(slot => slot.pending)); gpu.profiling = false;
      return { supported: gpu.device.features.has('timestamp-query'), samples: gpu.stats.gpuMs.slice(4), passes: gpu.stats.passes, adapter: await navigator.gpu.requestAdapter().then(a => ({ vendor: a.info.vendor, architecture: a.info.architecture, device: a.info.device, description: a.info.description })) };
    }, { variant, fisheye });
    kernelCases.push({ fisheye, variant: variant.id, ...result, gpu: summary(result.samples) });
  }
  const result = {
    date: new Date().toISOString(), hardware: execFileSync('/usr/sbin/sysctl', ['-n', 'machdep.cpu.brand_string'], { encoding: 'utf8' }).trim(), browser: browser.version(),
    viewport: [1676, 907], dpr: 2, framebuffer: [3352, 1814], gpu: { devices: gpu.gpu.devices, featureStatus: gpu.gpu.featureStatus },
    methodology: `Installed headless Chrome, one production page. Three workloads, lens off/on, ten variants, ${rounds} rounds with reversed order. Each case has 12 warmup rAF steps and ${steps} measured pointer updates. No concurrent checks or captures. Reference Bloom strength 1, physical sigma 8, threshold .25; SVG soft glow intentionally has no threshold. Native GPU glow at half/quarter size, sharp base full size. Capture-only is a diagnostic native HTML capture + full-size warp/presentation without glow. CDP main-thread duration and summed Paint/RasterTask/GPUTask durations include surrounding browser work; parallel task totals are workload, not latency or hardware GPU time. rAF intervals report callback scheduling, not display FPS or input-to-photon latency. Separate GPU timestamps include warp/filter/composite passes, exclude HTML capture and browser compositing, and discard the first four samples.`,
    cases, kernelCases, errors,
  };
  await writeFile(output, JSON.stringify(result, null, 2));
  console.log('Saved ' + output);
  if (errors.length) throw Error(errors.join('\n'));
} catch (error) {
  await writeFile(output.replace(/\.json$/, '.partial.json'), JSON.stringify({ cases, kernelCases, errors, failure: error.stack }, null, 2));
  throw error;
} finally { await browser.close(); }
