// Plain-text help uses the same character measurements as the rest of the UI.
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
  const width = Math.min(62, cols - 2), lines = wrapHelp(text, width - 4);
  const height = Math.min(rows - 2, Math.max(6, Math.min(30, lines.length + 4))), bodyHeight = height - 4;
  const maxScroll = Math.max(0, lines.length - bodyHeight);
  return { x: Math.floor((cols - width) / 2), y: Math.max(1, Math.floor((rows - height) / 2)), width, height,
    lines, bodyHeight, maxScroll, scroll: Math.max(0, Math.min(maxScroll, Math.round(Number.isNaN(scroll) ? 0 : scroll))) };
}
export const navigationHelp = "Wheel pans. Ctrl/Command/Alt+wheel or pinch zooms around the pointer. Space+drag or middle-drag pans. + and - zoom; Home centers the view. Character size in View changes the stage grid separately from zoom.";
