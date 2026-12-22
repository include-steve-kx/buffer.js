import { allCreativeApps } from "./creative/catalog.js";
// One full-size source per app. Every smaller size is sampled at render time.
export const appIcons = {
  trash: " .------.\n  | || |\n  | || |\n  '----'",
  files: " .--.\n |  |___\n |      |\n |______|",
  code: " .------.\n | {  } |\n |  ;   |\n '------'",
  terminal: " .------.\n | >_   |\n |      |\n '------'",
  chat: " .------.\n | ...  |\n '---.  |\n      \\_|",
  draw: "     / /\n   / /\n /_/\n '",
  effects: "   .*.\n .* @ *.\n  * . *\n   '*'",
  settings: " .-----.\n |--o--|\n |-o---|\n '-----'",
  launcher: " [] [] []\n\n [] [] []\n [] [] []",
  calculator: " .-----.\n |  42 |\n |12 +-| \n |34 = |",
  graph: "    |  /\n  . | /\n ---+---\n /  |",
  calendar: " .-||--.\n | NOV |\n | 29  |\n '-----'",
  notebook: " .----.\n | == |\n | == |\n |____|",
  music: "    __\n   |  |\n   |  |\n  (o)(o)",
  clock: "  .---.\n /  |  \\\n |  +--|\n '-----'",
  photobooth: " .--o--.\n | (O) |\n |_____|\n   |_|",
  playroom: " .-----.\n | > * |\n | []  |\n '-----'",
};
for (const app of allCreativeApps) appIcons[app.id] = app.icon;
export const pinnedApps = ["launcher", "files", "chat", "code", "terminal", "draw", "effects", "settings", "trash"];
export function dockGeometry(apps, cols, rows, page = 0, hovered = null, magnification = null) {
  const capacity = Math.max(1, Math.floor((cols - 9) / 9)), pages = Math.max(1, Math.ceil(apps.length / capacity));
  page = Math.max(0, Math.min(page, pages - 1));
  const items = apps.slice(page * capacity, (page + 1) * capacity), nav = pages > 1 ? 6 : 0;
  // Reserve the large footprint horizontally. Hover never moves another app's
  // caption or click target out from under the pointer.
  const width = Math.min(cols, items.length * 9 + 2 + nav), x = Math.floor((cols - width) / 2);
  const slots = items.map((app, i) => {
    const value = magnification ? magnification.get(app.id) ?? 0 : Number(app.id === hovered);
    const progress = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
    const scale = .5 + .5 * progress, iconHeight = Math.ceil(4 * scale);
    return { app, x: x + 1 + (nav ? 3 : 0) + i * 9, y: rows - iconHeight - 2,
      width: 9, height: iconHeight + 1, iconHeight, captionY: rows - 2,
      expanded: progress > 0, progress, scale };
  });
  const height = 5 + Math.ceil(2 * Math.max(0, ...slots.map(s => s.progress)));
  return { x, y: rows - height, width, height, items, slots, page, pages, capacity };
}
