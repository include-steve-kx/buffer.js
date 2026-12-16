// Sparse, opaque text callouts composed into the effect, below authored layers.
export const hash = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export class EffectLabels {
  constructor(width, height, theme, avoid = []) {
    this.width = Math.ceil(width);
    this.height = Math.ceil(height);
    this.theme = theme;
    this.avoid = avoid.filter((r) => r.x < this.width && r.y < this.height && r.x + r.width > 0 && r.y + r.height > 0);
    this.cells = new Map();
    this.labels = [];
  }
  add(text, anchor, { side, kind = "data", data, marker = false } = {}) {
    const w = this.width, h = this.height;
    if (w < 8 || h < 4 || !Number.isFinite(anchor.x + anchor.y) ||
      anchor.x < 0 || anchor.y < 0 || anchor.x >= w || anchor.y >= h) return null;
    const clean = String(text).replace(/[\x00-\x1f\x7f]/g, " ");
    const content = clean.length > w - 4 ? clean.slice(0, w - 7) + "..." : clean;
    const value = " " + content + " ", size = value.length;
    const ax = Math.floor(anchor.x), ay = Math.floor(anchor.y);
    const left = [ax - size - 1, ay], right = [ax + 2, ay];
    const above = [ax - Math.floor(size / 2), ay - 2];
    const below = [ax - Math.floor(size / 2), ay + 2];
    const preferred = side === "above" ? above : side === "below" ? below
      : side === "left" || (!side && ax > w * 0.52) ? left : right;
    const candidates = [preferred, right, left, above, below,
      [left[0], ay - 4], [right[0], ay + 4],
      [above[0], ay - 6], [below[0], ay + 6]];
    for (const r of this.avoid) {
      candidates.push([Math.floor(r.x) - size - 1, ay], [Math.ceil(r.x + r.width) + 1, ay]);
      for (const offset of [0, 2, 4])
        candidates.push([above[0], Math.floor(r.y) - 2 - offset], [below[0], Math.ceil(r.y + r.height) + 1 + offset]);
    }
    for (let [x, y] of candidates) {
      x = Math.max(1, Math.min(x, w - size - 1));
      y = Math.max(1, Math.min(y, h - 2));
      if (this.labels.some((r) => Math.abs(r.y - y) < 2 && x < r.x + r.width + 1 && x + size + 1 > r.x)) continue;
      if (this.avoid.some((r) => x < r.x + r.width && x + size > r.x && y < r.y + r.height && y + 1 > r.y)) continue;
      const record = { x, y, width: size, text: content, anchor: { ...anchor }, kind, data };
      this.labels.push(record);
      [...value].forEach((c, i) => this.cells.set(x + i + y * w, {
        c, color: this.theme.highlightForeground ?? this.theme.ink, backgroundColor: this.theme.highlightBackground ?? this.theme.panel,
      }));
      if (marker && !this.cells.has(ax + ay * w))
        this.cells.set(ax + ay * w, { c: "+", color: this.theme.accent });
      return record;
    }
    return null;
  }
  sample(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return null;
    return this.cells.get(ix + iy * this.width);
  }
  compose(sample) {
    const frame = (x, y) => this.sample(x, y) ?? sample(x, y);
    frame.labels = this.labels;
    return frame;
  }
}
