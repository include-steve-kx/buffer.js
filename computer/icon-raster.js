// Area sampling of character artwork, including fractional position and size.
// Only the source's parsed cells are cached, never a collection of size variants.
const sources = new Map();
function source(art, frame) {
  const key = `${frame?.width ?? 0},${frame?.height ?? 0}:${art}`;
  if (sources.has(key)) return sources.get(key);
  const lines = art.split("\n").map(line => [...line]), nativeWidth = Math.max(0, ...lines.map(line => line.length));
  const width = Math.max(frame?.width ?? 0, nativeWidth), height = Math.max(frame?.height ?? 0, lines.length);
  const offset = Math.floor((width - nativeWidth) / 2), cells = [];
  lines.forEach((line, y) => line.forEach((c, x) => { if (c !== " ") cells.push({ x: x + offset, y, c }); }));
  const result = { width, height, cells }; sources.set(key, result); return result;
}
const overlap = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c));
// When several characters collapse into one, preserve identifying marks ahead
// of repeated frame punctuation. At 1:1 this has no effect on the source art.
const detail = c => /[a-z0-9{};>@+*#%&]/i.test(c) ? 4 : 1;
export function rasterIcon(art, scale = .5, x = 0, y = 0, frame) {
  if (!Number.isFinite(scale) || scale <= 0 || scale > 1 || !Number.isFinite(x + y)) throw new Error("Icon scale must be greater than 0 and at most 1, with finite coordinates.");
  const src = source(art, frame), width = src.width * scale, height = src.height * scale, samples = new Map();
  for (const glyph of src.cells) {
    const left = x + glyph.x * scale, top = y + glyph.y * scale;
    for (let py = Math.floor(top); py < Math.ceil(top + scale); py++) for (let px = Math.floor(left); px < Math.ceil(left + scale); px++) {
      const area = overlap(left, left + scale, px, px + 1) * overlap(top, top + scale, py, py + 1);
      if (area <= 1e-10) continue;
      const key = `${px},${py}`, s = samples.get(key) ?? { weights: new Map() };
      s.weights.set(glyph.c, (s.weights.get(glyph.c) ?? 0) + area); samples.set(key, s);
    }
  }
  const cells = [];
  for (let py = Math.floor(y); py < Math.ceil(y + height); py++) for (let px = Math.floor(x); px < Math.ceil(x + width); px++) {
    const sample = samples.get(`${px},${py}`); let c = " ", weight = 0, best = 0;
    for (const [candidate, area] of sample?.weights ?? []) {
      const score = area * (1 + (detail(candidate) - 1) * (1 - scale) * 2);
      if (score > best) { c = candidate; weight = area; best = score; }
    }
    cells.push({ x: px, y: py, c, coverage: Math.min(1, weight / (scale * scale)),
      backgroundCoverage: overlap(x, x + width, px, px + 1) * overlap(y, y + height, py, py + 1) });
  }
  return { width, height, cells };
}
export function iconText(art, scale = .5) {
  const { width, height, cells } = rasterIcon(art, scale);
  const lines = Array.from({ length: Math.ceil(height) }, () => Array(Math.ceil(width)).fill(" "));
  for (const s of cells) if (s.coverage > .12) lines[s.y][s.x] = s.c;
  return lines.map(line => line.join("").trimEnd()).join("\n");
}
// Quantize coverage to 1/64: smooth enough for this text raster, with bounded
// style cardinality. Colors are mixtures of the current theme, not new accents.
export function iconColor(background, foreground, coverage) {
  const a = Math.max(0, Math.min(64, Math.round(coverage * 64))) / 64;
  if (!a) return background;
  if (a === 1) return foreground;
  const bg = Number.parseInt(background.slice(1), 16), fg = Number.parseInt(foreground.slice(1), 16);
  const rgb = [16, 8, 0].map(shift => Math.round(((bg >> shift) & 255) * (1 - a) + ((fg >> shift) & 255) * a));
  return "#" + rgb.map(v => v.toString(16).padStart(2, "0")).join("");
}
export function paintIcon(ui, art, scale, x, y, foreground, background, frame) {
  for (const s of rasterIcon(art, scale, x, y, frame).cells) {
    if (!ui.contains(s.x, s.y)) continue;
    const underneath = ui.buffer.get(s.x, s.y);
    const bg = iconColor(underneath.backgroundColor, background, s.backgroundCoverage);
    ui.buffer.set(s.x, s.y, s.c, iconColor(bg, foreground, s.coverage), bg);
  }
}
