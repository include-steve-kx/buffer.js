import { WIDTH, HEIGHT, clamp, lineCells } from "./models.js";
export function appView(ctx, win, ui, r) {
  let x = r.x, y = r.y;
  const v = { ctx, win, ui, r, d: win.data,
    change(fn) { return (...args) => { const result = fn(...args); ctx.changed(); ctx.persist(); return result; }; },
    button(id, label, fn, options = {}) {
      const w = Math.min(r.width, label.length + 3);
      if (x + w > r.x + r.width) { x = r.x; y += 2; }
      ui.button(win.id + "-" + id, label, x, y, w, v.change(fn), options); x += w + 1;
    },
    choices(id, label, values, field, options = {}) {
      v.button(id, label, () => ctx.menu(values.map(item => { const [name, value] = Array.isArray(item) ? item : [String(item), item]; return { label: name, checked: win.data[field] === value, action: v.change(() => { win.data[field] = value; options.apply?.(value); }) }; })), { tooltip: options.tooltip });
    },
    edit(id, label, field, max = 1000, apply) { v.button(id, label, () => ctx.prompt(label, label, win.data[field], v.change(value => { if (value.length > max || /[^\x20-\x7e\n]/.test(value)) throw Error("Use printable ASCII, up to " + max + " characters."); win.data[field] = value; apply?.(value); }))); },
    field(id, label, value, rect, apply, options = {}) {
      const region = ui.input(win.id + "-" + id, label, value, rect.x, rect.y, rect.width, v.change(value => { if (value.length > (options.max ?? 4000) || /[^\x20-\x7e\n\r\t]/.test(value)) throw Error("Use printable ASCII text within the field limit."); apply(value); }), options);
      if (region) Object.assign(region, options);
      return region;
    },
    body({ interactive = true, width = WIDTH, height = HEIGHT } = {}) {
      const rect = { x: r.x, y: y + 2, width: r.width, height: Math.max(1, r.y + r.height - (y + 2) - 2) };
      ui.fill(rect.x, rect.y, rect.width, rect.height, " ", ctx.theme.foreground, ctx.theme.background);
      // Authored character grids keep adjacent glyphs adjacent at large sizes.
      // Game tiles use two glyph pitches horizontally; fluid fields fill the pane.
      const fitted = ["wobble", "sand", "terrarium", "postcards", "scrubber", "adventure", "puzzle", "orchestra"].includes(win.app) || win.app === "cards" && win.data.sketch;
      if (fitted) {
        const wideTiles = ["adventure", "puzzle", "orchestra"].includes(win.app);
        const w = Math.min(rect.width, width * (wideTiles ? 2 : 1)), h = Math.min(rect.height, height);
        rect.x += Math.floor((rect.width - w) / 2); rect.y += Math.floor((rect.height - h) / 2); rect.width = w; rect.height = h;
      }
      win.data.canvas = { ...rect, worldWidth: width, worldHeight: height };
      if (interactive) ui.region(win.id + "-field", "Interactive " + win.title, rect.x, rect.y, rect.width, rect.height, () => {}, { creative: win, cursor: ["recursive", "elastic", "gravity", "magnets"].includes(win.app) ? "grab" : "crosshair", tooltip: ctx.creative.help(win.app) });
      v.rect = rect; return rect;
    },
    text(x, y, text, slot = "foreground", highlight = false, width = Infinity) { ui.text(x, y, text, ctx.theme[highlight ? "ink" : slot], ctx.theme[highlight ? "panel" : "background"], width); },
    plot(x, y, c, options = {}) {
      const rect = v.rect, width = options.width ?? WIDTH, height = options.height ?? HEIGHT;
      if (!rect || x < 0 || y < 0 || x >= width || y >= height) return;
      const sx = rect.x + Math.floor(x / width * rect.width), sy = rect.y + Math.floor(y / height * rect.height);
      if (options.solid) {
        const right = rect.x + Math.floor((x + 1) / width * rect.width), bottom = rect.y + Math.floor((y + 1) / height * rect.height);
        for (let j = sy; j < Math.max(sy + 1, bottom); j++) v.text(sx, j, c.repeat(Math.max(1, right - sx)), options.slot ?? "foreground", options.highlight, Math.max(1, rect.x + rect.width - sx));
      } else v.text(sx, sy, c, options.slot ?? "foreground", options.highlight, Math.max(1, rect.x + rect.width - sx));
    },
    norm(p, text, slot = "accent", highlight = true) {
      const rect = v.rect; v.text(rect.x + Math.floor(clamp(p.x, 0, 0.99) * Math.max(1, rect.width - text.length)), rect.y + Math.floor(clamp(p.y, 0, 0.99) * (rect.height - 1)), text, slot, highlight, rect.width);
    },
    cells(cells, width = WIDTH, height = HEIGHT, options = {}) { for (const [k, c] of Object.entries(cells)) { const [x, y] = k.split(",").map(Number); v.plot(x, y, c, { width, height, solid: c === "#", ...options }); } },
    line(a, b, c = ".", slot = "muted") { const rect = v.rect; lineCells(Math.floor(a.x * (rect.width - 1)), Math.floor(a.y * (rect.height - 1)), Math.floor(b.x * (rect.width - 1)), Math.floor(b.y * (rect.height - 1)), (x, y) => v.text(rect.x + x, rect.y + y, c, slot)); },
    status(text) { ui.text(r.x, r.y + r.height - 1, text, undefined, undefined, r.width); },
  };
  return v;
}
export function captureView(v) {
  const { rect, ui, d } = v; if (!rect) return;
  const lines = []; for (let y = 0; y < rect.height; y++) { let line = ""; for (let x = 0; x < rect.width; x++) line += ui.buffer.get(rect.x + x, rect.y + y)?.c ?? " "; lines.push(line); }
  v.ctx.creative.runtime(d).lastFrame = lines;
}
