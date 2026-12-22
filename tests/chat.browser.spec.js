import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import { signIn } from './computer-session.js';

let server, rootUrl, stateDir, logs = '', fixture;
const root = resolve(import.meta.dirname, '..');
async function freePort() {
  const socket = createServer(); await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port; await new Promise(resolve => socket.close(resolve)); return port;
}
async function command(args) {
  const child = spawn(process.execPath, args, { cwd: root, env: { ...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = ''; child.stdout.on('data', value => output += value); child.stderr.on('data', value => output += value);
  const code = await new Promise(resolve => child.once('exit', resolve)); if (code) throw Error(output); return output;
}
test.beforeAll(async () => {
  test.setTimeout(90_000);
  stateDir = await mkdtemp(join(tmpdir(), 'buffer-chat-integration-'));
  const frontend = await freePort(), backend = await freePort(); rootUrl = `http://127.0.0.1:${frontend}`;
  server = spawn(process.execPath, ['scripts/dev.mjs', '--port', String(frontend), '--bypass-lock'], { cwd: root, detached: true,
    env: { ...process.env, CHAT_STATE_DIR: stateDir, CHAT_DEV_PORT: String(backend) }, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', value => logs = (logs + value).slice(-32_000)); server.stderr.on('data', value => logs = (logs + value).slice(-32_000));
  const deadline = Date.now() + 70_000;
  for (;;) {
    try { if ((await fetch(rootUrl, { signal: AbortSignal.timeout(500) })).ok) break; } catch {}
    if (server.exitCode !== null || Date.now() > deadline) throw Error('Chat test server did not start.\n' + logs);
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  // Seed only this isolated local database; no administrative API is exposed.
  fixture = 'Archive-' + crypto.randomUUID().slice(0, 8);
  const sql = Array.from({ length: 70 }, (_, n) => `INSERT INTO chat_messages(client_id,client_nonce,name,body,created_at) VALUES ('12345678-1234-4234-8234-123456789abc','${crypto.randomUUID()}','History fixture','${fixture}-${String(n).padStart(3, '0')}',${Date.now() - 100_000 + n});`).join('\n');
  const file = join(stateDir, 'fixtures.sql'); await writeFile(file, sql);
  await command(['node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', 'CHAT_DB', '--local', '--persist-to', stateDir, '--file', file]);
});
test.afterAll(async () => {
  if (!server || server.exitCode !== null) return;
  const finished = new Promise(resolve => server.once('exit', resolve));
  try { process.kill(-server.pid, 'SIGTERM'); } catch {}
  await Promise.race([finished, new Promise(resolve => setTimeout(resolve, 3000))]);
});
test.beforeEach(({ page }) => { page.errors = []; page.on('pageerror', error => page.errors.push(error.message)); });
test.afterEach(async ({ page }, info) => {
  if (info.status !== info.expectedStatus) {
    await info.attach('chat-server.log', { body: logs, contentType: 'text/plain' });
    await info.attach('chat-state.json', { body: JSON.stringify(await page.evaluate(() => ({ state: window.bufferComputer?.chat.state, error: window.bufferComputer?.chat.error, url: window.bufferComputer?.chat.url.href })).catch(() => null)), contentType: 'application/json' });
  }
  expect(page.errors).toEqual([]);
});
async function arrive(page, navigate = true) {
  if (navigate) await page.goto(rootUrl + '/computer.html?app=chat');
  await page.waitForFunction(() => window.bufferComputer);
  await page.evaluate(async () => { const c = bufferComputer; await c.setSetting('motion', false); await c.setSetting('idleEnabled', false); await c.setSetting('display', { enabled: false }); });
  await signIn(page); await page.waitForFunction(() => bufferComputer.chat.state === 'online');
  return page.evaluate(() => bufferComputer.manager.windows.find(win => win.app === 'chat').id);
}
async function click(page, id) {
  const position = await page.evaluate(id => { const c = bufferComputer; c.render(); const r = c.ui.regions.find(r => r.id === id); if (!r) throw Error('Missing ' + id); return c.screen.client(r.x + Math.min(2, r.width / 2), r.y + .5); }, id);
  await page.mouse.click(position.x, position.y);
}
async function rename(page, windowId, name) {
  await click(page, windowId + '-chat-name'); await page.locator('textarea').fill(name); await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => bufferComputer.chat.name)).toBe(name);
}
async function send(page, windowId, body, button = false) {
  await click(page, windowId + '-chat-compose'); await page.locator('textarea').fill(body);
  if (button) await click(page, windowId + '-chat-send'); else await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(body => bufferComputer.chat.messages.some(message => message.body === body), body)).toBe(true);
  await expect(page.locator('textarea')).toHaveValue('');
}
test('two anonymous browsers exchange live messages and keep names and history after reload', async ({ page, browser }) => {
  const second = await browser.newContext({ viewport: { width: 1440, height: 960 } }), other = await second.newPage();
  try {
    const firstWindow = await arrive(page), secondWindow = await arrive(other);
    const firstId = await page.evaluate(() => bufferComputer.chat.clientId), secondId = await other.evaluate(() => bufferComputer.chat.clientId);
    expect(firstId).not.toBe(secondId); expect(await page.evaluate(() => bufferComputer.chat.name)).toMatch(/^Guest-/);
    await rename(page, firstWindow, 'Alice'); await rename(other, secondWindow, 'Bob');
    const body = 'Live-' + crypto.randomUUID(); await send(page, firstWindow, body);
    await expect.poll(() => other.evaluate(body => bufferComputer.chat.messages.find(message => message.body === body)?.name, body)).toBe('Alice');
    const reply = 'Reply-' + crypto.randomUUID(); await send(other, secondWindow, reply, true);
    await expect.poll(() => page.evaluate(body => bufferComputer.chat.messages.find(message => message.body === body)?.name, reply)).toBe('Bob');
    await page.reload(); await arrive(page, false);
    expect(await page.evaluate(() => bufferComputer.chat.clientId)).toBe(firstId); expect(await page.evaluate(() => bufferComputer.chat.name)).toBe('Alice');
    expect(await page.evaluate(body => bufferComputer.chat.messages.some(message => message.body === body), body)).toBe(true);
    await expect(page.locator('#grid-control-dock-chat')).toHaveCount(1);
    await expect(page.locator('#stage canvas.terminal-webgl')).toHaveCount(1);
  } finally { await second.close(); }
});
test('a lost acknowledgement and reconnect do not duplicate the persisted message', async ({ page }) => {
  const id = await arrive(page), body = 'Reconnect-' + crypto.randomUUID();
  expect(await page.evaluate(() => new Promise(resolve => {
    const socket = bufferComputer.chat.socket;
    const handler = event => { if (event.data === 'pong') { socket.removeEventListener('message', handler); resolve(true); } };
    socket.addEventListener('message', handler); socket.send('ping');
  }))).toBe(true);
  await page.evaluate(() => {
    const c = bufferComputer.chat, receive = c.receive.bind(c); let dropped = false;
    c.receive = value => { if (value.type === 'ack' && !dropped) { dropped = true; c.socket.close(); return; } receive(value); };
  });
  await send(page, id, body);
  await page.waitForFunction(() => bufferComputer.chat.state === 'online' && bufferComputer.chat.pending.size === 0);
  expect(await page.evaluate(body => bufferComputer.chat.messages.filter(message => message.body === body).length, body)).toBe(1);
  const history = await page.evaluate(async () => (await fetch('/api/chat/history')).json());
  expect(history.messages.filter(message => message.body === body)).toHaveLength(1);
});
test('history pages, multiline input, literal markup and scrollback remain usable', async ({ page }) => {
  const id = await arrive(page);
  await click(page, id + '-chat-older');
  await page.waitForFunction(id => !!bufferComputer.manager.windows.find(win => win.id === id).data.archive, id);
  expect(await page.evaluate(({ id, fixture }) => bufferComputer.manager.windows.find(win => win.id === id).data.archive.messages.some(message => message.body === fixture + '-000'), { id, fixture })).toBe(true);
  await click(page, id + '-chat-latest');
  await click(page, id + '-chat-compose'); await page.locator('textarea').fill('line one'); await page.keyboard.press('Shift+Enter'); await page.keyboard.type('line two');
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(win => win.id === id).data.draft, id)).toBe('line one\nline two');
  await page.keyboard.press('Enter'); await expect(page.locator('textarea')).toHaveValue('');
  const markup = '<img id="chat-injected" src=x onerror="alert(1)">'; await send(page, id, markup);
  expect(await page.locator('#chat-injected')).toHaveCount(0);
  await click(page, id + '-chat-compose'); await page.locator('textarea').fill('x'.repeat(1001)); await page.keyboard.press('Enter');
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(win => win.id === id).data.draft.length, id)).toBe(1001);
  await expect(page.locator('textarea')).toHaveValue('x'.repeat(1001));
});
test('compact windows and the HTML fallback keep controls in the shared stage', async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 844 }); const id = await arrive(page);
  await page.evaluate(async () => { const c = bufferComputer; await c.screen.setRenderer('html', { persist: false }); c.render(); });
  for (const suffix of ['chat-name', 'chat-compose', 'chat-send', 'chat-latest']) {
    expect(await page.evaluate(id => { const c = bufferComputer, r = c.ui.regions.find(region => region.id === id); return !!r && r.x >= 0 && r.y >= 0 && r.x + r.width <= c.screen.cols && r.y + r.height <= c.screen.rows; }, id + '-' + suffix)).toBe(true);
  }
  const body = 'Compact-' + crypto.randomUUID(); await send(page, id, body);
  expect(await page.evaluate(() => bufferComputer.buffer.text())).toContain(body.slice(0, 10));
  await expect(page.locator('#stage [data-buffer-y]')).not.toHaveCount(0);
});
test('the public API rejects mutations, malformed input and foreign WebSocket origins', async ({ page, request }) => {
  await arrive(page);
  expect((await request.delete(rootUrl + '/api/chat/history')).status()).toBe(405);
  expect((await request.get(rootUrl + '/api/chat/history?before=-1')).status()).toBe(400);
  expect((await request.get(rootUrl + '/api/chat/admin')).status()).toBe(404);
  expect((await request.get(rootUrl + '/api/chat/socket?client=bad', { headers: { Origin: rootUrl } })).status()).toBe(426);
  expect((await request.get(rootUrl + '/api/chat/history', { headers: { Origin: 'https://unrelated.example' } })).status()).toBe(403);
  const refused = await page.evaluate(() => new Promise(resolve => { const c = bufferComputer, ws = new WebSocket(c.chat.url.href.replace('http:', 'ws:') + 'socket?client=not-a-uuid'); ws.onopen = () => resolve(false); ws.onerror = () => resolve(true); }));
  expect(refused).toBe(true);
});
