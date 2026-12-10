import { test, expect } from '@playwright/test';
import { signIn } from './computer-session.js';
import { preferencesRevision } from '../src/preferences.js';
import { computerSessionKey, previousComputerSessionKey, previousPlayroomSessionKey } from '../computer/session.js';

async function ready(page, route = '/computer.html') {
  await page.goto(route); await page.waitForFunction(() => window.bufferComputer);
  await page.evaluate(async () => { await bufferComputer.setSetting('motion', false); await bufferComputer.setSetting('idleEnabled', false); });
  await signIn(page);
}
test.beforeEach(({ page }) => { page.errors = []; page.on('pageerror', error => page.errors.push(error.message)); });
test.afterEach(({ page }) => expect(page.errors).toEqual([]));

test('one Computer page keeps Playroom and its bonus apps accessible inside the desktop', async ({ page }) => {
  await ready(page);
  expect(new URL(page.url()).pathname).toBe('/computer.html');
  expect(await page.title()).toBe('Computer');
  expect(await page.locator('#stage').count()).toBe(1);
  const point = await page.evaluate(async () => {
    const c = bufferComputer; await c.screen.display.ready; c.render();
    const region = c.ui.regions.find(region => region.id === 'desktop-playroom');
    return c.screen.client(region.x + region.width / 2, region.y + region.height / 2);
  });
  await page.mouse.move(point.x, point.y);
  await page.waitForFunction(() => { const c = bufferComputer; return c.ui.hit(c.pointer?.x, c.pointer?.y)?.id === 'desktop-playroom'; });
  await page.mouse.click(point.x, point.y);
  await expect.poll(() => page.evaluate(() => bufferComputer.manager.active?.app)).toBe('playroom');
  await expect.poll(() => page.evaluate(() => bufferComputer.buffer.text())).toContain('27 pieces');
  expect(await page.evaluate(() => bufferComputer.applications.filter(app => app.launcher !== false).length)).toBe(38);
  for (const app of ['pads', 'tape', 'prompt-sketch']) {
    expect(await page.evaluate(app => bufferComputer.applications.some(entry => entry.id === app), app)).toBe(true);
  }
  await page.screenshot({ path: '.impeccable/review/unified-computer.png' });
});

test('both old sessions migrate once, retaining drafts, appearance, shared files and untouched backups', async ({ page }) => {
  const entry = (text, theme) => ({ version: 1, preferencesRevision, settings: { theme }, windows: [{ app: 'notebook', title: 'Unsaved note', bounds: { x: 5, y: 4, width: 60, height: 22 }, data: { path: '/Projects/note.txt', text, dirty: true } }] });
  const computer = JSON.stringify(entry('computer draft', 'amber')), playroom = JSON.stringify(entry('playroom draft', 'phosphor'));
  await page.addInitScript(({ computer, playroom, computerKey, playroomKey }) => {
    localStorage.setItem(computerKey, computer); localStorage.setItem(playroomKey, playroom);
  }, { computer, playroom, computerKey: previousComputerSessionKey, playroomKey: previousPlayroomSessionKey });
  await ready(page);
  const snapshot = () => page.evaluate(({ key, computerKey, playroomKey }) => {
    const c = bufferComputer; c.saveSession();
    return { drafts: c.manager.windows.filter(win => win.app === 'notebook').map(win => win.data.text), theme: c.settings.theme,
      saved: JSON.parse(localStorage.getItem(key)).windows.map(win => win.data.text), computer: localStorage.getItem(computerKey), playroom: localStorage.getItem(playroomKey) };
  }, { key: computerSessionKey, computerKey: previousComputerSessionKey, playroomKey: previousPlayroomSessionKey });
  expect(await snapshot()).toMatchObject({ drafts: ['computer draft', 'playroom draft'], theme: 'amber', computer, playroom });
  await page.evaluate(async () => { const c = bufferComputer; await c.fs.write('/Projects/merged-note.txt', 'shared file'); await c.setSetting('theme', 'paper'); c.saveSession(); });
  await ready(page);
  expect(await snapshot()).toMatchObject({ drafts: ['computer draft', 'playroom draft'], theme: 'paper', computer, playroom });
  expect(await page.evaluate(() => bufferComputer.fs.read('/Projects/merged-note.txt'))).toBe('shared file');
});

test('legacy entry resolves to Computer, retains its first-session preferences and does not launch Playroom', async ({ page }) => {
  await page.addInitScript(({ key, revision }) => localStorage.setItem(key, JSON.stringify({ version: 1, preferencesRevision: revision, settings: { theme: 'phosphor' }, windows: [] })), { key: previousPlayroomSessionKey, revision: preferencesRevision });
  await ready(page, '/playroom.html?from=bookmark#saved');
  const url = new URL(page.url());
  expect(url.pathname).toBe('/computer.html'); expect(url.searchParams.get('from')).toBe('bookmark');
  expect(url.searchParams.has('app')).toBe(false); expect(url.hash).toBe('#saved');
  expect(await page.evaluate(() => bufferComputer.manager.windows.some(w=>w.app==='playroom'))).toBe(false);
  expect(await page.evaluate(() => bufferComputer.settings.theme)).toBe('phosphor');
  await ready(page, '/computer.html?app=playroom');
  expect(new URL(page.url()).searchParams.has('app')).toBe(false);
  expect(await page.evaluate(() => bufferComputer.manager.windows.filter(win => win.app === 'playroom').length)).toBe(0);
  const response = await page.request.get('/playroom.html?from=test', { maxRedirects: 0 });
  expect(response.status()).toBe(302); expect(response.headers().location).toBe('/computer.html?from=test');
});
