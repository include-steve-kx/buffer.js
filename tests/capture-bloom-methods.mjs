import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { signIn } from './computer-session.js';

// Run separately from the benchmark: screenshot encoding must not contaminate
// its timing. One frozen HTML scene, five methods, unchanged effect settings.
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1001, height: 777 }, deviceScaleFactor: 2 });
  await page.goto((process.env.BLOOM_PERF_URL ?? 'http://127.0.0.1:5183') + '/computer.html');
  await page.waitForFunction(() => window.bufferComputer); await signIn(page);
  await page.evaluate(async () => {
    const c = bufferComputer; await c.setSetting('idleEnabled', false); await c.setSetting('motion', false);
    for (const win of [...c.manager.windows]) c.closeWindow(win, true);
    const win = c.openApp('effects', { effect: 'axes3d', paused: true, frozen: 3.2 }, { animate: false }); c.manager.maximize(win); c.render();
  });
  await mkdir('docs/images/bloom-methods', { recursive: true });
  for (const method of ['svg', 'svg-glow', 'gpu-gaussian', 'gpu-dual', 'gpu-mipmap']) {
    await page.evaluate(async method => {
      const c = bufferComputer; await c.setSetting('display', { bloom: true, bloomMethod: method, bloomScale: .25, bloomStrength: 1, bloomRadius: 8, bloomThreshold: .25, fisheye: true, fisheyeStrength: .08 });
      await c.screen.display.ready; c.render(); await c.screen.display.gpu?.whenPainted();
      if (c.screen.display.activeMethod !== method) throw Error('Screenshot method fell back: ' + c.screen.display.status);
      await new Promise(requestAnimationFrame);
    }, method);
    await page.screenshot({ path: `docs/images/bloom-methods/${method}.png` });
  }
  async function click(label, id) {
    const p = await page.evaluate(({ label, id }) => {
      const c = bufferComputer; c.render(); const r = c.ui.controls().find(r => id ? r.id === id : r.id.startsWith('menu-') && r.label.trim().replace(/^\*\s*/, '') === label);
      if (!r) throw Error('Missing menu ' + (id ?? label)); return c.screen.client(r.x + Math.min(2, r.width / 2), r.y + .5);
    }, { label, id });
    await page.mouse.move(p.x, p.y); await page.evaluate(() => new Promise(requestAnimationFrame)); await page.mouse.click(p.x, p.y); await page.evaluate(() => new Promise(requestAnimationFrame));
  }
  await click(null, 'bar-View'); await click('Display effects'); await click('Bloom'); await click('Method');
  await page.screenshot({ path: 'docs/images/bloom-methods/menu.png' });
} finally { await browser.close(); }
