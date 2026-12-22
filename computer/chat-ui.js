import { chatLimits } from '../shared/chat-protocol.js';
import { scrollPane } from '../src/ui/scrollbars.js';

const views = new WeakMap();
function wrap(value, width) {
  const lines = [];
  for (const line of String(value).split('\n')) {
    const chars = [...line];
    if (!chars.length) lines.push('');
    for (let at = 0; at < chars.length; at += width) lines.push(chars.slice(at, at + width).join(''));
  }
  return lines;
}
function buildLines(messages, pending, width) {
  const lines = [];
  for (const m of messages) {
    const time = new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    lines.push({ key: m.id + ':header', text: `${m.name}  ${time}`, header: true, message: m });
    wrap(m.body, Math.max(1, width - 1)).forEach((text, index) => lines.push({ key: `${m.id}:${index}`, text: ' ' + text, message: m }));
    lines.push({ key: m.id + ':gap', text: '' });
  }
  for (const m of pending) {
    lines.push({ key: m.nonce, text: `${m.name}  [${m.status === 'failed' ? 'not sent' : 'sending'}]`, header: true });
    wrap(m.body, Math.max(1, width - 1)).forEach(text => lines.push({ text: ' ' + text })); lines.push({ text: '' });
  }
  return lines;
}
export function renderChat(ctx, win, ui, r) {
  const chat = ctx.chat, d = win.data;
  if (d.epoch !== chat.resetEpoch) { d.epoch = chat.resetEpoch; d.archive = null; d.pageStack = []; d.follow = true; d.loading = false; }
  const inputWidth = Math.max(4, r.width - 13);
  const profile = ui.input(win.id + '-chat-name', 'Nickname', d.nameDraft ?? chat.name, r.x + 5, r.y, inputWidth, value => { d.nameDraft = value; ctx.changed(); }, { maxLength: chatLimits.name });
  // Use the same invisible browser input and character-painted field as other apps.
  if (profile) { profile.onInput = value => { d.nameDraft = value; ctx.changed(); }; profile.chatName = true; profile.maxLength = chatLimits.name; profile.submit = () => rename(); }
  ui.text(r.x, r.y, 'Name');
  const rename = () => { try { chat.setName(d.nameDraft ?? chat.name); d.nameDraft = null; d.error = ''; } catch (error) { d.error = error.message; } ctx.changed(); ctx.persist(); };
  ui.button(win.id + '-chat-rename', 'Set', r.x + r.width - 7, r.y, 7, rename, { tooltip: 'Change your public nickname. Names are not verified identities.' });
  const status = ({ idle: 'Offline', connecting: 'Connecting…', reconnecting: 'Reconnecting…', online: 'Connected' })[chat.state];
  ui.text(r.x, r.y + 1, `${status} · ${chat.online} online`, undefined, undefined, Math.max(1, r.width - 10));
  ui.button(win.id + '-chat-reconnect', 'Retry', r.x + r.width - 9, r.y + 1, 9, () => chat.retryPending(), { tooltip: 'Reconnect or retry unconfirmed messages without sending duplicates.' });
  const records = d.archive?.messages ?? chat.messages, more = d.archive ? d.archive.more : chat.more;
  const requestPage = async (before, newer = false) => {
    if (d.loading) return; d.loading = true; d.error = ''; ctx.changed();
    const epoch = chat.resetEpoch;
    try {
      const page = await chat.history(before);
      if (!page || epoch !== chat.resetEpoch || !ctx.manager.windows.includes(win)) return;
      if (!newer) (d.pageStack ??= []).push(d.archive?.requestedBefore ?? null);
      d.archive = { ...page, requestedBefore: before }; d.follow = false; d.scroll = 0;
    } catch (error) { if (error.name !== 'AbortError') d.error = error.message; }
    finally { d.loading = false; ctx.changed(); }
  };
  ui.button(win.id + '-chat-older', d.loading ? 'Loading…' : 'Older', r.x, r.y + 2, 11, () => requestPage(records[0]?.id), { disabled: !more || !records.length || d.loading, tooltip: 'Read an older page of saved messages.' });
  if (d.archive) ui.button(win.id + '-chat-newer', 'Newer', r.x + 12, r.y + 2, 11, () => {
    const before = d.pageStack?.pop();
    if (before === null || before === undefined) { d.archive = null; d.follow = true; ctx.changed(); }
    else requestPage(before, true);
  }, { disabled: d.loading });
  ui.button(win.id + '-chat-latest', chat.unread ? `Latest ${chat.unread}` : 'Latest', r.x + r.width - 13, r.y + 2, 13, () => { d.archive = null; d.pageStack = []; d.follow = true; chat.markRead(); ctx.changed(); }, { tooltip: 'Return to the live conversation and follow new messages.' });
  const composerHeight = r.height < 13 ? 2 : 3, footer = r.y + r.height - 1, composerY = footer - composerHeight;
  const historyRect = { x: r.x, y: r.y + 4, width: r.width, height: Math.max(1, composerY - r.y - 5) };
  let maximum = 0;
  scrollPane(ui, win.id + '-chat-scroll', 'Messages', historyRect, { primary: true, horizontal: false,
    measure: (width, height) => {
      const old = views.get(win), key = `${d.archive ? 'archive' : chat.contentVersion}:${d.archive?.requestedBefore ?? 'live'}:${width}:${chat.resetEpoch}`;
      if (!old || old.key !== key) {
        const anchor = !d.follow && old?.lines[d.scroll]?.key;
        const lines = buildLines(records, d.archive ? [] : [...chat.pending.values()], width);
        const at = anchor && lines.findIndex(line => line.key === anchor); if (at >= 0) d.scroll = at;
        views.set(win, { key, lines });
      }
      const count = views.get(win).lines.length; maximum = Math.max(0, count - height);
      if (d.follow && !d.archive) d.scroll = maximum;
      return { width, height: Math.max(count, 2) };
    }, get: () => d.scroll ?? 0, set: (axis, value) => { d.scroll = value; d.follow = !d.archive && value >= maximum; },
  }, (view, offset) => {
    const lines = views.get(win)?.lines ?? [];
    if (!lines.length) { ui.text(view.x, view.y, chat.state === 'online' ? 'No messages yet.' : 'Connecting to the public room…', undefined, undefined, view.width); ui.text(view.x, view.y + 1, 'Write the first message below.', undefined, undefined, view.width); }
    for (let y = 0; y < view.height; y++) {
      const line = lines[y + offset.y]; if (!line) continue;
      const own = line.message?.clientId === chat.clientId;
      ui.text(view.x, view.y + y, line.text, line.header && own ? ctx.theme.highlightForeground : undefined, line.header && own ? ctx.theme.highlightBackground : undefined, view.width);
      if (line.message) ui.region(win.id + '-chat-message-' + line.message.id + '-' + y, 'Message from ' + line.message.name, view.x, view.y + y, view.width, 1, null, { block: true, chatMessage: line.message });
    }
  });
  const send = () => {
    try { chat.send(d.draft ?? ''); d.draft = ''; d.follow = true; d.archive = null; d.pageStack = []; d.error = ''; }
    catch (error) { d.error = error.message; }
    ctx.changed(); ctx.persist(); ctx.focusChat?.(win);
  };
  const input = ui.input(win.id + '-chat-compose', 'Message', d.draft ?? '', r.x, composerY, r.width, value => { d.draft = value; d.error = ''; ctx.changed(); }, { multiline: true, height: composerHeight });
  if (input) Object.assign(input, { chatComposer: true, maxLength: chatLimits.bytes, submit: send });
  const error = d.error || chat.error;
  ui.text(r.x, footer, error || `${[...(d.draft ?? '')].length}/${chatLimits.message} · Enter sends`, undefined, undefined, Math.max(1, r.width - 11));
  ui.button(win.id + '-chat-send', 'Send', r.x + r.width - 10, footer, 10, send, { disabled: chat.state !== 'online' || !(d.draft ?? '').trim(), tooltip: 'Send to everyone. Shift+Enter adds a line.' });
}
