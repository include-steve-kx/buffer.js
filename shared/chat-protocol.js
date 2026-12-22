export const chatLimits = Object.freeze({ name: 24, message: 1000, bytes: 4096, lines: 12, page: 50, maxPage: 100, cached: 500, connections: 512 });
const controls = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
export class ChatError extends Error {
  constructor(message, code = 'invalid_message', status = 400, retryAfter = 0) { super(message); Object.assign(this, { code, status, retryAfter }); }
}
export function chatId(value) {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new ChatError('Invalid guest or message ID.');
  return value.toLowerCase();
}
export const guestName = id => 'Guest-' + chatId(id).slice(0, 6).toUpperCase();
export function chatName(value) {
  if (typeof value !== 'string') throw new ChatError('Enter a nickname.');
  const name = value.normalize('NFC').trim();
  if (!name || [...name].length > chatLimits.name || controls.test(name) || /[\r\n\t]/.test(name)) throw new ChatError('Use a nickname of 1–24 characters on one line.');
  return name;
}
export function chatBody(value) {
  if (typeof value !== 'string') throw new ChatError('Enter a message.');
  const body = value.replace(/\r\n?/g, '\n').replace(/\t/g, '  ');
  if (!body.trim()) throw new ChatError('Enter a message.');
  if ([...body].length > chatLimits.message || new TextEncoder().encode(body).length > chatLimits.bytes || body.split('\n').length > chatLimits.lines || controls.test(body))
    throw new ChatError('Messages allow 1,000 characters and 12 lines, without control characters.');
  return body;
}
export function chatCursor(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || String(n) !== String(value)) throw new ChatError('Invalid history position.');
  return n;
}
export function consumeTokens(previous, capacity, period, now) {
  const tokens = Math.min(capacity, (previous?.tokens ?? capacity) + Math.max(0, now - (previous?.at ?? now)) * capacity / period);
  if (tokens < 1) throw new ChatError('Please slow down and try again shortly.', 'rate_limited', 429, Math.ceil((1 - tokens) * period / capacity / 1000));
  return { tokens: tokens - 1, at: now };
}
