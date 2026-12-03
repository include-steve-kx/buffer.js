const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const resizeDirections = Object.freeze(["n", "ne", "e", "se", "s", "sw", "w", "nw"]);
export const resizeCursor = direction => ({ n: "resize-y", s: "resize-y", e: "resize-x", w: "resize-x", ne: "resize-nesw", sw: "resize-nesw", nw: "resize-nwse", se: "resize-nwse" })[direction];
const inside = (rect, point) => point && rect && point.x >= rect.x && point.y >= rect.y && point.x < rect.x + rect.width && point.y < rect.y + rect.height;

export function topWindowAt(windows, point, geometry = win => win.bounds) {
  return [...windows].reverse().find(win => inside(geometry(win), point)) ?? null;
}

// Frame sides and corners occupy real character cells. Thin top/bottom strips
// share a row with the title/footer controls without stealing their centers.
export function windowResizeDirection(rect, point, cellHeight) {
  if (!point || !rect) return null;
  const x = (point.fx ?? point.x + .5) - rect.x, y = (point.fy ?? point.y + .5) - rect.y;
  if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null;
  const left = x < 1, right = x >= rect.width - 1;
  if (y < 1 && (left || right)) return left ? "nw" : "ne";
  if (y >= rect.height - 1 && (left || right)) return left ? "sw" : "se";
  if (left || right) return left ? "w" : "e";
  const strip = Math.min(.4, 4 / cellHeight);
  if (y < strip) return "n";
  if (y >= rect.height - strip) return "s";
  return null;
}

export function windowPointerRegion(region, rect, win, point, cellHeight) {
  const direction = windowResizeDirection(rect, point, cellHeight) ?? (region?.resizeWindow ? "se" : null);
  if (!direction) return region;
  return { id: win.id + "-resize-" + direction, label: "Resize " + win.title, x: point.x, y: point.y, width: 1, height: 1,
    win, window: win, resizeWindow: win, resizeDirection: direction, cursor: resizeCursor(direction), block: true };
}

// Opposite edges stay fixed, including at minimum size and desktop boundaries.
export function resizeWindowBounds(bounds, direction, dx, dy, area, minWidth = 25, minHeight = 10) {
  if (!resizeDirections.includes(direction) || ![dx, dy].every(Number.isFinite)) return { ...bounds };
  let left = bounds.x, top = bounds.y, right = left + bounds.width, bottom = top + bounds.height;
  const width = Math.min(minWidth, area.width), height = Math.min(minHeight, area.height);
  if (direction.includes("w")) left = clamp(Math.round(bounds.x + dx), area.x, right - width);
  if (direction.includes("e")) right = clamp(Math.round(bounds.x + bounds.width + dx), left + width, area.x + area.width);
  if (direction.includes("n")) top = clamp(Math.round(bounds.y + dy), area.y, bottom - height);
  if (direction.includes("s")) bottom = clamp(Math.round(bounds.y + bounds.height + dy), top + height, area.y + area.height);
  return { x: left, y: top, width: right - left, height: bottom - top };
}
