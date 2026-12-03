const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const viewportApps = ["draw", "effects", "graph"];
export function restoreCamera(value) {
  return {
    x: Number.isFinite(value?.x) ? clamp(value.x, -1e9, 1e9) : 0,
    y: Number.isFinite(value?.y) ? clamp(value.y, -1e9, 1e9) : 0,
    zoom: Number.isFinite(value?.zoom) ? clamp(value.zoom, .25, 8) : 1,
  };
}
export function viewportPoint(win, sx, sy) {
  const d = win.data, r = d.canvas;
  if (win.app === "graph") return {
    x: d.cx - d.range + sx / Math.max(1, r.width - 1) * d.range * 2,
    y: d.cy + d.range / 2 - sy / Math.max(1, r.height - 1) * d.range,
  };
  const c = d.camera, centered = win.app === "effects";
  return { x: c.x + (sx - (centered ? r.width / 2 : 0)) / c.zoom, y: c.y + (sy - (centered ? r.height / 2 : 0)) / c.zoom };
}
export function viewportZoom(win) { return win.app === "graph" ? 10 / win.data.range : win.data.camera.zoom; }
export function setViewportZoom(win, value, anchor) {
  if (!Number.isFinite(value) || value <= 0 || !win.data.canvas) return;
  const d = win.data, r = d.canvas, p = anchor ?? { x: (r.width - (win.app === "graph" ? 1 : 0)) / 2, y: (r.height - (win.app === "graph" ? 1 : 0)) / 2 };
  const before = viewportPoint(win, p.x, p.y);
  if (win.app === "graph") d.range = clamp(10 / value, .00001, 1e6);
  else d.camera.zoom = clamp(value, .25, 8);
  const after = viewportPoint(win, p.x, p.y), c = win.app === "graph" ? d : d.camera;
  if (win.app === "graph") { c.cx += before.x - after.x; c.cy += before.y - after.y; }
  else { c.x += before.x - after.x; c.y += before.y - after.y; }
}
export function panViewport(win, dx, dy) {
  const d = win.data, r = d.canvas;
  if (!r) return;
  if (win.app === "graph") { d.cx -= dx / Math.max(1, r.width - 1) * d.range * 2; d.cy += dy / Math.max(1, r.height - 1) * d.range; }
  else { d.camera.x -= dx / d.camera.zoom; d.camera.y -= dy / d.camera.zoom; }
}
export function centerViewport(win) {
  if (win.app === "graph") Object.assign(win.data, { cx: 0, cy: 0 });
  else Object.assign(win.data.camera, { x: 0, y: 0 });
}
