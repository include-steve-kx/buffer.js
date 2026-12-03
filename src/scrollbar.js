const finite = (v, fallback = 0) => Number.isFinite(v) ? v : fallback;
export const scrollClamp = (value, max) => Math.max(0, Math.min(Math.max(0, finite(max)), Math.round(value === Infinity ? max : finite(value))));

// Scrollbars share a finite content/view model; canvas camera zoom is separate.
export function scrollLayout(rect, measure, { horizontal = true, vertical = true } = {}) {
  const width = Math.max(0, Math.floor(rect.width)), height = Math.max(0, Math.floor(rect.height));
  let xBar = false, yBar = false, content;
  const size = () => ({ width: Math.max(0, width - (yBar ? 2 : 0)), height: Math.max(0, height - (xBar ? 1 : 0)) });
  for (let i = 0; i < 3; i++) {
    const view = size(); content = measure(view.width, view.height);
    const nextY = yBar || vertical && width > 2 && height > 1 && finite(content.height) > view.height;
    const nextX = xBar || horizontal && height > 1 && width > 1 && finite(content.width) > view.width;
    if (nextX === xBar && nextY === yBar) break;
    xBar = nextX; yBar = nextY;
  }
  const view = size(); content = measure(view.width, view.height);
  content = { ...content, width: Math.max(0, Math.ceil(finite(content.width))), height: Math.max(0, Math.ceil(finite(content.height))) };
  return { rect: { x: rect.x, y: rect.y, ...view }, content,
    maxX: Math.max(0, content.width - view.width), maxY: Math.max(0, content.height - view.height),
    xBar: xBar ? { x: rect.x, y: rect.y + view.height, width: view.width, height: 1 } : null,
    yBar: yBar ? { x: rect.x + view.width, y: rect.y, width: 2, height: view.height } : null };
}
export function scrollbarGeometry(length, viewport, content, position, axis = "y") {
  length = Math.max(0, Math.floor(finite(length)));
  viewport = Math.max(0, finite(viewport)); content = Math.max(0, finite(content));
  const max = Math.max(0, finite(content) - Math.max(0, finite(viewport))), value = scrollClamp(position, max);
  const arrow = length >= (axis === "x" ? 6 : 4) ? axis === "x" ? 2 : 1 : 0;
  const track = Math.max(0, length - arrow * 2);
  const thumb = max ? Math.min(Math.max(1, track - 1), track, Math.max(axis === "x" ? 3 : 2, Math.round(track * Math.max(0, viewport) / Math.max(1, content)))) : track;
  const travel = Math.max(0, track - thumb), start = arrow + (max ? Math.round(travel * value / max) : 0);
  return { length, arrow, track, thumb, travel, start, max, value, viewport, page: Math.max(1, viewport - 1), axis };
}
export function scrollbarPart(geometry, coordinate) {
  const g = geometry;
  if (coordinate < 0 || coordinate >= g.length) return null;
  if (g.arrow && coordinate < g.arrow) return "decrease";
  if (g.arrow && coordinate >= g.length - g.arrow) return "increase";
  if (coordinate < g.start) return "before";
  if (coordinate >= g.start + g.thumb) return "after";
  return "thumb";
}
export function scrollbarKey(key, geometry, shift = false) {
  const g = geometry;
  if (key === "Home") return 0;
  if (key === "End") return g.max;
  if (key === "PageUp" || key === " " && shift) return g.value - g.page;
  if (key === "PageDown" || key === " " && !shift) return g.value + g.page;
  if (key === "ArrowUp" || key === "ArrowLeft") return g.value - 1;
  if (key === "ArrowDown" || key === "ArrowRight") return g.value + 1;
  return null;
}
export function thumbDragValue(geometry, initialValue, delta) {
  return scrollClamp(initialValue + (geometry.travel ? delta / geometry.travel * geometry.max : 0), geometry.max);
}
export function trackJumpValue(geometry, coordinate) {
  return scrollClamp(geometry.travel ? (coordinate - geometry.arrow - geometry.thumb / 2) / geometry.travel * geometry.max : 0, geometry.max);
}
