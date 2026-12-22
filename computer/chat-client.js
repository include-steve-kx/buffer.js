import { chatLimits, chatId, chatName, chatBody, guestName } from '../shared/chat-protocol.js';

export const chatProfileKey = 'buffer-chat-profile-v1';
export function chatEndpoint(location) {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const own = ['buffer-os.stevekx.com', 'ascii-computer.stevekx.com'].includes(location.hostname);
  return new URL('/api/chat/', own || local ? location.origin : 'https://buffer-os.stevekx.com');
}
function message(value) {
  if (!value || !Number.isSafeInteger(value.id) || value.id < 1 || !Number.isSafeInteger(value.createdAt) || value.createdAt < 0) throw Error('Invalid chat response.');
  return { id: value.id, clientId: chatId(value.clientId), nonce: chatId(value.nonce), name: chatName(value.name), body: chatBody(value.body), createdAt: value.createdAt };
}
function snapshot(value) {
  if (!value || !Array.isArray(value.messages) || value.messages.length > chatLimits.maxPage || !Number.isSafeInteger(value.revision) || !Number.isSafeInteger(value.historyVersion)) throw Error('Invalid chat history.');
  return { ...value, messages: value.messages.map(message) };
}
export class ChatClient {
  constructor({ url, changed = () => {}, storage, WebSocket = globalThis.WebSocket, fetch = globalThis.fetch?.bind(globalThis), uuid = () => crypto.randomUUID(), timers = globalThis, events = globalThis.window } = {}) {
    if (storage === undefined) try { storage = globalThis.localStorage; } catch {}
    Object.assign(this, { url: new URL(url), changed, storage, Socket: WebSocket, fetch, uuid, timers, events });
    let saved; try { saved = JSON.parse(storage?.getItem(chatProfileKey)); } catch {}
    try { this.clientId = chatId(saved?.id); } catch { this.clientId = uuid(); }
    try { this.name = chatName(saved?.name); } catch { this.name = guestName(this.clientId); }
    this.messages = []; this.pending = new Map(); this.state = 'idle'; this.error = ''; this.online = 0;
    this.version = 0; this.contentVersion = 0; this.resetEpoch = 0; this.historyVersion = null; this.more = false; this.unread = 0;
    this.active = false; this.disposed = false; this.generation = 0; this.attempt = 0; this.requests = new Set();
    this.onOnline = () => { if (this.active) this.reconnect(); };
    this.onStorage = event => {
      if (event.key !== chatProfileKey) return;
      try { const value = JSON.parse(event.newValue); if (value.id === this.clientId && value.name !== this.name) this.setName(value.name); } catch {}
    };
    events?.addEventListener('online', this.onOnline); events?.addEventListener('storage', this.onStorage); this.saveProfile();
  }
  saveProfile() { try { this.storage?.setItem(chatProfileKey, JSON.stringify({ id: this.clientId, name: this.name })); } catch {} }
  notify() { this.version++; if (!this.disposed) this.changed(); }
  setActive(value) {
    if (this.disposed || this.active === value) return;
    this.active = value;
    if (value) this.connect(); else this.stop();
  }
  stop() {
    this.generation++; this.timers.clearTimeout(this.retryTimer); this.timers.clearTimeout(this.connectTimer); this.retryTimer = null;
    this.clearHeartbeat();
    const socket = this.socket; this.socket = null;
    try { socket?.close(1000, 'Chat window closed.'); } catch {}
    for (const request of this.requests) request.abort(); this.requests.clear();
    this.state = 'idle'; this.online = 0; this.notify();
  }
  reconnect() { if (!this.active || this.disposed) return; this.stop(); this.attempt = 0; this.connect(); }
  connect() {
    if (!this.active || this.disposed || this.socket) return;
    const generation = ++this.generation;
    const url = new URL('socket', this.url); url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'; url.searchParams.set('client', this.clientId);
    this.state = this.attempt ? 'reconnecting' : 'connecting'; this.notify();
    try { this.socket = new this.Socket(url.href); }
    catch { this.scheduleRetry(generation); return; }
    const socket = this.socket;
    this.connectTimer = this.timers.setTimeout(() => { if (generation === this.generation && this.state !== 'online') try { socket.close(); } catch {} }, 15_000);
    socket.onopen = () => { if (generation === this.generation) { socket.send(JSON.stringify({ type: 'profile', name: this.name })); this.heartbeat(generation, socket); } };
    socket.onmessage = event => {
      if (generation !== this.generation) return;
      if (event.data === 'pong') { this.timers.clearTimeout(this.pongTimer); this.heartbeat(generation, socket); return; }
      try { this.receive(JSON.parse(event.data)); }
      catch { this.error = 'Chat sent an invalid response. Reconnecting…'; try { socket.close(1002); } catch {} }
    };
    socket.onerror = () => { if (generation === this.generation) { this.error = 'Chat connection interrupted. Retrying…'; this.notify(); } };
    socket.onclose = () => { if (generation === this.generation) { this.clearHeartbeat(); this.timers.clearTimeout(this.connectTimer); this.socket = null; this.online = 0; this.scheduleRetry(generation); } };
  }
  clearHeartbeat() { this.timers.clearTimeout(this.heartbeatTimer); this.timers.clearTimeout(this.pongTimer); }
  heartbeat(generation, socket) {
    this.timers.clearTimeout(this.heartbeatTimer);
    this.heartbeatTimer = this.timers.setTimeout(() => {
      if (generation !== this.generation || socket.readyState !== 1) return;
      try { socket.send('ping'); } catch { socket.close(); return; }
      this.pongTimer = this.timers.setTimeout(() => { if (generation === this.generation) socket.close(); }, 10_000);
    }, 25_000);
  }
  scheduleRetry(generation) {
    if (!this.active || this.disposed || generation !== this.generation) return;
    this.state = 'reconnecting'; this.attempt++;
    this.error ||= 'Chat is unavailable. Retrying automatically…'; this.notify();
    const delay = Math.min(30_000, 750 * 2 ** Math.min(6, this.attempt - 1)) + Math.random() * 400;
    this.retryTimer = this.timers.setTimeout(() => { this.retryTimer = null; this.connect(); }, delay);
  }
  sendFrame(value) {
    if (this.socket?.readyState !== 1) throw Error('Chat is reconnecting. Your draft is kept.');
    this.socket.send(JSON.stringify(value));
  }
  setName(value) {
    this.name = chatName(value); this.saveProfile();
    if (this.socket?.readyState === 1) this.sendFrame({ type: 'profile', name: this.name });
    this.notify();
  }
  send(value) {
    const body = chatBody(value);
    if (this.state !== 'online') throw Error('Chat is reconnecting. Your draft is kept.');
    if (this.pending.size >= 10) throw Error('Wait for your previous messages or retry them first.');
    const nonce = this.uuid(), pending = { nonce, body, name: this.name, createdAt: Date.now(), status: 'sending' };
    this.pending.set(nonce, pending); this.contentVersion++;
    try { this.sendFrame({ type: 'message', nonce, body }); }
    catch (error) { pending.status = 'failed'; this.error = error.message; this.notify(); throw error; }
    this.error = ''; this.notify(); return nonce;
  }
  retryPending() {
    if (this.state !== 'online') return this.reconnect();
    for (const pending of this.pending.values()) {
      pending.status = 'sending'; this.sendFrame({ type: 'message', nonce: pending.nonce, body: pending.body });
    }
    this.error = ''; this.contentVersion++; this.notify();
  }
  merge(values) {
    const records = new Map(this.messages.map(value => [value.id, value]));
    for (const value of values) {
      records.set(value.id, value);
      if (value.clientId === this.clientId) this.pending.delete(value.nonce);
    }
    this.messages = [...records.values()].sort((a, b) => a.id - b.id).slice(-chatLimits.cached);
    if (records.size > chatLimits.cached) this.more = true;
    this.contentVersion++;
  }
  receive(value) {
    if (!value || typeof value.type !== 'string') throw Error('Invalid chat event.');
    if (value.type === 'welcome' || value.type === 'reset') {
      const data = snapshot(value);
      this.messages = []; this.merge(data.messages); this.more = !!data.more; this.historyVersion = data.historyVersion;
      this.resetEpoch++; this.error = '';
    } else if (value.type === 'profile') {
      const joining = this.state !== 'online'; this.timers.clearTimeout(this.connectTimer);
      this.name = chatName(value.name); this.saveProfile(); this.state = 'online'; this.attempt = 0; this.error = '';
      if (joining) this.retryPending();
    } else if (value.type === 'message' || value.type === 'ack') {
      const record = message(value.message), fresh = !this.messages.some(existing => existing.id === record.id);
      this.merge([record]);
      if (fresh && record.clientId !== this.clientId) this.unread++;
    } else if (value.type === 'presence') {
      if (!Number.isInteger(value.count) || value.count < 0 || value.count > chatLimits.connections) throw Error('Invalid room count.');
      this.online = value.count;
    } else if (value.type === 'error') {
      this.error = String(value.error ?? 'Message was not confirmed.').slice(0, 160);
      const pending = this.pending.get(value.nonce); if (pending) { pending.status = 'failed'; this.contentVersion++; }
    }
    this.notify();
  }
  async history(before = null) {
    const generation = this.generation, epoch = this.resetEpoch, controller = new AbortController();
    this.requests.add(controller);
    const url = new URL('history', this.url); if (before !== null) url.searchParams.set('before', String(before));
    try {
      const response = await this.fetch(url.href, { signal: controller.signal, credentials: 'omit', cache: 'no-store' });
      if (!response.ok) throw Error('History is unavailable. Try again shortly.');
      const data = snapshot(await response.json());
      if (this.disposed || generation !== this.generation || epoch !== this.resetEpoch) return null;
      if (this.historyVersion !== null && data.historyVersion !== this.historyVersion) {
        this.error = 'History changed. Refreshing…'; this.reconnect(); return null;
      }
      return data;
    } finally { this.requests.delete(controller); }
  }
  markRead() { this.unread = 0; }
  dispose() { this.disposed = true; this.active = false; this.stop(); this.events?.removeEventListener('online', this.onOnline); this.events?.removeEventListener('storage', this.onStorage); }
}
