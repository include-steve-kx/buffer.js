// Plain-text help uses the same character measurements as the rest of the UI.
import { scrollLayout } from "./scrollbar.js";
export function wrapHelp(text, width) {
  width = Math.max(1, Math.floor(width));
  const lines = [];
  for (const paragraph of String(text).replace(/\r\n?/g, "\n").split("\n")) {
    if (!paragraph.trim()) { lines.push(""); continue; }
    let line = "";
    for (let word of paragraph.trim().split(/\s+/)) {
      if (line && line.length + word.length + 1 > width) { lines.push(line); line = ""; }
      while (word.length > width) { lines.push(word.slice(0, width)); word = word.slice(width); }
      if (word) line += (line ? " " : "") + word;
    }
    if (line) lines.push(line);
  }
  return lines;
}
export function helpLayout(text, cols, rows, scroll = 0) {
  if (cols < 14 || rows < 8) return null;
  const width = Math.min(62, cols - 2), initial = wrapHelp(text, width - 4);
  const height = Math.min(rows - 2, Math.max(6, Math.min(30, initial.length + 4))), bodyHeight = height - 4;
  const x = Math.floor((cols - width) / 2), y = Math.max(1, Math.floor((rows - height) / 2));
  const paneRect = { x: x + 2, y: y + 2, width: width - 4, height: bodyHeight };
  const pane = scrollLayout(paneRect, width => ({ width, height: wrapHelp(text, width).length }), { horizontal: false });
  const lines = wrapHelp(text, pane.rect.width), maxScroll = pane.maxY;
  return { x, y, width, height, paneRect, viewportWidth: pane.rect.width,
    lines, bodyHeight, maxScroll, scroll: Math.max(0, Math.min(maxScroll, Math.round(Number.isNaN(scroll) ? 0 : scroll))) };
}
export const navigationHelp = "Wheel pans. Ctrl/Command/Alt+wheel or pinch zooms around the pointer. Space+drag or middle-drag pans. + and - zoom; Home centers the view. Character size in View changes the stage grid separately from zoom.";
export const scrollbarHelp = "Use the wheel over content or drag its scrollbar thumb. The thumb shows how much fits. Click or hold an arrow to move one line; click or hold the track to move a page. Alt/Option-click the track to jump there. Shift+wheel scrolls sideways. Click a scrollbar, then use arrows, Page Up/Down, Home/End or Space/Shift+Space. Escape cancels a drag. Canvas wheel gestures still pan and zoom.";
