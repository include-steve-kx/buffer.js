import { clamp } from "./window-manager.js";
export const photoEffects = [
  ["normal", "Normal"], ["invert", "Negative"], ["mirror", "Kaleido"],
  ["stretch", "Stretch"], ["pinch", "Pinch"], ["twirl", "Twirl"],
  ["edges", "Edges"], ["poster", "Poster"], ["trail", "Ghost"],
].map(([id, name]) => ({ id, name }));
export function demoCameraFrame(time = 0, width = 128, height = 96) {
  const values = new Float32Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const u = (x / width - 0.5) * 2, v = (y / height - 0.5) * 2, head = Math.hypot(u / 0.52, v / 0.78);
    const eye = Math.min(Math.hypot(u - 0.2, v + 0.15), Math.hypot(u + 0.2, v + 0.15));
    let n = head < 1 ? 0.65 + u * 0.2 : 0.1 + (Math.sin(x * 0.18 + time) + Math.cos(y * 0.2)) * 0.04;
    if (eye < 0.07) n = 0.08;
    if (Math.abs(v - (0.32 - u * u * 0.8)) < 0.025 && Math.abs(u) < 0.25) n = 0.1;
    values[y * width + x] = clamp(n + Math.sin(time * 0.8) * 0.05, 0, 1);
  }
  return { width, height, values };
}
export function asciiPhoto(source, effect, width, height, options = {}) {
  width = clamp(Math.floor(width), 1, 160); height = clamp(Math.floor(height), 1, 70);
  const ramp = options.ramp || " .:-=+*#%@", lines = [], aspect = options.aspect ?? 0.46;
  const target = width * aspect / height, native = source.width / source.height;
  const read = (u, v, frame = source) => { const x = clamp(Math.floor(u * frame.width), 0, frame.width - 1), y = clamp(Math.floor(v * frame.height), 0, frame.height - 1); return frame.values[y * frame.width + x] ?? 0; };
  for (let y = 0; y < height; y++) {
    let line = "";
    for (let x = 0; x < width; x++) {
      let u = (x + 0.5) / width, v = (y + 0.5) / height;
      if (options.mirrored !== false) u = 1 - u;
      let dx = u - 0.5, dy = v - 0.5;
      if (effect === "mirror") { u = Math.abs(dx) * 2; v = Math.abs(dy) * 2; }
      if (effect === "stretch") u = 0.5 + Math.sign(dx) * Math.abs(dx * 2) ** 2 / 2;
      if (["pinch", "twirl"].includes(effect)) { const radius = Math.hypot(dx, dy), angle = Math.atan2(dy, dx) + (effect === "twirl" ? Math.max(0, 0.6 - radius) * 6 : 0), r = effect === "pinch" ? Math.sqrt(radius) * 0.65 : radius; u = 0.5 + Math.cos(angle) * r; v = 0.5 + Math.sin(angle) * r; }
      if (target < native) u = 0.5 + (u - 0.5) * target / native;
      else v = 0.5 + (v - 0.5) * native / target;
      let n = read(u, v);
      if (effect === "edges") n = clamp((Math.abs(n - read(u + 2 / source.width, v)) + Math.abs(n - read(u, v + 2 / source.height))) * 4, 0, 1);
      if (effect === "trail" && options.previous) n = n * 0.5 + read(1 - u, v, options.previous) * 0.5;
      n = clamp(((n - 0.5) * (options.contrast ?? 1) + 0.5) * (options.exposure ?? 1), 0, 1);
      if (effect === "invert") n = 1 - n;
      if (effect === "poster") n = Math.round(n * 3) / 3;
      line += ramp[Math.min(ramp.length - 1, Math.floor(n * ramp.length))];
    }
    lines.push(line);
  }
  return lines;
}
export function createPhoto(data = {}) {
  return { effect: photoEffects.some(e => e.id === data.effect) ? data.effect : "normal", grid: !!data.grid, page: 0, mirrored: data.mirrored !== false, exposure: Number.isFinite(data.exposure) ? clamp(data.exposure, 0.4, 2) : 1, contrast: Number.isFinite(data.contrast) ? clamp(data.contrast, 0.5, 2) : 1.2, captures: Array.isArray(data.captures) ? data.captures.filter(c => c && typeof c.path === "string").map(c => ({ path: c.path.slice(0, 256), effect: String(c.effect).slice(0, 20) })).slice(-6) : [], selected: -1 };
}
export class PhotoCamera {
  constructor(changed = () => {}) { this.changed = changed; this.mode = "off"; this.status = "Camera off. Start camera or try Demo."; this.serial = 0; this.stream = null; this.video = null; this.sample = null; this.previous = null; this.lastSample = -Infinity; this.disposed = false; }
  async start() {
    this.stop(); const serial = this.serial; this.mode = "pending"; this.status = "Allow camera access, or choose Cancel."; this.changed();
    if (!navigator.mediaDevices?.getUserMedia) { this.mode = "off"; this.status = "Camera requires HTTPS or localhost. Demo is available."; this.changed(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: "user", frameRate: { ideal: 15, max: 24 } }, audio: false });
      if (this.disposed || this.serial !== serial) { stream.getTracks().forEach(t => t.stop()); return; }
      this.stream = stream;
      const video = document.createElement("video"); video.muted = true; video.playsInline = true; video.setAttribute("playsinline", ""); video.srcObject = stream; this.video = video;
      await video.play();
      if (this.disposed || this.serial !== serial) return;
      // Offscreen 2D is an input sampler only. The video and canvas never enter the DOM.
      this.canvas = document.createElement("canvas"); this.canvas.width = 128; this.canvas.height = clamp(Math.round(128 * (video.videoHeight || 240) / (video.videoWidth || 320)), 48, 128);
      this.context = this.canvas.getContext("2d", { willReadFrequently: true });
      if (!this.context) throw Error("Camera sampling is unavailable.");
      this.mode = "camera"; this.status = "Camera live. No microphone or uploads.";
      this.frameReady = true;
      if (video.requestVideoFrameCallback) {
        const next = () => { if (this.video !== video) return; this.frameReady = true; this.frameCallback = video.requestVideoFrameCallback(next); };
        this.frameCallback = video.requestVideoFrameCallback(next);
      }
      for (const track of stream.getVideoTracks()) track.onended = () => { if (this.stream === stream) { this.stop(); this.status = "Camera disconnected. Start again or try Demo."; this.changed(); } };
      this.changed();
    } catch (e) {
      if (this.serial !== serial || this.disposed) return;
      this.stop(); this.status = e.name === "NotAllowedError" ? "Camera access denied. Allow it in browser settings, or try Demo." : e.name === "NotFoundError" ? "No camera found. Try Demo." : "Camera unavailable. Try Demo. " + e.message; this.changed();
    }
  }
  demo() { this.stop(); this.mode = "demo"; this.status = "Demo feed. No camera in use."; this.changed(); }
  update(now, time) {
    if (now - this.lastSample < 100 || !["demo", "camera"].includes(this.mode)) return false;
    this.lastSample = now;
    if (this.mode === "demo") { this.previous = this.sample; this.sample = demoCameraFrame(time); return true; }
    if (!this.video || this.video.readyState < 2 || this.video.requestVideoFrameCallback && !this.frameReady) return false;
    try {
      const { width, height } = this.canvas; this.frameReady = false;
      this.context.drawImage(this.video, 0, 0, width, height);
      const rgba = this.context.getImageData(0, 0, width, height).data, values = new Float32Array(width * height);
      for (let i = 0; i < values.length; i++) values[i] = (rgba[i * 4] * 0.2126 + rgba[i * 4 + 1] * 0.7152 + rgba[i * 4 + 2] * 0.0722) / 255;
      this.previous = this.sample; this.sample = { width, height, values }; return true;
    } catch (e) { this.stop(); this.status = "Camera sampling failed. Try Demo. " + e.message; this.changed(); return true; }
  }
  stop() {
    this.serial++; this.mode = "off";
    if (this.stream) for (const t of this.stream.getTracks()) { t.onended = null; t.stop(); }
    this.stream = null; if (this.video) { if (this.frameCallback !== undefined) this.video.cancelVideoFrameCallback?.(this.frameCallback); this.video.pause(); this.video.srcObject = null; }
    this.frameCallback = undefined;
    this.video = null; this.context = null; this.canvas = null; this.status = "Camera off. Start camera or try Demo.";
  }
  dispose() { this.disposed = true; this.stop(); this.sample = this.previous = null; }
}
function toolbar(ctx, win, ui, r) {
  let x = r.x, y = r.y;
  return { add(id, label, fn, options = {}) { const w = Math.min(r.width, label.length + 3); if (x + w > r.x + r.width) { x = r.x; y += 2; } ui.button(win.id + "-" + id, label, x, y, w, () => { const result = fn(); ctx.changed(); ctx.persist(); return result; }, options); x += w + 1; }, get bottom() { return y + 2; } };
}
export function renderPhoto(ctx, win, ui, r) {
  const d = win.data, camera = ctx.photoCamera(win), tools = toolbar(ctx, win, ui, r);
  tools.add("camera", camera.mode === "pending" ? "Cancel" : camera.mode === "camera" ? "Stop" : "Camera", () => { if (["pending", "camera"].includes(camera.mode)) camera.stop(); else return ctx.startCamera(win); }, { tooltip: "Start your camera with browser permission. No microphone, recording or network uploads." });
  tools.add("demo", "Demo", () => camera.demo(), { tooltip: "Try the effects with a generated test portrait. No camera permission is needed." });
  tools.add("effects", d.grid ? "Back" : "Effects", () => { d.grid = !d.grid; d.selected = -1; }, { tooltip: "Compare live ASCII effects in a Photo Booth-style preview grid." });
  tools.add("capture", "Capture", () => ctx.capturePhoto(win), { disabled: !camera.sample, tooltip: "Save the current ASCII view as a text file on the virtual disk." });
  tools.add("adjust", "Adjust", () => ctx.menu([
    { label: "Mirror camera", checked: d.mirrored, action: () => { d.mirrored = !d.mirrored; ctx.changed(); ctx.persist(); } },
    { label: "Exposure", children: [0.6, 1, 1.4, 1.8].map(n => ({ label: n + "x", checked: d.exposure === n, action: () => { d.exposure = n; ctx.changed(); ctx.persist(); } })) },
    { label: "Contrast", children: [0.7, 1, 1.2, 1.6, 2].map(n => ({ label: n + "x", checked: d.contrast === n, action: () => { d.contrast = n; ctx.changed(); ctx.persist(); } })) },
    { label: "Reset adjustments", action: () => { d.exposure = 1; d.contrast = 1.2; d.mirrored = true; ctx.changed(); ctx.persist(); } },
    { label: "Open latest capture", disabled: !d.captures.length, action: () => ctx.openPath(d.captures.at(-1).path) },
  ]));
  const y = tools.bottom, footer = r.y + r.height - 2, h = Math.max(1, footer - y - 2);
  ui.text(r.x, footer, camera.status, undefined, undefined, r.width);
  if (!camera.sample) { ui.wrap(r.x + 1, y + 1, "Start camera for a live ASCII portrait, or try Demo. Effects and captures stay in this computer.", r.width - 2, h); return; }
  const source = camera.sample, options = { ...d, aspect: ctx.screen.cellWidth / ctx.screen.cellHeight, previous: camera.previous };
  const paint = (x, y, w, h, effect) => { const lines = asciiPhoto(source, effect, w, h, options); lines.forEach((line, i) => ui.text(x, y + i, line, ctx.theme.foreground, ctx.theme.background, w)); return lines; };
  if (d.grid) {
    const cols = r.width >= 55 ? 3 : r.width >= 33 ? 2 : 1, rows = h >= 17 ? 3 : h >= 10 ? 2 : 1, capacity = cols * rows, pages = Math.ceil(photoEffects.length / capacity);
    d.page = clamp(d.page, 0, pages - 1);
    const tileW = Math.floor(r.width / cols), tileH = Math.max(3, Math.floor(h / rows));
    photoEffects.slice(d.page * capacity, (d.page + 1) * capacity).forEach((effect, i) => {
      const x = r.x + i % cols * tileW, yy = y + Math.floor(i / cols) * tileH;
      paint(x, yy, tileW - 1, tileH - 1, effect.id);
      ui.button(win.id + "-effect-" + effect.id, effect.name, x, yy + tileH - 1, tileW - 1, () => { d.effect = effect.id; d.grid = false; ctx.changed(); ctx.persist(); }, { active: d.effect === effect.id, tooltip: "Use " + effect.name + ".", height: 1 });
      ui.region(win.id + "-preview-" + effect.id, "Use " + effect.name, x, yy, tileW - 1, tileH - 1, () => { d.effect = effect.id; d.grid = false; ctx.changed(); ctx.persist(); });
    });
    if (pages > 1) { ui.button(win.id + "-prev", "<", r.x, footer - 1, 3, () => { d.page = (d.page + pages - 1) % pages; ctx.changed(); }); ui.text(r.x + 4, footer - 1, `${d.page + 1}/${pages}`, undefined, undefined, 8); ui.button(win.id + "-next", ">", r.x + r.width - 3, footer - 1, 3, () => { d.page = (d.page + 1) % pages; ctx.changed(); }); }
  } else {
    d.captureSize = { width: r.width, height: h }; paint(r.x, y, r.width, h, d.effect);
    ui.text(r.x, y + h, photoEffects.find(e => e.id === d.effect)?.name ?? "Normal", ctx.theme.ink, ctx.theme.accent, r.width);
  }
  if (d.captures.length && r.height >= 14) ui.button(win.id + "-latest", "Open photo " + d.captures.length, r.x, footer + 1, Math.min(23, r.width), () => ctx.openPath(d.captures.at(-1).path), { tooltip: d.captures.at(-1).path });
}
