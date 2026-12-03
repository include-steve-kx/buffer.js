// Four uints per cell: glyph, foreground RGBA8, background RGBA8, run length.
// A run background precedes its glyphs, matching HTML's sibling paint order.
export class CellTable {
  constructor(width, height) {
    this.width = width; this.height = height;
    this.data = new Uint32Array(width * height * 4); this.full = true;
  }
  update(buffer, dirtyRows, glyph, color) {
    const spans = []; let changed = 0, changedRows = 0;
    for (const y of dirtyRows) {
      if (y < 0 || y >= this.height) continue;
      const row = buffer.b[y]; let start = -1, rowChanged = false;
      for (let x = 0; x < this.width;) {
        const p = row[x], fg = buffer.isDrawStyle ? p.color : '', bg = buffer.isDrawStyle ? p.backgroundColor : '';
        let end = x + 1;
        while (end < this.width && (buffer.isDrawStyle ? row[end].color : '') === fg && (buffer.isDrawStyle ? row[end].backgroundColor : '') === bg) end++;
        const f = color(fg, false), b = color(bg, true);
        for (let k = x; k < end; k++) {
          const i = (k + y * this.width) * 4, g = glyph(row[k].c), run = k === x ? end - x : 0;
          if (this.full || this.data[i] !== g || this.data[i+1] !== f || this.data[i+2] !== b || this.data[i+3] !== run) {
            this.data[i] = g; this.data[i+1] = f; this.data[i+2] = b; this.data[i+3] = run;
            changed++; rowChanged = true; if (start < 0) start = k;
          } else if (start >= 0) { spans.push({ x: start, y, length: k - start }); start = -1; }
        }
        x = end;
      }
      if (start >= 0) spans.push({ x: start, y, length: this.width - start });
      if (rowChanged) changedRows++;
    }
    const full = this.full || changed > this.width * this.height / 4 || spans.length > 32;
    this.full = false;
    return { spans, full, changed, changedRows };
  }
}

export const packRgba = (r, g, b, a = 255) => ((r | g << 8 | b << 16 | a << 24) >>> 0);

export function gaussianKernel(sigma) {
  if (!(sigma > 0)) return { weights: new Float32Array([1, ...Array(24).fill(0)]), offsets: new Float32Array(25), count: 1 };
  const radius = Math.min(48, Math.ceil(3 * sigma)), values = [];
  let total = 0;
  for (let i = 0; i <= radius; i++) { const v = Math.exp(-i*i/(2*sigma*sigma)); values.push(v); total += v * (i ? 2 : 1); }
  const weights = new Float32Array(25), offsets = new Float32Array(25); weights[0] = values[0]/total;
  let count = 1;
  for (let i = 1; i <= radius; i += 2) {
    const a = values[i], b = values[i+1] ?? 0;
    weights[count] = (a+b)/total; offsets[count] = (i*a+(i+1)*b)/(a+b); count++;
  }
  return { weights, offsets, count };
}
