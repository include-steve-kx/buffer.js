import { allCreativeApps } from "./creative/catalog.js";
// Small and expanded designs are authored separately: sampling text loses edges.
export const appIcons = {
  files: [" __\n|__]", " .--.\n |  |___\n |      |\n |______|"],
  code: ["{;}\n</>", " .------.\n | {  } |\n |  ;   |\n '------'"],
  terminal: [".__.\n|>_|", " .------.\n | >_   |\n |      |\n '------'"],
  draw: [" /\n/_", "     / /\n   / /\n /_/\n '"],
  effects: [".*.\n*@*", "   .*.\n .* @ *.\n  * . *\n   '*'"],
  settings: ["-o-\n-o-", " .-----.\n |--o--|\n |-o---|\n '-----'"],
  launcher: ["ooo\nooo", " [] [] []\n\n [] [] []\n [] [] []"],
  calculator: ["12+\n34=", " .-----.\n |  42 |\n |12 +-| \n |34 = |"],
  graph: [" /|\n/_|", "    |  /\n  . | /\n ---+---\n /  |"],
  calendar: ["[12]\n[__]", " .-||--.\n | NOV |\n | 29  |\n '-----'"],
  notebook: ["|==|\n|__|", " .----.\n | == |\n | == |\n |____|"],
  music: ["|\\\no o", "    __\n   |  |\n   |  |\n  (o)(o)"],
  clock: ["(12)\n(6 )", "  .---.\n /  |  \\\n |  +--|\n '-----'"],
  photobooth: ["[o]\n|_|", " .--o--.\n | (O) |\n |_____|\n   |_|"],
  playroom: [">*\n[]", " .-----.\n | > * |\n | []  |\n '-----'"],
};
for (const app of allCreativeApps) {
  const lines = app.icon.split("\n");
  appIcons[app.id] = [app.icon, lines.flatMap(line => [line.replace(/./g, "$&$&"), line.replace(/./g, "$&$&")]).join("\n")];
}
export const pinnedApps = ["launcher", "files", "code", "terminal", "draw", "effects", "settings"];
export function dockGeometry(apps, cols, rows, page = 0, hovered = null) {
  const capacity = Math.max(1, Math.floor((cols - 9) / 9)), pages = Math.ceil(apps.length / capacity);
  page = Math.max(0, Math.min(page, pages - 1));
  const items = apps.slice(page * capacity, (page + 1) * capacity), nav = pages > 1 ? 6 : 0;
  const hot = items.some(a => a.id === hovered), width = Math.min(cols, items.length * 9 + 2 + nav + (hot ? 1 : 0));
  const x = Math.floor((cols - width) / 2), height = hot ? 7 : 5, y = rows - height;
  let next = x + 1 + (nav ? 3 : 0);
  const slots = items.map(app => { const expanded = app.id === hovered, iconHeight = expanded ? 4 : 2, slot = { app, x: next, y: rows - iconHeight - 2, width: expanded ? 9 : 8, height: iconHeight + 1, iconHeight, captionY: rows - 2, expanded }; next += expanded ? 10 : 9; return slot; });
  return { x, y, width, height, items, slots, page, pages, capacity };
}
