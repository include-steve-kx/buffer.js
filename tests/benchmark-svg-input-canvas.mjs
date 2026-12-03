import { chromium } from '@playwright/test';
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { signIn } from './computer-session.js';

// Run alone against an already-built production preview. Interaction traces
// include the browser's HTML, SVG and overlay compositing work. The cell modes
// never capture HTML. Bitmap publication delay is recorded separately from callback cadence.
const base = process.env.SVG_INPUT_PERF_URL ?? 'http://127.0.0.1:5183';
const output = process.env.SVG_INPUT_CANVAS_OUTPUT ?? 'docs/svg-input-canvas-probe.json';
const steps = Number(process.env.SVG_INPUT_PERF_STEPS ?? 40);
const rounds = Number(2);
const variants = [{id:'default-canvas',method:'svg-bitmap',bloom:true,scale:.5,cpu:false},{id:'cpu-canvas',method:'svg-bitmap',bloom:true,scale:.5,cpu:true}];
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

await mkdir('.impeccable/review/svg-input-bloom-performance', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' }), cases = [], errors = [];
try {
  const system = await browser.newBrowserCDPSession(), gpu = await system.send('SystemInfo.getInfo');
  const page = await browser.newPage({ viewport: { width: 1676, height: 907 }, deviceScaleFactor: 2 });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base + '/computer.html?app=playroom'); await page.waitForFunction(() => window.bufferComputer); await signIn(page);
  await page.evaluate(async () => { await bufferComputer.setSetting('motion', false); await bufferComputer.setSetting('idleEnabled', false); });
  const cdp = await page.context().newCDPSession(page); await cdp.send('Performance.enable');
  // Let startup notices expire before measuring passive pointer patches.
  await page.waitForTimeout(5200);
  for (const workload of ['static pointer', 'window drag']) {
    await page.evaluate(workload => {
      const c = bufferComputer;
      for (const win of [...c.manager.windows]) c.closeWindow(win, true);
      const win = workload === 'animated axes' ? c.openApp('effects', { effect: 'axes3d', paused: false }, { animate: false }) : c.openApp('playroom', {}, { animate: false });
      if (workload === 'animated axes') c.manager.maximize(win);
      window.benchmarkWindow = win; window.benchmarkBounds = { ...win.bounds }; c.render();
    }, workload);
    for (let round = 0; round < rounds; round++) for (const fisheye of [true]) {
      for (const variant of round % 2 ? [...variants].reverse() : variants) {
        const setup = await page.evaluate(async ({ variant, fisheye, workload, steps }) => {
          const c = bufferComputer, started = performance.now();await c.setSetting('display',{bloom:false});window.originalGetContext??=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,options){return originalGetContext.call(this,type,type==='2d'?{...options,willReadFrequently:variant.cpu}:options);};
          await c.setSetting('display', { enabled: true, led: true, ledStrength: .12, ledPitch: 5, scanlines: true, scanlineStrength: .08, scanlinePitch: 8, vignette: true, vignetteStrength: .3,
            fisheye, fisheyeStrength: .08, bloom: variant.bloom, bloomStrength: 1, bloomRadius: 8, bloomThreshold: .25, bloomMethod: variant.method, bloomScale: variant.scale });
          await c.screen.display.ready;
          if (variant.bloom && c.screen.display.activeMethod !== variant.method) throw Error('Unexpected Bloom fallback: ' + c.screen.display.status);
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
          const c = bufferComputer, stage = document.querySelector('#stage'), cell = c.screen.display.cellBloom, input = c.screen.display.svgInput, intervals = [], handlers = [], started = performance.now();
          const original = { frames: c.buffer.stats.frames, lines: c.buffer.stats.totalLineWrites, ...c.renderStats }, cellBefore = cell ? { ...cell.stats } : null, inputBefore = input ? { ...input.stats } : null;
          let previous;
          for (let i = 1; i <= steps; i++) {
            const now = await new Promise(requestAnimationFrame); if (previous !== undefined) intervals.push(now - previous); previous = now;
            const p = benchmarkPoints[i], before = benchmarkPoints[i - 1], start = performance.now();
            stage.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 71, pointerType: 'mouse', buttons: workload === 'window drag' ? 1 : 0, clientX: p.x, clientY: p.y, movementX: p.x - before.x, movementY: p.y - before.y }));
            handlers.push(performance.now() - start);
          }
          if (workload === 'window drag') { const p = benchmarkPoints.at(-1); stage.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 71, pointerType: 'mouse', button: 0, clientX: p.x, clientY: p.y })); }
          await new Promise(requestAnimationFrame);
          const drainStart=performance.now();if(input)await input.whenReady();const drainMs=performance.now()-drainStart;
          const inputDelta=input?Object.fromEntries(['updates','frames','changedCells','inspectedCells','glyphRasterizations','modelCpuMs','encodeCpuMs','encodeWallMs','publishCpuMs','bridgeLatencyMs','encodedBytes','pathWrites','coalescedFrames','screenPixelReads','targetBuilds'].map(k=>[k,input.stats[k]-inputBefore[k]])):null;
          const delta = keys => Object.fromEntries(keys.map(key => [key, cell.stats[key] - cellBefore[key]]));
          return { intervals, handlers, appFrames: c.buffer.stats.frames - original.frames, changedLines: c.buffer.stats.totalLineWrites - original.lines,
            fullCompositions: c.renderStats.fullFrames - original.fullFrames, pointerPatches: c.renderStats.pointerFrames - original.pointerFrames,
            drainMs, input:inputDelta, publicationMs:input?.publications.filter(p=>p.at>=started).map(p=>p.ms)??[],
            cell: cell ? delta(['frames','changedCells','inspectedCells','uploadedBytes','uploads','glyphRasterizations','modelCpuMs','submitCpuMs','targetBuilds','screenPixelReads']) : null };
        }, { workload, steps });
        const trace = await finishTrace(cdp), after = await cdp.send('Performance.getMetrics');
        const metric = (data, name) => data.metrics.find(item => item.name === name)?.value ?? 0;
        const metrics = Object.fromEntries(['TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration', 'LayoutCount', 'RecalcStyleCount'].map(name => [name, metric(after, name) - metric(before, name)]));
        const item = { workload, round, fisheye, variant: variant.id, steps, ...setup, ...measured, raf: summary(measured.intervals), handler: summary(measured.handlers), over25Ms: measured.intervals.filter(v => v > 25).length, metrics, trace };
        cases.push(item);
        console.log(JSON.stringify({ workload, round, fisheye, variant: variant.id, taskMsPerStep: metrics.TaskDuration * 1000 / steps, rasterMsPerStep: trace.RasterTask.totalTaskMs / steps, rafP95: item.raf.p95Ms, frames: item.appFrames, cellFrames: item.cell?.frames, modelCpuMs: item.cell?.modelCpuMs??item.input?.modelCpuMs, inputFrames:item.input?.frames, publicationP95:summary(item.publicationMs).p95Ms }));
      }
    }
  }

  const result = {
    sourceBase: 'f30cc24', productionAssets: await Promise.all((await readdir('dist/assets')).filter(name => /\.(js|css)$/.test(name)).map(async name => ({ name, sha256: createHash('sha256').update(await readFile('dist/assets/' + name)).digest('hex') }))),
    date: new Date().toISOString(), hardware: execFileSync('/usr/sbin/sysctl', ['-n', 'machdep.cpu.brand_string'], { encoding: 'utf8' }).trim(), browser: browser.version(),
    viewport: [1676, 907], dpr: 2, framebuffer: [3352, 1814], gpu: { devices: gpu.gpu.devices, featureStatus: gpu.gpu.featureStatus },
    methodology: `Focused canvas-backing probe on the initial SVG-input production bundle. M1 Max, Chrome, 1676x907 CSS at DPR2. Static Playroom pointer and window dragging, lens on, default Bloom/masks. Default versus willReadFrequently:true canvas requests; two reversed-order rounds, 12 warmup callbacks, 40 timed updates. No concurrent checks or captures. The script now explicitly overrides the 2D hint both ways so it can reproduce the comparison after the application adopts the hint. This may also affect cold glyph/color analysis; caches are warmed before timing. Publication ends at href update, not displayed pixels. Initial-build assets recorded below.`,
    cases, errors,
  };
  await writeFile(output, JSON.stringify(result, null, 2));
  console.log('Saved ' + output);
  if (errors.length) throw Error(errors.join('\n'));
} catch (error) {
  await writeFile(output.replace(/\.json$/, '.partial.json'), JSON.stringify({ cases, errors, failure: error.stack }, null, 2));
  throw error;
} finally { await browser.close(); }
