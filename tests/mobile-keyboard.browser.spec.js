import { test, expect } from '@playwright/test';
import { signIn } from './computer-session.js';
import { computerSessionKey } from '../computer/session.js';
import { preferencesRevision, idleDefaultsRevision } from '../src/preferences.js';

test.use({ viewport: { width: 430, height: 844 }, hasTouch: true, isMobile: true });
test.beforeEach(({ page }) => { page.errors = []; page.on('pageerror', error => page.errors.push(error.message)); });
test.afterEach(({ page }) => expect(page.errors).toEqual([]));
async function start(page, app = 'notebook') {
  await page.goto('/computer.html?app=' + app); await page.waitForFunction(() => window.bufferComputer);
  await page.evaluate(async () => { const c = bufferComputer; await c.setSetting('motion', false); await c.setSetting('idleEnabled', false); await c.setSetting('display', { enabled: false }); });
  await signIn(page);
}
async function tap(page, selector) {
  const point = await page.evaluate(selector => {
    const c = bufferComputer; c.render(); const r = c.ui.regions.find(r => selector.key ? r.keyboardKey === selector.key : selector.id ? r.id === selector.id : r.input && r.win?.app === selector.app);
    if (!r) throw Error('Missing touch target ' + JSON.stringify(selector));
    return c.screen.client(r.x + r.width / 2, r.y + Math.min(.5, r.height / 2));
  }, selector);
  await page.touchscreen.tap(point.x, point.y);
  await page.evaluate(() => bufferComputer.render());
}
async function key(page, value) { await tap(page, { key: value }); }
async function value(page) { return page.evaluate(() => document.activeElement.value); }
test('mobile Chat types with grid keys, sends once and leaves its input above the keyboard', async ({ page }) => {
  await start(page, 'chat'); await page.waitForFunction(() => bufferComputer.chat.state === 'online');
  const before = await page.evaluate(() => ({ cols: bufferComputer.screen.cols, rows: bufferComputer.screen.rows }));
  await tap(page, { app: 'chat', id: await page.evaluate(() => bufferComputer.ui.regions.find(r => r.chatComposer).id) });
  expect(await page.evaluate(() => ({ open: bufferComputer.keyboard.open, readonly: document.activeElement.readOnly, mode: document.activeElement.inputMode }))).toEqual({ open: true, readonly: true, mode: 'none' });
  await key(page, 'Shift'); await key(page, 'H'); await key(page, 'i'); await key(page, ' '); await key(page, 'Page'); await key(page, '4'); await key(page, '2'); await key(page, '?');
  expect(await value(page)).toBe('Hi 42?');
  expect(await page.evaluate(() => { const c = bufferComputer, r = c.ui.regions.find(r => r.chatComposer); return r.y + r.height <= c.keyboard.rect.y; })).toBe(true);
  await key(page, 'Enter'); await page.waitForFunction(() => bufferComputer.chat.messages.some(m => m.body === 'Hi 42?' && m.clientId === bufferComputer.chat.clientId));
  await expect(page.locator('textarea.terminal-input')).toHaveValue('');
  expect(await page.evaluate(() => bufferComputer.chat.messages.filter(m => m.body === 'Hi 42?' && m.clientId === bufferComputer.chat.clientId).length)).toBe(1);
  expect(await page.evaluate(() => ({ cols: bufferComputer.screen.cols, rows: bufferComputer.screen.rows }))).toEqual(before);
  await expect(page.locator('#stage canvas.terminal-webgl')).toHaveCount(1);
});
test('Notebook selection, symbols, multiline entry, paste and Terminal submission share the keyboard', async ({ page }) => {
  await start(page); await tap(page, { app: 'notebook' });
  for (const c of 'abc') await key(page, c);
  await key(page, 'ArrowLeft'); await key(page, 'Backspace'); expect(await value(page)).toBe('ac');
  await key(page, 'Shift'); await key(page, 'Enter'); await key(page, 'x'); expect(await value(page)).toBe('a\nxc');
  await key(page, 'Page'); await key(page, 'More'); await key(page, '['); await key(page, ']'); expect(await value(page)).toBe('a\nx[]c');
  await page.keyboard.press('Control+a');
  await page.evaluate(() => {
    const data = new DataTransfer(); data.setData('text/plain', 'pasted\ntext');
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  expect(await value(page)).toBe('pasted\ntext');
  await key(page, 'Hide'); expect(await page.evaluate(() => bufferComputer.keyboard.open)).toBe(false);
  await page.evaluate(() => { bufferComputer.openApp('terminal', {}, { animate: false }); bufferComputer.render(); });
  await tap(page, { app: 'terminal' });
  // Page selection is retained between fields, as on a normal on-screen keyboard.
  if (await page.evaluate(() => bufferComputer.keyboard.page !== 'letters')) await key(page, 'Page');
  for (const c of 'pwd') await key(page, c); await key(page, 'Enter');
  await page.waitForFunction(() => bufferComputer.manager.active.data.shell.output.some(line => String(line).includes('/Home')));
});
test('password grid entry stays masked, supports reveal and signs in without native input', async ({ page }) => {
  await start(page);
  await page.evaluate(async () => { const c = bufferComputer; await c.account.change({ username: 'admin', password: 'pass', replacePassword: true, currentPassword: '' }); c.login.open(performance.now()); c.render(); });
  await page.waitForFunction(() => bufferComputer.login.state === 'ready');
  await tap(page, { id: 'login-user' }); await page.waitForFunction(() => bufferComputer.keyboard.open);
  for (const c of 'pass') await key(page, c);
  expect(await page.evaluate(() => ({ password: bufferComputer.login.password, masked: document.activeElement.type === 'password', readonly: document.activeElement.readOnly, containsPlaintext: bufferComputer.buffer.text().includes('pass') }))).toEqual({ password: 'pass', masked: true, readonly: true, containsPlaintext: false });
  await key(page, 'Reveal'); expect(await page.evaluate(() => bufferComputer.login.showPassword)).toBe(true);
  await key(page, 'Reveal'); expect(await page.evaluate(() => document.activeElement.type)).toBe('password');
  await key(page, 'Enter'); await page.waitForFunction(() => bufferComputer.login.state === 'signed-in');
  expect(await page.evaluate(() => ({ open: bufferComputer.keyboard.open, cached: bufferComputer.keyboard.metrics }))).toEqual({ open: false, cached: null });
});
test('Save dialog fields use the same keyboard without dismissing the dialog', async ({ page }) => {
  await start(page); await tap(page, { app: 'notebook' }); await key(page, 'n');
  await page.keyboard.press('Control+s');
  await page.waitForFunction(() => bufferComputer.dialog?.kind === 'file-picker' && bufferComputer.keyboard.open && document.activeElement.getAttribute('aria-label') === 'File name');
  await page.keyboard.press('Control+a');
  for (const c of 'mobile') await key(page, c);
  await key(page, 'Page'); await key(page, '.'); await key(page, 'Page');
  for (const c of 'txt') await key(page, c);
  expect(await page.evaluate(() => bufferComputer.dialog.name)).toBe('mobile.txt');
  await key(page, 'Enter'); await page.waitForFunction(() => !bufferComputer.dialog);
  expect(await page.evaluate(() => bufferComputer.fs.stat('/Home/mobile.txt')?.type)).toBe('file');
});
test('system keyboard follows a shrinking visual viewport and keeps a live editor above it', async ({ page }) => {
  await page.addInitScript(() => {
    const viewport = Object.assign(new EventTarget(), { width: 430, height: 844, offsetLeft: 0, offsetTop: 0, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true }); window.testViewport = viewport;
  });
  await start(page); await tap(page, { app: 'notebook' }); await key(page, 'System');
  expect(await page.evaluate(() => ({ mode: bufferComputer.settings.keyboardMode, readonly: document.activeElement.readOnly }))).toEqual({ mode: 'system', readonly: false });
  await page.evaluate(() => { Object.assign(testViewport, { height: 400, offsetTop: 70 }); testViewport.dispatchEvent(new Event('resize')); });
  await expect.poll(() => page.locator('#stage').evaluate(el => ({ top: Math.round(el.getBoundingClientRect().top), height: Math.round(el.getBoundingClientRect().height) }))).toEqual({ top: 70, height: 400 });
  await page.locator('textarea.terminal-input').fill('Typing above the system keyboard');
  await expect.poll(() => page.evaluate(() => { const c = bufferComputer, r = c.ui.regions.find(r => r.keyboardPreview); return !!r && r.y + r.height <= c.screen.rows && c.buffer.text().includes('Typing above'); })).toBe(true);
  const rows = await page.evaluate(() => bufferComputer.screen.rows);
  await page.evaluate(() => { Object.assign(testViewport, { scale: 2, height: 200 }); testViewport.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(50); expect(await page.evaluate(() => bufferComputer.screen.rows)).toBe(rows);
  await page.evaluate(() => { Object.assign(testViewport, { scale: 1, height: 844, offsetTop: 0 }); testViewport.dispatchEvent(new Event('resize')); });
  await expect.poll(() => page.locator('#stage').evaluate(el => Math.round(el.getBoundingClientRect().height))).toBe(844);
  await key(page, 'Grid'); await page.waitForFunction(() => bufferComputer.keyboard.open);
  await key(page, 'Hide'); await page.evaluate(() => bufferComputer.openSearch());
  await page.waitForFunction(() => bufferComputer.keyboard.open && bufferComputer.dialog?.kind === 'search');
  await key(page, 'System');
  await page.evaluate(() => { Object.assign(testViewport, { height: 400, offsetTop: 0 }); testViewport.dispatchEvent(new Event('resize')); });
  await expect.poll(() => page.evaluate(() => bufferComputer.screen.geometry.height)).toBe(400);
  await page.locator('textarea.terminal-input').fill('notebook');
  expect(await page.evaluate(() => bufferComputer.dialog?.value)).toBe('notebook');
  await page.evaluate(async () => {
    const input = document.activeElement;
    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    const pending = bufferComputer.setSetting('keyboardMode', 'grid');
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    await bufferComputer.setSetting('keyboardMode', 'system'); await pending;
  });
  expect(await page.evaluate(() => bufferComputer.settings.keyboardMode)).toBe('system');
});
test('rotation and the HTML fallback keep the current field usable without changing its document', async ({ page }) => {
  await start(page); await tap(page, { app: 'notebook' }); await key(page, 'a');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => page.evaluate(() => ({ height: bufferComputer.screen.geometry.height, width: bufferComputer.screen.geometry.width }))).toEqual({ height: 390, width: 844 });
  expect(await page.evaluate(() => bufferComputer.keyboard.rect.y + bufferComputer.keyboard.rect.height === bufferComputer.screen.rows)).toBe(true);
  await key(page, 'b'); expect(await value(page)).toBe('ab');
  await page.evaluate(async () => { await bufferComputer.screen.setRenderer('html'); bufferComputer.render(); });
  await key(page, 'c'); expect(await value(page)).toBe('abc');
  await key(page, 'Hide');
  expect(await page.evaluate(() => bufferComputer.manager.active.data.text)).toBe('abc');
});
test('desktop native typing remains unchanged and the grid keyboard is opt-in', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, hasTouch: false, isMobile: false, baseURL }), page = await context.newPage();
  try {
    await start(page);
    const point = await page.evaluate(() => { const c = bufferComputer, r = c.ui.regions.find(r => r.input && r.win?.app === 'notebook'); return c.screen.client(r.x + 2, r.y + .5); });
    await page.mouse.click(point.x, point.y); await page.keyboard.type('Desktop still types normally');
    expect(await value(page)).toBe('Desktop still types normally'); expect(await page.evaluate(() => bufferComputer.keyboard.open)).toBe(false);
    await page.evaluate(() => bufferComputer.setSetting('keyboardMode', 'grid')); expect(await page.evaluate(() => bufferComputer.keyboard.open)).toBe(true);
    await page.locator('#grid-control-keyboard-Hide').evaluate(el => el.click());
    await expect(page.locator('#grid-control-keyboard-Hide')).toHaveCount(0);
    expect(await page.evaluate(() => bufferComputer.manager.active.data.text)).toBe('Desktop still types normally');
  } finally { await context.close(); }
});
test('keyboard keycaps are consistent and dismissal sits at the bottom right on narrow screens', async ({ page }) => {
  await start(page); await tap(page, { app: 'notebook' });
  for (const width of [430, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(() => page.evaluate(() => bufferComputer.screen.geometry.width)).toBe(width);
    const result = await page.evaluate(() => {
      const c = bufferComputer; c.render(); const keys = c.ui.regions.filter(r => r.keyboardKey), hide = keys.find(r => r.keyboardKey === 'Hide');
      const letter = keys.find(r => r.keyboardKey === 'a');
      return { styles: [...new Set(keys.map(r => r.keyboardStyle))], bottom: hide.y + hide.height === c.screen.rows, right: hide.x + hide.width === c.screen.cols, name: hide.label,
        letter: Array.from({ length: letter.width }, (_, i) => c.buffer.get(letter.x + i, letter.y).c).join('') };
    });
    expect(result.styles).toEqual(['keycap']); expect(result.bottom).toBe(true); expect(result.right).toBe(true); expect(result.name).toBe('Hide keyboard');
    expect(result.letter).not.toMatch(/[\[\]]/);
  }
  await key(page, 'a');
  const preview = await page.evaluate(() => { const c = bufferComputer, r = c.ui.regions.find(r => r.keyboardPreview); return c.screen.client(r.x + .2, r.y + .5); });
  await page.touchscreen.tap(preview.x, preview.y); await key(page, 'b');
  await key(page, 'Hide'); expect(await page.evaluate(() => bufferComputer.manager.active.data.text)).toBe('ba');
});
async function recordKeyboardMotion(page, open) {
  return page.evaluate(open => new Promise(resolve => {
    const samples = [], start = performance.now();
    const sample = now => {
      const c = bufferComputer, k = c.keyboard;
      samples.push({ progress: k.progress, y: k.rect?.y ?? c.screen.rows, area: c.manager.area.height, expectedArea: Math.max(1, (k.visible ? k.rect.y : c.screen.rows) - 2) });
      if (!k.animating && k.open === open && k.progress === Number(open) || now - start > 1500) resolve(samples); else requestAnimationFrame(sample);
    }; requestAnimationFrame(sample);
  }), open);
}
test('keyboard and desktop slide together, reverse cleanly, and settle without a continuous redraw', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' }); await start(page);
  const original = await page.evaluate(() => ({ ...bufferComputer.manager.active.bounds }));
  await page.evaluate(() => bufferComputer.setSetting('motion', true)); await tap(page, { app: 'notebook' });
  const opening = await recordKeyboardMotion(page, true);
  expect(opening.at(-1).progress).toBe(1); expect(new Set(opening.map(s => s.y)).size).toBeGreaterThan(3);
  expect(opening.every((s, i) => s.area === s.expectedArea && (!i || s.y <= opening[i - 1].y))).toBe(true);
  await key(page, 'a'); await key(page, 'Hide');
  expect(await page.evaluate(() => bufferComputer.keyboard.visible)).toBe(true);
  const closing = await recordKeyboardMotion(page, false);
  expect(closing.at(-1).progress).toBe(0); expect(new Set(closing.map(s => s.y)).size).toBeGreaterThan(3);
  expect(closing.every((s, i) => s.area === s.expectedArea && (!i || s.y >= closing[i - 1].y))).toBe(true);
  expect(await page.evaluate(() => ({ ...bufferComputer.manager.active.bounds }))).toEqual(original);
  await tap(page, { app: 'notebook' }); await recordKeyboardMotion(page, true); await key(page, 'Hide'); await tap(page, { app: 'notebook' });
  await recordKeyboardMotion(page, true); expect(await value(page)).toBe('a');
  await key(page, 'Hide'); await recordKeyboardMotion(page, false);
  const renders = await page.evaluate(() => bufferComputer.renderStats.fullFrames); await page.waitForTimeout(90);
  expect(await page.evaluate(renders => bufferComputer.renderStats.fullFrames - renders, renders)).toBeLessThanOrEqual(1);
});
test('reduced motion bypasses keyboard sliding and old idle defaults migrate once', async ({ page }) => {
  await page.addInitScript(({ key, revision }) => localStorage.setItem(key, JSON.stringify({ version: 1, preferencesRevision: revision, settings: { idleSeconds: 15, theme: 'orchid', characterSize: 14 }, windows: [] })), { key: computerSessionKey, revision: preferencesRevision });
  await page.emulateMedia({ reducedMotion: 'reduce' }); await start(page);
  expect(await page.evaluate(() => ({ delay: bufferComputer.settings.idleSeconds, theme: bufferComputer.settings.theme, size: bufferComputer.settings.characterSize }))).toEqual({ delay: 60, theme: 'orchid', size: 14 });
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).idleDefaultsRevision, computerSessionKey)).toBe(idleDefaultsRevision);
  await page.evaluate(() => bufferComputer.setSetting('motion', true)); await tap(page, { app: 'notebook' });
  expect(await page.evaluate(() => ({ progress: bufferComputer.keyboard.progress, animating: bufferComputer.keyboard.animating }))).toEqual({ progress: 1, animating: false });
  await key(page, 'Hide'); expect(await page.evaluate(() => bufferComputer.keyboard.visible)).toBe(false);
});
