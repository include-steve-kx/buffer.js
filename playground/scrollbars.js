import { scrollLayout, scrollClamp, scrollbarGeometry, scrollbarPart, scrollbarKey, thumbDragValue, trackJumpValue } from "../src/scrollbar.js";
import { wheelPixels } from "../src/view-gestures.js";

const intersection = (a, b) => {
  if (!a) return b;
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  return { x, y, width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x), height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y) };
};
export const scrollViewportId = id => "grid-viewport-" + id.replace(/[^a-z0-9-]/gi, "-");

// Painting and hit regions use the same geometry. No visible native scrollbar.
export function scrollPane(ui, id, label, rect, options, paint) {
  const layout = scrollLayout(rect, options.measure, options), models = {};
  for (const axis of ["x", "y"]) {
    if (axis === "x" && options.horizontal === false || axis === "y" && options.vertical === false) continue;
    const max = layout[axis === "x" ? "maxX" : "maxY"], raw = options.get(axis), value = scrollClamp(raw, max);
    if (raw !== value) options.set(axis, value);
    models[axis] = { axis, id: id + "-" + axis, max, viewport: layout.rect[axis === "x" ? "width" : "height"], content: layout.content[axis === "x" ? "width" : "height"],
      get: () => scrollClamp(options.get(axis), max), set(value) {
        const next = scrollClamp(value, max); if (next === this.get()) return false;
        options.set(axis, next); ui.invalidate?.(); return true;
      } };
  }
  const previousClip = ui.clip, previousScope = ui.scrollScope, previousOwner = ui.scrollOwner;
  const descriptor = { id, models, parent: previousScope, primary: !!options.primary, label, owner: options.owner ?? previousOwner };
  ui.clip = intersection(previousClip, layout.rect);
  ui.region(id + "-view", label, layout.rect.x, layout.rect.y, layout.rect.width, layout.rect.height, null, { block: true, scrollView: descriptor, scrollParentId: id, window: descriptor.owner });
  ui.scrollScope = id; ui.scrollOwner = descriptor.owner;
  try { paint(layout.rect, { x: models.x?.get() ?? 0, y: models.y?.get() ?? 0 }, layout.content, models); }
  finally { ui.clip = previousClip; ui.scrollScope = previousScope; ui.scrollOwner = previousOwner; }
  for (const axis of ["x", "y"]) {
    const bar = layout[axis + "Bar"], model = models[axis]; if (!bar || !model || model.max <= 0) continue;
    paintScrollbar(ui, bar, model, descriptor);
  }
  return { ...layout, models, descriptor };
}
function paintScrollbar(ui, rect, model, pane) {
  const axis = model.axis, g = scrollbarGeometry(rect[axis === "x" ? "width" : "height"], model.viewport, model.content, model.get(), axis);
  const pointer = ui.pointer, coordinate = pointer ? (axis === "x" ? pointer.x - rect.x : pointer.y - rect.y) : -1;
  const inside = pointer && pointer.x >= rect.x && pointer.x < rect.x + rect.width && pointer.y >= rect.y && pointer.y < rect.y + rect.height;
  const hot = inside ? scrollbarPart(g, coordinate) : null, t = ui.theme;
  ui.fill(rect.x, rect.y, rect.width, rect.height, ":", t.ink, t.panel);
  const piece = (start, length, char, active = false, thumb = false, disabled = false) => {
    const r = axis === "x" ? { x: rect.x + start, y: rect.y, width: length, height: rect.height } : { x: rect.x, y: rect.y + start, width: rect.width, height: length };
    const bg = active && !disabled ? t.selected : thumb ? t.ink : t.panel, fg = disabled ? t.muted : active || thumb ? t.panel : t.ink;
    ui.fill(r.x, r.y, r.width, r.height, " ", fg, bg);
    if (char) ui.text(r.x + Math.floor((r.width - 1) / 2), r.y + Math.floor((r.height - 1) / 2), char, fg, bg, r.width);
  };
  if (g.arrow) { piece(0, g.arrow, axis === "x" ? "<" : "^", hot === "decrease", false, g.value === 0); piece(g.length - g.arrow, g.arrow, axis === "x" ? ">" : "v", hot === "increase", false, g.value === g.max); }
  piece(g.start, g.thumb, axis === "x" ? ":" : "=", hot === "thumb" || ui.focus === model.id, true);
  const region = ui.region(model.id, pane.label + (axis === "x" ? " horizontal" : " vertical") + " scrollbar", rect.x, rect.y, rect.width, rect.height, () => {}, {
    scrollbar: { model, geometry: g, pane, originX: 0, originY: 0 }, current: model.get(), min: 0, max: model.max, cursor: "arrow",
    window: pane.owner,
  });
  if (region) { region.scrollbar.originX = rect.x - region.x; region.scrollbar.originY = rect.y - region.y; }
}

export class GridScrollbars {
  constructor({ stage, ui, point, changed, beforeStart = () => {}, beforeScroll = () => {}, blocked = () => false, cellWidth, cellHeight }) {
    Object.assign(this, { stage, ui, point, changed, beforeStart, beforeScroll, blocked, cellWidth, cellHeight });
    this.events = new AbortController(); this.wheelRemainders = new Map();
    const listen = (target, type, fn, options = {}) => target.addEventListener(type, fn, { ...options, signal: this.events.signal });
    listen(stage, "pointerdown", e => this.down(e), { capture: true });
    listen(stage, "pointermove", e => this.move(e), { capture: true });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) listen(stage, type, e => this.up(e), { capture: true });
    listen(stage, "wheel", e => this.wheel(e), { capture: true, passive: false });
    listen(stage, "keydown", e => this.key(e), { capture: true });
    listen(window, "blur", () => this.cancel()); listen(window, "resize", () => this.cancel());
    listen(document, "visibilitychange", () => { if (document.hidden) this.cancel(); });
  }
  consume(e) { e.preventDefault(); e.stopImmediatePropagation(); }
  find(id) { return this.ui().regions.find(r => r.id === id); }
  bar(region) {
    const b = region?.scrollbar; if (!b) return null;
    const g = scrollbarGeometry(b.geometry.length, b.model.viewport, b.model.content, b.model.get(), b.model.axis);
    return { region, model: b.model, geometry: g, origin: b.model.axis === "x" ? region.x + b.originX : region.y + b.originY };
  }
  coordinate(bar, point) { return (bar.model.axis === "x" ? point.fx ?? point.x : point.fy ?? point.y) - bar.origin; }
  hit(bar, point) {
    const r = bar.region;
    return point && point.x >= r.x && point.x < r.x + r.width && point.y >= r.y && point.y < r.y + r.height ? scrollbarPart(bar.geometry, this.coordinate(bar, point)) : null;
  }
  step(bar, part) { return bar.model.set(bar.model.get() + (part === "decrease" || part === "before" ? -1 : 1) * (part === "before" || part === "after" ? bar.geometry.page : 1)); }
  focus(region) { this.beforeStart(region); this.ui().focus = region.id; this.stage.focus({ preventScroll: true }); this.changed(); }
  down(e) {
    if (this.active) { this.consume(e); return; }
    if (this.blocked() || e.button !== 0) return;
    const point = this.point(e.clientX, e.clientY, e), region = point && this.ui().hit(point.x, point.y), bar = this.bar(region);
    if (!bar) return;
    this.consume(e); this.focus(region);
    const coordinate = this.coordinate(bar, point), part = this.hit(bar, point);
    this.active = { id: region.id, pointerId: e.pointerId, part, point, initialValue: bar.model.get(), startValue: bar.model.get(), coordinate, signature: this.signature(bar) };
    if (e.altKey && (part === "before" || part === "after")) { bar.model.set(trackJumpValue(bar.geometry, coordinate)); Object.assign(this.active, { part: "thumb", startValue: bar.model.get() }); }
    else if (part !== "thumb" && this.step(bar, part)) this.schedule(350);
    try { this.stage.setPointerCapture(e.pointerId); } catch {}
    this.changed();
  }
  signature(bar) { return [bar.origin, bar.geometry.length, bar.model.max, bar.model.viewport].join(":"); }
  move(e) {
    const a = this.active; if (!a) return;
    if (a.pointerId !== e.pointerId) { this.consume(e); return; }
    this.consume(e); a.point = this.point(e.clientX, e.clientY, e);
    const bar = this.bar(this.find(a.id)); if (!bar || !a.point) return;
    if (a.part === "thumb") {
      const coordinate = this.coordinate(bar, a.point), signature = this.signature(bar);
      if (signature !== a.signature) Object.assign(a, { signature, coordinate, startValue: bar.model.get() });
      bar.model.set(thumbDragValue(bar.geometry, a.startValue, coordinate - a.coordinate));
    } else if (!this.timer && this.hit(bar, a.point) === a.part) this.schedule(350);
    this.changed();
  }
  schedule(delay) { clearTimeout(this.timer); this.timer = setTimeout(() => this.repeat(), delay); }
  repeat() {
    this.timer = null;
    const a = this.active, bar = a && this.bar(this.find(a.id)); if (!bar) { this.cancel(); return; }
    if (a.part === "thumb" || this.hit(bar, a.point) !== a.part || !this.step(bar, a.part)) return;
    this.schedule(70);
  }
  up(e) { if (!this.active) return; this.consume(e); if (this.active.pointerId === e.pointerId) this.cancel(); }
  cancel() {
    clearTimeout(this.timer); const a = this.active; this.active = null;
    if (a && this.stage.hasPointerCapture(a.pointerId)) this.stage.releasePointerCapture(a.pointerId);
    if (a) this.changed();
  }
  refresh() { if (this.active && !this.find(this.active.id)?.scrollbar) this.cancel(); }
  key(e) {
    if (e.key === "Escape" && this.active) { const bar = this.bar(this.find(this.active.id)); bar?.model.set(this.active.initialValue); this.cancel(); this.consume(e); return; }
    if (e.key === "Tab") { this.cancel(); return; }
    if (this.blocked() || e.ctrlKey || e.metaKey || e.altKey) return;
    const bar = this.bar(this.find(this.ui().focus)); if (!bar) return;
    const value = scrollbarKey(e.key, bar.geometry, e.shiftKey); if (value === null) return;
    this.consume(e); bar.model.set(value);
    if (this.active?.part === "thumb") Object.assign(this.active, { startValue: bar.model.get(), coordinate: this.coordinate(bar, this.active.point) });
    this.changed();
  }
  wheel(e) {
    if (this.active) { this.consume(e); return; }
    if (this.blocked()) return;
    const point = this.point(e.clientX, e.clientY, e), region = point && this.ui().hit(point.x, point.y); if (!region) return;
    if (region.viewport && !region.scrollbar) return;
    const delta = wheelPixels(e, this.stage.clientHeight), bar = this.bar(region);
    let pane = bar?.region.scrollbar.pane ?? (region.scrollParentId && this.find(region.scrollParentId + "-view")?.scrollView);
    if (!pane) return;
    this.beforeScroll();
    this.consume(e);
    const pixels = { x: delta.x, y: delta.y };
    if (e.shiftKey && !pixels.x) { pixels.x = pixels.y; pixels.y = 0; }
    if (bar?.model.axis === "x" && !pixels.x) { pixels.x = pixels.y; pixels.y = 0; }
    const visited = new Set();
    while (pane && !visited.has(pane.id)) {
      visited.add(pane.id); let moved = false, available = false;
      for (const axis of ["x", "y"]) {
        const model = pane.models[axis]; if (!model || !pixels[axis]) continue;
        const key = model.id, remainder = this.wheelRemainders.get(key) ?? 0;
        const previous = Math.sign(remainder) === Math.sign(pixels[axis]) ? remainder : 0;
        available ||= pixels[axis] > 0 ? model.get() < model.max : model.get() > 0;
        const amount = previous + pixels[axis] / Math.max(1, axis === "x" ? this.cellWidth() : this.cellHeight());
        const steps = Math.trunc(amount + Math.sign(amount) * 1e-9); this.wheelRemainders.set(key, amount - steps);
        moved = model.set(model.get() + steps) || moved;
      }
      if (moved || available || bar) break;
      pane = pane.parent && this.find(pane.parent + "-view")?.scrollView;
    }
    if (this.wheelRemainders.size > 256) this.wheelRemainders.clear();
    this.changed();
  }
  dispose() { this.cancel(); this.events.abort(); this.wheelRemainders.clear(); }
}
