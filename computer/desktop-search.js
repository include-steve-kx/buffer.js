import { fileName } from "./filesystem.js";

export const searchShortcutLabel = "Ctrl+Alt+Shift+K";
export function isSearchShortcut(event) {
  return !!(event.ctrlKey && event.altKey && event.shiftKey && !event.metaKey && !event.repeat && !event.isComposing && !event.getModifierState?.("AltGraph") && (event.code === "KeyK" || event.key?.toLowerCase() === "k"));
}

export function desktopSearch(query, apps, entries, actions = []) {
  const words = String(query).trim().toLocaleLowerCase().slice(0, 128).split(/\s+/).filter(Boolean);
  const candidates = apps.map(app => ({ key: "app:" + app.id, kind: "App", title: app.name, detail: app.description ?? "", app: app.id }));
  for (const [path, entry] of entries) if (path !== "/") candidates.push({ key: "file:" + path, kind: entry.type === "dir" ? "Folder" : "File", title: fileName(path), detail: path, path });
  for (const action of actions) candidates.push({ key: "action:" + action.id, kind: "Action", title: action.name, detail: action.description ?? "", action: action.id });
  const phrase = words.join(" ");
  return candidates.map((item, index) => {
    const title = item.title.toLocaleLowerCase(), text = (item.title + " " + item.detail).toLocaleLowerCase();
    if (!words.every(word => text.includes(word))) return null;
    const rank = !words.length ? item.kind === "App" ? 0 : 50 : title === phrase ? 0 : title.startsWith(phrase) ? 10 : words.every(w => title.includes(w)) ? 20 : item.path ? 30 : 40;
    return { ...item, rank, index };
  }).filter(Boolean).sort((a, b) => a.rank - b.rank || a.index - b.index).slice(0, 100);
}

export function menuDateTime(date = new Date()) {
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][date.getDay()];
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][date.getMonth()];
  const time = String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
  return { full: `${day} ${month} ${date.getDate()} ${time}`, compact: `${day} ${date.getMonth() + 1}/${date.getDate()} ${time}`, time };
}

export function menuRightLayout(cols, date = new Date()) {
  const labels = menuDateTime(date), searchWidth = cols >= 55 ? 8 : 3;
  const available = Math.max(0, cols - searchWidth - 4);
  const text = labels.full.length + 2 <= available ? labels.full : labels.compact.length + 2 <= available ? labels.compact : labels.time;
  const clockWidth = Math.min(text.length + 2, available), clockX = cols - searchWidth - clockWidth;
  return { menuEnd: Math.max(0, clockX - 1), clock: { x: clockX, width: clockWidth, text }, search: { x: cols - searchWidth, width: searchWidth } };
}
