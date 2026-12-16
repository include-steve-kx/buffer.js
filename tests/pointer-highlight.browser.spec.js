import { test, expect } from '@playwright/test';
import { signIn } from './computer-session.js';

async function ready(page) {
  await page.goto('/computer.html'); await page.waitForFunction(() => window.bufferComputer); await signIn(page);
  await page.evaluate(async () => { const c = bufferComputer; await c.setSetting('motion', false); await c.setSetting('idleEnabled', false); for (const win of [...c.manager.windows]) if (win.app !== 'playroom') c.closeWindow(win, true); if(!c.manager.windows.some(w=>w.app==='playroom'))c.openApp('playroom',{}, {animate:false}); c.render(); });
}
async function move(page, x, y) {
  const target = await page.evaluate(({ x, y }) => { const c = bufferComputer; return { ...c.screen.client(x + .5, y + .5), frames: c.buffer.stats.frames }; }, { x, y });
  await page.mouse.move(target.x, target.y);
  await page.waitForFunction(({ frames, x, y }) => { const c = bufferComputer; return c.pointer?.x === x && c.pointer?.y === y && c.buffer.stats.frames > frames; }, { frames: target.frames, x, y });
}
async function matchesComposition(page) {
  return page.evaluate(() => {
    const c = bufferComputer, image = () => JSON.stringify(c.buffer.b.slice(1).map(line => line.map(cell => [cell.c, cell.color, cell.backgroundColor])));
    const patched = image(); c.render(); return patched === image();
  });
}
test.beforeEach(({ page }) => { page.errors = []; page.on('pageerror', error => page.errors.push(error.message)); });
test.afterEach(({ page }) => expect(page.errors).toEqual([]));

test('passive pointer patches match full composition with Bloom and fisheye, without rebuilding filters', async ({ page }) => {
  await ready(page);
  for (const fisheye of [false, true]) {
    await page.evaluate(async fisheye => { const c = bufferComputer; await c.setSetting('display', { bloom: true, bloomStrength: 1, bloomRadius: 8, bloomThreshold: .25, fisheye }); await c.screen.display.ready; c.render(); }, fisheye);
    const before = await page.evaluate(() => ({ pointer: bufferComputer.renderStats.pointerFrames, map: bufferComputer.screen.display.builds, filter: bufferComputer.screen.display.filterBuilds, x: bufferComputer.screen.cols - 8 }));
    await move(page, before.x, 8); await move(page, before.x - 4, 12);
    expect(await matchesComposition(page)).toBe(true);
    expect(await page.evaluate(() => bufferComputer.renderStats.pointerFrames)).toBeGreaterThan(before.pointer);
    expect(await page.evaluate(() => [bufferComputer.screen.display.builds, bufferComputer.screen.display.filterBuilds])).toEqual([before.map, before.filter]);
  }
});

test('menus and interactive canvases retain full redraws and cursor states', async ({ page }) => {
  await ready(page);
  const button = await page.evaluate(() => { const c = bufferComputer, r = c.ui.regions.find(r => r.id === 'bar-View'); return { x: Math.floor(r.x + 1), y: 0, full: c.renderStats.fullFrames }; });
  await move(page, button.x, button.y);
  expect(await page.evaluate(() => bufferComputer.renderStats.fullFrames)).toBeGreaterThan(button.full);
  expect(await page.evaluate(() => bufferComputer.cursor.state)).toBe('link');
  await page.mouse.down(); await page.mouse.up();
  await page.waitForFunction(() => bufferComputer.menus.opened);
  await page.keyboard.press('Escape');
  const canvas = await page.evaluate(() => {
    const c = bufferComputer; const win = c.openApp('draw', {}, { animate: false }); c.manager.maximize(win); c.render();
    const r = c.ui.regions.find(r => r.drawing === win); return { x: Math.floor(r.x + r.width / 2), y: Math.floor(r.y + r.height / 2), full: c.renderStats.fullFrames };
  });
  await move(page, canvas.x, canvas.y); await move(page, canvas.x + 1, canvas.y + 1);
  expect(await page.evaluate(() => bufferComputer.renderStats.fullFrames)).toBeGreaterThan(canvas.full);
  expect(await matchesComposition(page)).toBe(true);
});

test('theme and grid changes invalidate cached pointer colors and keep picking synchronized', async ({ page }) => {
  await ready(page); const x = await page.evaluate(() => bufferComputer.screen.cols - 10); await move(page, x, 8);
  await page.evaluate(async () => { const c = bufferComputer; await c.setSetting('theme', 'amber'); await c.setSetting('characterSize', 18); await c.screen.display.ready; c.render(); });
  const nextX = await page.evaluate(() => bufferComputer.screen.cols - 10); await move(page, nextX, 9); await move(page, nextX - 3, 11);
  expect(await matchesComposition(page)).toBe(true);
  expect(await page.evaluate(() => bufferComputer.buffer.get(bufferComputer.pointer.x, bufferComputer.pointer.y).backgroundColor)).toBe('#fff1ca');
});
