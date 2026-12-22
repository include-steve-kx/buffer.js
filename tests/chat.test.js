import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { ChatStore } from '../server/chat-store.js';
import { chatName, chatBody, chatId, chatCursor, consumeTokens } from '../shared/chat-protocol.js';
import { ChatClient, chatEndpoint } from '../computer/chat-client.js';

const id = '12345678-1234-4234-8234-123456789abc';
const nonce = 'abcdef01-1234-4234-8234-123456789abc';
const other = '22345678-1234-4234-8234-123456789abc';
test('chat validates Unicode limits, literal text, frame identities and pagination cursors', () => {
  assert.equal(chatName('  Alice  '), 'Alice'); assert.equal(chatName('e\u0301'), 'é');
  assert.equal(chatBody('<script>alert(1)</script>\r\n  hi'), '<script>alert(1)</script>\n  hi');
  assert.equal(chatBody('x'.repeat(1000)).length, 1000);
  for (const value of ['', ' '.repeat(3), 'x'.repeat(1001), 'x\u202ey', '\n'.repeat(12)+'x', null]) assert.throws(() => chatBody(value));
  for (const value of ['', 'x'.repeat(25), 'a\nb', 'a\u0000b', 5]) assert.throws(() => chatName(value));
  assert.equal(chatId(id.toUpperCase()), id); assert.throws(() => chatId('admin'));
  assert.equal(chatCursor(null), null); assert.equal(chatCursor('23'), 23);
  for (const value of ['0', '-1', '1.5', '01', '1 OR 1=1', 'Infinity']) assert.throws(() => chatCursor(value));
});
test('chat token bucket bounds bursts, refills with time and never refills on a backwards clock', () => {
  let state = consumeTokens(null, 2, 1000, 0); assert.equal(state.tokens, 1);
  state = consumeTokens(state, 2, 1000, 0); assert.equal(state.tokens, 0);
  assert.throws(() => consumeTokens(state, 2, 1000, 0), error => error.code === 'rate_limited' && error.retryAfter === 1);
  state = consumeTokens(state, 2, 1000, 500); assert.equal(state.tokens, 0);
  assert.throws(() => consumeTokens(state, 2, 1000, 100));
});
function database() {
  const sqlite = new DatabaseSync(':memory:'); sqlite.exec(readFileSync(new URL('../server/migrations/0001_chat.sql', import.meta.url), 'utf8'));
  const db = { prepare(sql) {
    const statement = sqlite.prepare(sql); let values = [];
    return { bind(...bound) { values = bound; return this; }, first() { return statement.get(...values) ?? null; },
      execute() { if (statement.columns().length) return { results: statement.all(...values), meta: { changes: 0 } }; const result = statement.run(...values); return { results: [], meta: { changes: Number(result.changes) } }; } };
  }, batch(statements) {
    sqlite.exec('BEGIN');
    try { const results = statements.map(statement => statement.execute()); sqlite.exec('COMMIT'); return results; }
    catch (error) { sqlite.exec('ROLLBACK'); throw error; }
  } };
  return { sqlite, store: new ChatStore(db) };
}
test('real SQL storage commits before acknowledgement, deduplicates retries and preserves nickname snapshots', async () => {
  const { sqlite, store } = database();
  try {
    const first = await store.append({ clientId: id, nonce, name: 'Alice', body: "hello'); SELECT 1; --" }, 100);
    assert.equal(first.inserted, true); assert.equal(first.message.name, 'Alice');
    const again = await store.append({ clientId: id, nonce, name: 'Renamed', body: 'different' }, 200);
    assert.equal(again.inserted, false); assert.deepEqual(again.message, first.message);
    assert.equal((await store.history()).messages.length, 1);
    assert.equal((await store.state()).revision, 1);
    sqlite.prepare('UPDATE chat_messages SET body = ? WHERE id = ?').run('Revised externally', first.message.id);
    assert.equal((await store.state()).historyVersion, 1);
    assert.equal((await store.history()).messages[0].body, 'Revised externally');
  } finally { sqlite.close(); }
});
test('real SQL history uses stable keyset pages, bounded reads and an empty-room cursor', async () => {
  const { sqlite, store } = database();
  try {
    assert.deepEqual(await store.history(), { messages: [], more: false, before: null, revision: 0, historyVersion: 0 });
    for (let n = 0; n < 60; n++) await store.append({ clientId: id, nonce: crypto.randomUUID(), name: 'Guest', body: String(n) }, n);
    const latest = await store.history(null, 3), older = await store.history(latest.before, 3);
    assert.deepEqual(latest.messages.map(m => m.body), ['57', '58', '59']);
    assert.deepEqual(older.messages.map(m => m.body), ['54', '55', '56']);
    assert.equal(latest.more, true); assert.equal(new Set([...latest.messages, ...older.messages].map(m => m.id)).size, 6);
  } finally { sqlite.close(); }
});
class Socket {
  static instances = [];
  constructor(url) { this.url = url; this.readyState = 0; this.frames = []; Socket.instances.push(this); }
  open() { this.readyState = 1; this.onopen?.(); }
  send(value) { this.frames.push(value === 'ping' ? value : JSON.parse(value)); }
  receive(value) { this.onmessage?.({ data: JSON.stringify(value) }); }
  close() { this.readyState = 3; this.onclose?.(); }
}
function client(options = {}) {
  const saved = new Map(), timers = new Map(); let serial = 0;
  const storage = { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) };
  const instance = new ChatClient({ url: 'http://localhost/api/chat/', storage, WebSocket: Socket, events: new EventTarget(), uuid: () => id,
    timers: { setTimeout: fn => { const key = ++serial; timers.set(key, () => { timers.delete(key); fn(); }); return key; }, clearTimeout: n => timers.delete(n) }, ...options });
  return { instance, storage, timers };
}
const record = (n = 1, extra = {}) => ({ id: n, clientId: id, nonce, name: 'Alice', body: 'hello', createdAt: 100, ...extra });
const history = (messages = []) => ({ messages, revision: messages.length, historyVersion: 0, more: false });
function online(instance) { instance.setActive(true); const socket = instance.socket; socket.open(); socket.receive({ type: 'welcome', ...history() }); socket.receive({ type: 'profile', name: instance.name }); return socket; }
test('anonymous profiles survive reopening, tolerate blocked storage and choose the right deployment endpoint', () => {
  const { instance, storage } = client(); instance.setName('Alice');
  const restored = client({ storage }).instance; assert.equal(restored.clientId, id); assert.equal(restored.name, 'Alice');
  const blocked = client({ storage: { getItem() { throw Error(); }, setItem() { throw Error(); } } }).instance;
  assert.match(blocked.name, /^Guest-/); assert.equal(blocked.state, 'idle');
  for (const value of [instance, restored, blocked]) value.dispose();
  assert.equal(chatEndpoint(new URL('https://buffer-os.stevekx.com/')).origin, 'https://buffer-os.stevekx.com');
  assert.equal(chatEndpoint(new URL('http://127.0.0.1:5189/')).origin, 'http://127.0.0.1:5189');
  assert.equal(chatEndpoint(new URL('https://include-steve-kx.github.io/buffer.js/')).origin, 'https://buffer-os.stevekx.com');
});
test('evicting old live messages keeps server scrollback available', () => {
  const { instance } = client();
  instance.merge(Array.from({ length: 501 }, (_, n) => record(n + 1)));
  assert.equal(instance.messages.length, 500); assert.equal(instance.messages[0].id, 2); assert.equal(instance.more, true);
  instance.dispose();
});
test('unconfirmed messages keep their ID across reconnect and acknowledgements never duplicate history', () => {
  const { instance } = client(); let socket = online(instance);
  const sent = instance.send('hello'); assert.equal(instance.pending.size, 1);
  instance.reconnect(); socket = instance.socket; socket.open(); socket.receive({ type: 'welcome', ...history() }); socket.receive({ type: 'profile', name: instance.name });
  assert.equal(socket.frames.find(frame => frame.type === 'message').nonce, sent);
  const value = record(1, { nonce: sent }); socket.receive({ type: 'ack', message: value }); socket.receive({ type: 'ack', message: value });
  assert.equal(instance.pending.size, 0); assert.equal(instance.messages.length, 1);
  socket.receive({ type: 'message', message: record(2, { clientId: other, nonce: crypto.randomUUID() }) }); assert.equal(instance.unread, 1);
  const content = instance.contentVersion; socket.receive({ type: 'presence', count: 2 }); assert.equal(instance.contentVersion, content);
  instance.dispose();
});
test('server rejection keeps pending text retryable and disposed sockets cannot mutate the client', () => {
  const { instance, timers } = client(), socket = online(instance), sent = instance.send('keep me');
  socket.receive({ type: 'error', nonce: sent, code: 'rate_limited', error: 'Slow down' });
  assert.equal(instance.pending.get(sent).status, 'failed'); instance.retryPending();
  assert.equal(socket.frames.at(-1).nonce, sent); assert.equal(socket.frames.at(-1).body, 'keep me');
  instance.dispose(); const version = instance.version; socket.receive({ type: 'message', message: record() });
  assert.equal(instance.version, version); assert.equal(timers.size, 0);
});
test('external history reset removes cached messages and invalidates an older page in flight', async () => {
  let finish;
  const { instance } = client({ fetch: () => new Promise(resolve => { finish = resolve; }) }); online(instance);
  instance.receive({ type: 'message', message: record() }); const pending = instance.history(10);
  instance.receive({ type: 'reset', ...history(), historyVersion: 1 });
  finish({ ok: true, json: async () => history([record()]) });
  assert.equal(await pending, null); assert.deepEqual(instance.messages, []); instance.dispose();
});
test('heartbeats detect a silent socket and release all timers on disposal', () => {
  const { instance, timers } = client(), socket = online(instance);
  timers.get(instance.heartbeatTimer)(); assert.equal(socket.frames.at(-1), 'ping');
  const firstTimeout = instance.pongTimer; socket.onmessage({ data: 'pong' }); assert.equal(timers.has(firstTimeout), false);
  timers.get(instance.heartbeatTimer)(); timers.get(instance.pongTimer)();
  assert.equal(instance.state, 'reconnecting'); instance.dispose();
  assert.equal(timers.size, 0);
});
