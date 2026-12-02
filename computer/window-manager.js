import { shadowSpan, windowShadowOpacity } from "../src/shadows.js";

export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1));
export const inside = (r, p) => !!p && p.x >= r.x && p.y >= r.y && p.x < r.x + r.width && p.y < r.y + r.height;
export class WindowManager {
  constructor(area, { now = () => performance.now(), reducedMotion = false } = {}) {
    this.area = area; this.now = now; this.reducedMotion = reducedMotion;
    this.windows = []; this.serial = 0; this.z = 0; this.focused = null;
  }
  fit(rect) {
    const width = clamp(Math.round(rect.width), Math.min(25, this.area.width), this.area.width);
    const height = clamp(Math.round(rect.height), Math.min(10, this.area.height), this.area.height);
    return { x: clamp(Math.round(rect.x), this.area.x, this.area.x + this.area.width - width), y: clamp(Math.round(rect.y), this.area.y, this.area.y + this.area.height - height), width, height };
  }
  setArea(area) {
    this.area = area;
    for (const win of this.windows) {
      win.bounds = win.maximized ? { ...area } : this.fit(win.bounds);
      if (win.restoreBounds) win.restoreBounds = this.fit(win.restoreBounds);
      if (win.transition?.kind === "rect") win.transition = null;
    }
  }
  create(app, data = {}, { bounds, source, animate = true, title } = {}) {
    if (this.windows.length >= 18) throw new Error("Close a window before opening another (18 maximum).");
    const i = this.windows.length;
    const win = { id: "w" + ++this.serial, app, data, title: title ?? app, bounds: this.fit(bounds ?? { x: this.area.x + 15 + i * 4, y: this.area.y + 3 + i * 2, width: 76, height: 25 }), z: ++this.z, minimized: false, maximized: false, visibility: animate && !this.reducedMotion ? 0 : 1, source, transition: null };
    this.windows.push(win); this.focused = win.id;
    if (animate && !this.reducedMotion) win.transition = { kind: "visibility", style: "opening", from: 0, to: 1, start: this.now() + 180, duration: 350 };
    return win;
  }
  focus(win) { if (!win) return; win.z = ++this.z; this.focused = win.id; }
  value(win, now = this.now()) {
    const t = win.transition;
    if (!t || t.kind !== "visibility") return win.visibility;
    return mix(t.from, t.to, ease((now - t.start) / t.duration));
  }
  minimize(win, source, style = "genie") {
    win.visibility = this.value(win); win.source = source ?? win.source;
    win.transition = this.reducedMotion ? null : { kind: "visibility", style, from: win.visibility, to: 0, start: this.now(), duration: Math.max(80, 480 * win.visibility) };
    if (this.reducedMotion) { win.visibility = 0; win.minimized = true; }
    this.nextFocus(win);
  }
  restore(win, source, style = "genie") {
    win.visibility = this.value(win); win.minimized = false; win.source = source ?? win.source;
    win.transition = this.reducedMotion ? null : { kind: "visibility", style, from: win.visibility, to: 1, start: this.now(), duration: Math.max(80, 480 * (1 - win.visibility)) };
    if (this.reducedMotion) win.visibility = 1;
    this.focus(win);
  }
  maximize(win) {
    const from = this.rect(win);
    if (!win.maximized) { win.restoreBounds = { ...win.bounds }; win.bounds = { ...this.area }; }
    else win.bounds = this.fit(win.restoreBounds ?? win.bounds);
    win.maximized = !win.maximized;
    win.transition = this.reducedMotion ? null : { kind: "rect", from, start: this.now(), duration: 220 };
    this.focus(win);
  }
  rect(win, now = this.now()) {
    const t = win.transition;
    if (t?.kind !== "rect") return win.bounds;
    const f = ease((now - t.start) / t.duration);
    return Object.fromEntries(Object.keys(win.bounds).map(k => [k, mix(t.from[k], win.bounds[k], f)]));
  }
  tick(now = this.now()) {
    for (const w of this.windows) {
      const t = w.transition;
      if (!t || now < t.start + t.duration) continue;
      if (t.kind === "visibility") { w.visibility = t.to; w.minimized = t.to === 0; }
      w.transition = null;
    }
  }
  nextFocus(except) { this.focused = this.ordered().filter(w => w !== except && !w.minimized && w.transition?.to !== 0).at(-1)?.id ?? null; }
  close(win) { this.windows = this.windows.filter(w => w !== win); if (this.focused === win.id) this.nextFocus(win); }
  ordered() { return [...this.windows].sort((a, b) => a.z - b.z); }
  get active() { return this.windows.find(w => w.id === this.focused); }
  get animating() { return this.windows.some(w => w.transition); }
}

// Inverse sampling maps a window's cell array into strips in the final Buffer.
export function compositeWindow(output, source, rect, target, visibility = 1, style = "scale", clip = null, shadow = null) {
  const m = 1 - visibility;
  const slide = style === "genie" ? ease((m - 0.18) / 0.82) : ease(m);
  const bend = style === "genie" ? ease(m / 0.62) : ease(m);
  const y0 = mix(rect.y, target.y, slide), h = Math.max(0.1, mix(rect.height, target.height, slide));
  const top = Math.max(0, Math.ceil(y0), clip?.y ?? 0), bottom = Math.min(output.height, Math.ceil(y0 + h), clip ? clip.y + clip.height : Infinity);
  const strips = [];
  for (let y = top; y < bottom; y++) {
    const v = clamp((y + 0.5 - y0) / h, 0, 0.999999);
    const narrow = style === "genie" ? bend * (slide + (1 - slide) * ease(v)) : bend;
    const width = Math.max(0.1, mix(rect.width, target.width, narrow));
    const center = mix(rect.x + rect.width / 2, target.x + target.width / 2, narrow);
    const left = center - width / 2;
    strips.push({ y, v, left, width });
  }
  // Only shade the offset silhouette outside this opaque window. Most of the
  // old shadow footprint was immediately overwritten by the image below.
  const opacity = typeof shadow === "number" ? shadow : shadow ? windowShadowOpacity : 0;
  if (opacity > 0) for (let i = 0; i < strips.length; i++) {
    const { y, left, width } = strips[i], next = strips[i + 1];
    const start = Math.ceil(left) + 1, end = Math.ceil(left + width) + 1;
    if (!next) shadowSpan(output, start, end, y + 1, clip, opacity);
    else {
      const coveredStart = Math.ceil(next.left), coveredEnd = Math.ceil(next.left + next.width);
      shadowSpan(output, start, Math.min(end, coveredStart), y + 1, clip, opacity);
      shadowSpan(output, Math.max(start, coveredEnd), end, y + 1, clip, opacity);
    }
  }
  for (const { y, v, left, width } of strips) {
    const start = Math.max(0, Math.ceil(left), clip?.x ?? 0), end = Math.min(output.width, Math.ceil(left + width), clip ? clip.x + clip.width : Infinity);
    for (let x = start; x < end; x++) {
      const u = clamp((x + 0.5 - left) / width, 0, 0.999999);
      const p = source.get(Math.floor(u * source.width), Math.floor(v * source.height));
      if (p) output.set(x, y, p.c, p.color, p.backgroundColor);
    }
  }
}
