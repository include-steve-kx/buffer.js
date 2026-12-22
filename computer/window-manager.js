import { castShadowStrips, windowShadowOpacity, windowShadowRadius } from "../src/shadows.js";

export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1));
export const inside = (r, p) => !!p && p.x >= r.x && p.y >= r.y && p.x < r.x + r.width && p.y < r.y + r.height;
const sameRect = (a, b) => a && b && ["x", "y", "width", "height"].every(key => a[key] === b[key]);
export class WindowManager {
  constructor(area, { now = () => performance.now(), reducedMotion = false } = {}) {
    this.area = area; this.now = now; this.reducedMotion = reducedMotion;
    this.windows = []; this.closing = []; this.serial = 0; this.z = 0; this.focused = null;
  }
  fit(rect) {
    const width = clamp(Math.round(rect.width), Math.min(25, this.area.width), this.area.width);
    const height = clamp(Math.round(rect.height), Math.min(10, this.area.height), this.area.height);
    return { x: clamp(Math.round(rect.x), this.area.x, this.area.x + this.area.width - width), y: clamp(Math.round(rect.y), this.area.y, this.area.y + this.area.height - height), width, height };
  }
  preferred(win) {
    if (!win.maximized && (!win.preferredBounds || !sameRect(win.bounds, win.layoutBounds))) win.preferredBounds = { ...win.bounds };
    return win.preferredBounds ?? win.bounds;
  }
  setArea(area) {
    this.area = area;
    for (const win of this.windows) {
      this.preferred(win);
      win.bounds = win.maximized ? { ...area } : this.fit(win.preferredBounds ?? win.bounds);
      win.layoutBounds = { ...win.bounds };
      if (win.restoreBounds) {
        if (!win.preferredRestoreBounds || !sameRect(win.restoreBounds, win.layoutRestoreBounds)) win.preferredRestoreBounds = { ...win.restoreBounds };
        win.restoreBounds = this.fit(win.preferredRestoreBounds); win.layoutRestoreBounds = { ...win.restoreBounds };
      }
      if (win.transition?.kind === "rect") win.transition = null;
    }
  }
  create(app, data = {}, { bounds, source, animate = true, title } = {}) {
    if (this.windows.length >= 18) throw new Error("Close a window before opening another (18 maximum).");
    const i = this.windows.length;
    const win = { id: "w" + ++this.serial, app, data, title: title ?? app, bounds: this.fit(bounds ?? { x: this.area.x + 15 + i * 4, y: this.area.y + 3 + i * 2, width: 76, height: 25 }), z: ++this.z, minimized: false, maximized: false, visibility: animate && !this.reducedMotion ? 0 : 1, source, transition: null };
    win.preferredBounds = { ...win.bounds }; win.layoutBounds = { ...win.bounds };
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
    if (!win.maximized) {
      if (!sameRect(win.bounds, win.layoutBounds)) win.preferredBounds = { ...win.bounds };
      win.restoreBounds = { ...win.bounds }; win.preferredRestoreBounds = { ...win.preferredBounds };
      win.layoutRestoreBounds = { ...win.restoreBounds }; win.bounds = { ...this.area };
    } else {
      win.preferredBounds = { ...(win.preferredRestoreBounds ?? win.restoreBounds ?? win.bounds) };
      win.bounds = this.fit(win.preferredBounds);
    }
    win.layoutBounds = { ...win.bounds };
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
    this.closing = this.closing.filter(w => {
      if (now < w.transition.start + w.transition.duration) return true;
      w.surface.dispose(); return false;
    });
  }
  nextFocus(except) { this.focused = this.ordered().filter(w => w !== except && !w.minimized && w.transition?.to !== 0).at(-1)?.id ?? null; }
  close(win, { animate = false } = {}) {
    if (!this.windows.includes(win)) return;
    const now = this.now(), visibility = this.value(win, now);
    if (animate && !this.reducedMotion && !win.minimized && visibility > 0 && win.surface) {
      // Retain only the last painted cells, never a live application or input.
      // Freeze interrupted opening/minimize/maximize geometry before collapsing.
      const bounds = { ...this.rect(win, now) };
      this.closing.push({ id: win.id, title: win.title, z: win.z, bounds, surface: win.surface, closing: true,
        source: { ...(win.source ?? bounds) }, snapshotVisibility: visibility, snapshotStyle: win.transition?.style ?? "scale", visibility: 1,
        transition: { kind: "visibility", from: 1, to: 0, start: now, duration: 200 } });
      if (this.closing.length > 18) this.closing.shift().surface.dispose();
    } else win.surface?.dispose();
    win.surface = null;
    this.windows = this.windows.filter(w => w !== win);
    if (this.focused === win.id) this.nextFocus(win);
  }
  finishClosing() { for (const w of this.closing) w.surface.dispose(); this.closing = []; }
  ordered({ includeClosing = false } = {}) { return [...this.windows, ...(includeClosing ? this.closing : [])].sort((a, b) => a.z - b.z); }
  get active() { return this.windows.find(w => w.id === this.focused); }
  get animating() { return this.closing.length > 0 || this.windows.some(w => w.transition); }
}

// Inverse sampling maps a window's cell array into strips in the final Buffer.
export function compositeWindow(output, source, rect, target, visibility = 1, style = "scale", clip = null, shadow = null, collapse = 1) {
  if (collapse <= 0) return;
  const m = 1 - visibility;
  const slide = style === "genie" ? ease((m - 0.18) / 0.82) : ease(m);
  const bend = style === "genie" ? ease(m / 0.62) : ease(m);
  const centerX = rect.x + rect.width / 2, centerY = rect.y + rect.height / 2;
  const baseY = mix(rect.y, target.y, slide);
  const y0 = collapse === 1 ? baseY : centerY + (baseY - centerY) * collapse;
  const h = Math.max(0.1, mix(rect.height, target.height, slide) * collapse);
  const pad = windowShadowRadius;
  const top = Math.max(-pad, Math.ceil(y0), (clip?.y ?? 0) - pad), bottom = Math.min(output.height + pad, Math.ceil(y0 + h), clip ? clip.y + clip.height + pad : Infinity);
  const strips = [];
  for (let y = top; y < bottom; y++) {
    const v = clamp((y + 0.5 - y0) / h, 0, 0.999999);
    const narrow = style === "genie" ? bend * (slide + (1 - slide) * ease(v)) : bend;
    const width = Math.max(0.1, mix(rect.width, target.width, narrow) * collapse);
    const baseCenter = mix(centerX, target.x + target.width / 2, narrow);
    const center = collapse === 1 ? baseCenter : centerX + (baseCenter - centerX) * collapse;
    const left = center - width / 2;
    strips.push({ y, v, left, width });
  }
  const opacity = typeof shadow === "number" ? shadow : shadow ? windowShadowOpacity : 0;
  castShadowStrips(output, strips, clip, opacity);
  for (const { y, v, left, width } of strips) {
    if (y < Math.max(0, clip?.y ?? 0) || y >= Math.min(output.height, clip ? clip.y + clip.height : Infinity)) continue;
    const start = Math.max(0, Math.ceil(left), clip?.x ?? 0), end = Math.min(output.width, Math.ceil(left + width), clip ? clip.x + clip.width : Infinity);
    for (let x = start; x < end; x++) {
      const u = clamp((x + 0.5 - left) / width, 0, 0.999999);
      const p = source.get(Math.floor(u * source.width), Math.floor(v * source.height));
      if (p) output.set(x, y, p.c, p.color, p.backgroundColor);
    }
  }
}
