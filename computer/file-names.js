// File-safe local timestamps. The document keeps its creation time across saves.
export function fileTimestamp(value = Date.now()) {
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) throw new Error('Invalid file creation time.');
  const pad = (n, width = 2) => String(n).padStart(width, '0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}-${pad(d.getMilliseconds(),3)}`;
}
export const documentFileName = (app, extension, created = Date.now()) => `${app} ${fileTimestamp(created)}${extension}`;
export function readShortcut(text) {
  if (typeof text !== 'string' || text.length > 4096) return null;
  try {
    const value = JSON.parse(text);
    if (value?.version !== 1 || value.type !== 'desktop-shortcut') return null;
    if (typeof value.targetId === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(value.targetId)) return { targetId:value.targetId };
    if (typeof value.app === 'string' && /^[a-z][a-z0-9-]{0,60}$/.test(value.app)) return { app:value.app };
  } catch {}
  return null;
}
