import { DurableObject } from 'cloudflare:workers';
import { ChatStore } from './chat-store.js';
import { ChatError, chatLimits, chatId, chatName, chatBody, chatCursor, guestName, consumeTokens } from '../shared/chat-protocol.js';

const publicOrigins = new Set(['https://buffer-os.stevekx.com', 'https://ascii-computer.stevekx.com', 'https://include-steve-kx.github.io']);
const loopback = host => ['127.0.0.1', 'localhost', '[::1]'].includes(host);
export function allowedOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  try {
    const url = new URL(request.url), other = new URL(origin);
    return publicOrigins.has(origin) || loopback(url.hostname) && loopback(other.hostname) ? origin : false;
  } catch { return false; }
}
function json(data, status = 200, origin = null) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
  if (origin) Object.assign(headers, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, OPTIONS' });
  return new Response(JSON.stringify(data), { status, headers });
}
function errorResponse(error, origin) {
  return json({ error: error instanceof ChatError ? error.message : 'Chat is temporarily unavailable. Please retry shortly.', code: error.code ?? 'unavailable', retryAfter: error.retryAfter ?? 5 }, error instanceof ChatError ? error.status : 503, origin);
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/chat/')) return env.ASSETS.fetch(request);
    const origin = allowedOrigin(request);
    if (origin === false) return json({ error: 'This origin is not allowed.' }, 403);
    if (request.method === 'OPTIONS') return json({}, 200, origin);
    if (request.method !== 'GET') return json({ error: 'Method not allowed.' }, 405, origin);
    if (!['/api/chat/health', '/api/chat/history', '/api/chat/socket'].includes(url.pathname)) return json({ error: 'Not found.' }, 404, origin);
    if (!env.CHAT_ROOM || !env.CHAT_DB) return errorResponse(new Error('Missing binding.'), origin);
    try {
      const room = env.CHAT_ROOM.get(env.CHAT_ROOM.idFromName('public-room-v1'));
      const response = await room.fetch(request);
      if (response.status === 101) return response;
      const headers = new Headers(response.headers);
      if (origin) headers.set('Access-Control-Allow-Origin', origin);
      headers.set('Vary', 'Origin');
      return new Response(response.body, { status: response.status, headers });
    } catch (error) { console.error('Chat request failed:', error.message); return errorResponse(error, origin); }
  },
};

export class ChatRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.ctx = ctx; this.store = new ChatStore(env.CHAT_DB);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.queue = Promise.resolve(); this.revision = null; this.historyVersion = null;
    ctx.blockConcurrencyWhile(async () => {
      const state = await ctx.storage.get('observed');
      this.revision = state?.revision ?? null; this.historyVersion = state?.historyVersion ?? null;
    });
  }
  serial(action) { const result = this.queue.then(action); this.queue = result.catch(() => {}); return result; }
  sockets() { return this.ctx.getWebSockets().filter(socket => socket.readyState === WebSocket.OPEN); }
  send(socket, data) { try { socket.send(JSON.stringify(data)); } catch { try { socket.close(1011, 'Reconnect to chat.'); } catch {} } }
  broadcast(data, except = null) { for (const socket of this.sockets()) if (socket !== except) this.send(socket, data); }
  presence() {
    const users = new Map();
    for (const socket of this.sockets()) { const a = socket.deserializeAttachment(); if (a?.joined) users.set(a.clientId, { id: a.clientId, name: a.name }); }
    this.broadcast({ type: 'presence', count: users.size, users: [...users.values()].slice(0, chatLimits.connections) });
  }
  async limit(key, capacity, period) {
    const next = consumeTokens(await this.ctx.storage.get('limit:' + key), capacity, period, Date.now());
    await this.ctx.storage.put('limit:' + key, next);
  }
  async schedule() {
    if (this.sockets().length && await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + 15_000);
  }
  async observe(snapshot) {
    const changed = this.revision !== null && (snapshot.revision !== this.revision || snapshot.historyVersion !== this.historyVersion);
    this.revision = snapshot.revision; this.historyVersion = snapshot.historyVersion;
    await this.ctx.storage.put('observed', { revision: this.revision, historyVersion: this.historyVersion });
    return changed;
  }
  async fetch(request) {
    const origin = allowedOrigin(request), url = new URL(request.url);
    try {
      if (url.pathname.endsWith('/health')) { await this.store.state(); return json({ ok: true, service: 'buffer-os-chat' }, 200, origin); }
      if (url.pathname.endsWith('/history')) return json(await this.store.history(chatCursor(url.searchParams.get('before'))), 200, origin);
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'WebSocket upgrade required.' }, 426, origin);
      if (!origin) throw new ChatError('A browser origin is required.', 'origin_required', 403);
      const clientId = chatId(url.searchParams.get('client'));
      return await this.serial(async () => {
        if (this.sockets().length >= chatLimits.connections) throw new ChatError('The room is busy. Please retry shortly.', 'room_busy', 503, 15);
        const address = request.headers.get('CF-Connecting-IP') ?? 'local';
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(address));
        const ip = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
        await this.limit('join:' + ip, 30, 60_000);
        const history = await this.store.history();
        if (await this.observe(history)) this.broadcast({ type: 'reset', ...history });
        const [client, server] = Object.values(new WebSocketPair());
        this.ctx.acceptWebSocket(server);
        server.serializeAttachment({ clientId, ip, name: guestName(clientId), joined: false });
        this.send(server, { type: 'welcome', ...history });
        await this.schedule();
        return new Response(null, { status: 101, webSocket: client });
      });
    } catch (error) { return errorResponse(error, origin); }
  }
  async webSocketMessage(socket, raw) {
    return this.serial(async () => {
      let payload;
      try {
        if (typeof raw !== 'string' || new TextEncoder().encode(raw).length > 8192) throw new ChatError('Message frame is too large.');
        try { payload = JSON.parse(raw); } catch { throw new ChatError('Invalid message frame.'); }
        if (!payload || typeof payload !== 'object') throw new ChatError('Invalid message frame.');
        const a = socket.deserializeAttachment(); if (!a) throw new ChatError('Reconnect to chat.');
        await this.limit('frame:' + a.ip, 120, 60_000);
        if (payload.type === 'profile') {
          a.name = chatName(payload.name); a.joined = true; socket.serializeAttachment(a);
          this.send(socket, { type: 'profile', name: a.name }); this.presence(); return;
        }
        if (payload.type !== 'message' || !a.joined) throw new ChatError('Join the room before sending messages.');
        const nonce = chatId(payload.nonce), body = chatBody(payload.body);
        await this.limit('send:' + a.ip, 60, 60_000);
        await this.limit('guest:' + a.clientId, 10, 10_000);
        const result = await this.store.append({ clientId: a.clientId, nonce, name: a.name, body }, Date.now());
        if (this.historyVersion !== null && result.historyVersion !== this.historyVersion) {
          const history = await this.store.history(); await this.observe(history); this.broadcast({ type: 'reset', ...history });
        } else await this.observe(result);
        this.send(socket, { type: 'ack', message: result.message });
        if (result.inserted) this.broadcast({ type: 'message', message: result.message }, socket);
      } catch (error) {
        if (!(error instanceof ChatError)) console.error('Chat message failed:', error.message);
        this.send(socket, { type: 'error', error: error instanceof ChatError ? error.message : 'Message was not confirmed. Retry shortly.', code: error.code ?? 'unavailable', nonce: typeof payload?.nonce === 'string' ? payload.nonce : null, retryAfter: error.retryAfter ?? 5 });
      }
    });
  }
  async webSocketClose(socket, code) {
    try { socket.close(code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code) ? code : 1000); } catch {}
    this.presence();
    if (!this.sockets().length) await this.ctx.storage.deleteAlarm();
  }
  async webSocketError(socket) { try { socket.close(1011, 'Reconnect to chat.'); } catch {} this.presence(); }
  async alarm() {
    if (!this.sockets().length) return;
    try {
      await this.serial(async () => {
        const state = await this.store.state();
        if (this.revision !== state.revision || this.historyVersion !== state.historyVersion) {
          const history = await this.store.history(); await this.observe(history); this.broadcast({ type: 'reset', ...history });
        }
      });
    } catch (error) { console.error('Chat synchronization failed:', error.message); }
    finally { if (this.sockets().length) await this.ctx.storage.setAlarm(Date.now() + 15_000); }
  }
}
