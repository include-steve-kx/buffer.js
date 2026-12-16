import { test, expect } from '@playwright/test';
import { signIn } from './computer-session.js';

async function arrive(page, signedIn = false, route = '/computer.html') {
  await page.goto(route); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop);
  await page.evaluate(async () => { const c = window.bufferComputer; if (c) { await c.setSetting('motion', false); await c.setSetting('idleEnabled', false); } else bufferDesktop.state.paused = true; });
  if (signedIn) await signIn(page);
  if (route !== '/') await page.waitForFunction(() => ['ready', 'signed-in'].includes(bufferComputer.login.state));
}
async function click(page, id) {
  const point = await page.evaluate(async id => {
    const c = window.bufferComputer ?? window.bufferDesktop; await c.screen.display.ready; c.render(); await new Promise(requestAnimationFrame);
    const region = c.ui.regions.find(region => region.id === id); if (!region) throw Error('Missing ' + id);
    return c.screen.client(region.x + region.width / 2, region.y + .5);
  }, id);
  await page.mouse.move(point.x, point.y);
  await page.waitForFunction(id => { const c = window.bufferComputer ?? window.bufferDesktop; return c.ui.hit(c.pointer?.x, c.pointer?.y)?.id === id; }, id);
  await page.mouse.down(); await page.mouse.up(); await page.evaluate(() => new Promise(requestAnimationFrame));
}
async function choose(page, text) {
  const id = await page.evaluate(text => (window.bufferComputer ?? window.bufferDesktop).ui.controls().find(region => region.id.startsWith('menu-') && region.label.trim().replace(/^\* /, '') === text)?.id, text);
  await click(page, id);
}
test.beforeEach(({ page }) => { page.errors = []; page.on('pageerror', error => page.errors.push(error.message)); });
test.afterEach(({ page }) => expect(page.errors).toEqual([]));

test('Text shuffle is selectable in Effects and playground, pauses and previews as a full-screen screensaver', async ({ page }) => {
  await arrive(page, true);
  const id = await page.evaluate(() => { const c = bufferComputer, win = c.openApp('effects', {}, { animate: false }); c.render(); return win.id; });
  await click(page, id + '-effect'); await choose(page, 'Text shuffle');
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(win => win.id === id).data.effect, id)).toBe('text-shuffle');
  await click(page, id + '-pause');
  const snapshot = () => page.evaluate(id => { const c = bufferComputer; c.render(); return c.manager.windows.find(win => win.id === id).surface.text(); }, id);
  const paused = await snapshot(); await page.waitForTimeout(90); expect(await snapshot()).toBe(paused);
  await click(page, id + '-screensaver');
  await page.waitForFunction(() => bufferComputer.idleState === 'saver' && bufferComputer.screensaverEffect === 'text-shuffle');
  await page.screenshot({ path: '.impeccable/review/shuffle-effect.png' });
  await arrive(page, false, '/'); await click(page, 'effect-choice'); await choose(page, 'Text shuffle');
  expect(await page.evaluate(() => bufferDesktop.state.effect)).toBe('text-shuffle');
  await page.evaluate(() => localStorage.setItem('buffer-js-desktop-v4', JSON.stringify(bufferDesktop.project())));
  await page.reload(); await page.waitForFunction(() => window.bufferDesktop);
  expect(await page.evaluate(() => bufferDesktop.state.effect)).toBe('text-shuffle');
});

test('Escape and the narrow login back arrow return to the same screensaver without exposing desktop controls', async ({ page }) => {
  await arrive(page);
  const before = await page.evaluate(() => ({ effect: bufferComputer.screensaverEffect, windows: bufferComputer.manager.windows.length }));
  await page.keyboard.down('Escape'); await page.waitForFunction(() => bufferComputer.login.state === 'screensaver' && bufferComputer.idleState === 'saver');
  await page.keyboard.down('Escape');
  expect(await page.evaluate(() => bufferComputer.idleState)).toBe('saver'); await page.keyboard.up('Escape');
  expect(await page.evaluate(() => bufferComputer.ui.controls().length)).toBe(0);
  await page.keyboard.press('Enter'); await page.waitForFunction(() => bufferComputer.login.state === 'ready');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(async () => { await bufferComputer.setSetting('characterSize', 24); await bufferComputer.screen.display.ready; bufferComputer.render(); });
  await page.screenshot({ path: '.impeccable/review/login-back-arrow.png' });
  await click(page, 'login-back'); await page.waitForFunction(() => bufferComputer.login.state === 'screensaver');
  expect(await page.evaluate(() => ({ effect: bufferComputer.screensaverEffect, windows: bufferComputer.manager.windows.length }))).toEqual(before);
  expect(await page.evaluate(() => ({ controls: bufferComputer.ui.controls().length, password: bufferComputer.login.password, idle: bufferComputer.idleState }))).toEqual({ controls: 0, password: '', idle: 'saver' });
});

test('return during verification rejects a late success and preserves unfinished editor selection across the next login', async ({ page }) => {
  await arrive(page, true);
  const id = await page.evaluate(() => { const c = bufferComputer, win = c.openApp('code', { text: 'alpha bravo charlie', dirty: true }, { animate: false }); c.render(); return win.id; });
  await click(page, id + '-source'); await page.locator('textarea').evaluate(el => { el.setSelectionRange(6, 11); el.dispatchEvent(new Event('select')); });
  await page.evaluate(() => { const c = bufferComputer; c.startSaver('text-shuffle'); c.render(); });
  await page.keyboard.press('Enter'); await page.waitForFunction(() => bufferComputer.login.state === 'ready');
  await page.evaluate(() => { const c = bufferComputer; window.realVerify = c.account.verify.bind(c.account); c.account.verify = () => new Promise(resolve => { window.finishVerify = resolve; }); });
  await page.keyboard.press('Enter'); await page.waitForFunction(() => bufferComputer.login.state === 'checking');
  expect(await page.evaluate(() => bufferComputer.ui.controls().map(region => region.id))).toEqual(['login-back']);
  await click(page, 'login-back'); await page.waitForFunction(() => bufferComputer.login.state === 'screensaver');
  await page.evaluate(() => { finishVerify(true); bufferComputer.account.verify = realVerify; });
  await page.evaluate(() => new Promise(requestAnimationFrame));
  expect(await page.evaluate(() => [bufferComputer.login.state, bufferComputer.idleState])).toEqual(['screensaver', 'saver']);
  await page.keyboard.press('Enter'); await page.waitForFunction(() => bufferComputer.login.state === 'ready'); await signIn(page);
  expect(await page.locator('textarea').evaluate(el => [document.activeElement === el, el.selectionStart, el.selectionEnd])).toEqual([true, 6, 11]);
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(win => win.id === id).data.text, id)).toBe('alpha bravo charlie');
});
